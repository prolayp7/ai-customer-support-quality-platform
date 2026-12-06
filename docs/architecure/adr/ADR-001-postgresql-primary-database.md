# ADR-001: PostgreSQL as the Primary Relational Database

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-002, ADR-003, ADR-007, ADR-014

## Context

The platform stores organizations, users, memberships, customers, calls/interactions, quality evaluations, scorecards, workflows, audit events, and metadata about documents. These entities have relationships, transactional invariants, and reporting requirements.

The platform is multi-tenant and is expected to grow to approximately 1,000 organizations, with potentially hundreds of users and substantial customer/document volumes per organization. The database must support relational integrity, transactions, indexing, operational maturity, and tenant isolation.

## Decision

Use **PostgreSQL as the primary system-of-record relational database**.

Use relational tables for transactional and strongly structured business data. Use JSONB selectively for genuinely variable attributes or provider-specific payloads; do not use JSONB as a substitute for a well-designed relational model.

The initial tenancy model is a shared database and shared schema, with `tenant_id` on tenant-owned records. Tenant isolation is addressed in ADR-003.

## Alternatives considered

### MySQL
A capable relational database and familiar to the team. PostgreSQL is selected for its feature set, extensibility, JSONB support, indexing options, and strong support for row-level security.

### MongoDB
Useful for document-oriented workloads, but it is not selected as the primary system of record because the core platform has many relational entities and transactional relationships.

### Multiple database engines from day one
Would add operational and development complexity without a demonstrated need. Specialized stores can be introduced later for a clearly measured workload.

## Consequences

### Positive
- Strong relational constraints and transactional guarantees.
- Mature indexing, query planning, partitioning, and operational tooling.
- Native row-level security policies.
- JSONB support for flexible, bounded use cases.

### Negative / trade-offs
- Schema design and migrations require discipline.
- Poorly designed tenant queries or indexes can still create performance problems.
- Large analytical workloads may eventually need a separate warehouse or read-optimized system.

## Implementation guidance

- Use migrations as the source of truth for schema changes.
- Define explicit primary keys, foreign keys, unique constraints, and check constraints.
- Add tenant-aware indexes based on actual query patterns.
- Avoid unbounded JSONB fields and indexing every JSON attribute by default.
- Use connection pooling and monitor pool saturation.
- Keep backups, point-in-time recovery, restore tests, and migration rollback plans in operational documentation.
- Do not claim that the target scale is achieved until representative load and soak tests demonstrate it.

## Validation

- Integration tests verify relational constraints and transaction behavior.
- Query plans are reviewed for high-volume tenant-scoped queries.
- Load tests use representative tenant counts, data distributions, and concurrency.
- Backup restoration is tested in a non-production environment.
