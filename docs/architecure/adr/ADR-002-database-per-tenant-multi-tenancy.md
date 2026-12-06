# ADR-002: Dedicated PostgreSQL Database per Tenant

- **Status:** Accepted
- **Date:** 2026-12-06 (updated)
- **Related:** ADR-001, ADR-003, ADR-007, ADR-008, ADR-009, ADR-014

## Context
The SaaS platform targets approximately 10–1,000 organizations, each potentially having hundreds of users, 10,000+ documents, and 100,000+ customer records. The architecture should provide strong tenant data separation while keeping operations manageable.

## Decision
Use **database-per-tenant** on PostgreSQL. Each tenant receives a distinct PostgreSQL database. Maintain a separate **control-plane database** for platform-wide records needed to authenticate/authorize users, resolve tenant membership, locate tenant databases, and manage provisioning.

A dedicated database does not mean a dedicated server or cluster. Initially, multiple tenant databases may share PostgreSQL clusters. Selected tenants may be moved to dedicated clusters when justified.

Tenant business records are stored only in that tenant's database. Global/control-plane records belong in the control-plane database.

## Database responsibilities

### Control-plane database
May contain:
- Tenant/organization registry and lifecycle state.
- Tenant database placement metadata (cluster identifier, database name, schema version).
- Secret-manager references (never plaintext credentials).
- Provisioning and migration status.
- Platform-global configuration and subscription/plan metadata where appropriate.
- Identity-provider mappings or central identity records, depending on ADR-008.

It must not become a convenient shared store for tenant business records.

### Tenant database
Contains that tenant's business data, such as customers, interactions, calls, transcripts, evaluations, scorecards, rubrics, tenant workflows, integrations, configuration, audit records, and document metadata.

The exact identity/membership ownership must be finalized in ADR-008 to avoid inconsistent duplicated authorities.

## Alternatives considered
- Shared database/shared schema: simpler but all tenants share one business database namespace and depend on tenant predicates/RLS. Not selected.
- Schema per tenant: namespace separation but retains one database operational boundary and adds migration/search-path complexity.
- Dedicated PostgreSQL cluster per tenant: stronger infrastructure isolation but expensive for hundreds/thousands of tenants; reserve for special requirements.

## Consequences
### Benefits
- Tenant business tables are separated at PostgreSQL database level.
- Tenant-specific backup, restore, export, retention, and migration are easier to scope.
- A connection restricted to one tenant database cannot query another tenant's business tables.
- Tenants can be moved between clusters with less domain-model change.

### Trade-offs
- Database provisioning, migration, monitoring, backup, and connection management become fleet-management concerns.
- Migration orchestration must handle batches, retries, and partial failures.
- Unbounded per-tenant connection pools can exhaust resources.
- Cross-tenant analytics needs an explicit, authorized design.
- A universal credential with access to all tenant databases weakens isolation.

## Implementation guidance
- Maintain a tenant registry with stable tenant ID and database placement reference.
- Resolve tenant identity from authenticated context and validated membership; never trust a client-supplied tenant ID alone.
- Resolve database placement only on trusted backend services.
- Store credentials in a secret manager; store only secret references in the registry.
- Use tenant-scoped DB roles/credentials where practical.
- Build a bounded tenant-aware connection manager with pool limits, idle eviction, reuse, and metrics. Do not eagerly create a large pool for every tenant.
- Track schema version and migration state for every tenant database and the control-plane database.
- Provision from a versioned baseline; mark tenant active only after migrations and health checks succeed.
- Make provisioning idempotent and safely retryable.
- Define tenant backup, restore, export, deletion, and object-storage cleanup workflows.
- Keep tenant identity in application context for authorization, audit, queues, storage namespaces, and observability, even though the database is dedicated.
- Database-per-tenant does not replace user authorization or prevent a routing bug; test both.
- Introduce dedicated clusters only when compliance, residency, maintenance, performance, or noisy-neighbor requirements justify them.

## Migration from the previous proposal
The earlier shared-schema proposal is withdrawn. Tenant business tables belong in tenant databases. The control-plane database is intentionally shared and must contain only platform/control-plane data.

## Validation
- A user cannot select/connect to a tenant DB without validated membership.
- Tenant-scoped credentials cannot connect to another tenant DB.
- Provisioning, failed-provisioning recovery, migration, backup, restore, and deletion are tested.
- Load tests validate pool behavior at high tenant counts.
- One tenant DB outage does not unnecessarily take down other tenants or the control plane.
