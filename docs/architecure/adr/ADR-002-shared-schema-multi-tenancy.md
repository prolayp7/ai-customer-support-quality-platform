# ADR-002: Shared Database and Shared Schema Multi-Tenancy

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-001, ADR-003, ADR-008, ADR-014

## Context

The platform is a SaaS product serving multiple organizations. The initial target is 10–1,000 organizations. Tenant onboarding, schema migrations, monitoring, backup, and day-to-day operations should remain manageable as the number of tenants grows.

## Decision

Use a **shared PostgreSQL database and shared schema** as the default tenancy model.

Every tenant-owned row must be associated with a non-null `tenant_id`. Global/reference data that is intentionally shared must be explicitly identified as global and must not be confused with tenant-owned data.

The application must derive the active tenant from authenticated identity and validated membership, not trust a tenant ID merely because it was supplied by a browser or API client.

## Alternatives considered

### Database per tenant
Offers stronger operational separation and independent restore options, but increases provisioning, migration, connection, monitoring, and backup complexity.

### Schema per tenant
Provides logical namespace separation but introduces migration fan-out, schema lifecycle management, and cross-tenant reporting complexity.

### Shared schema
Provides efficient operations and centralized migrations, but requires strong tenant isolation controls and noisy-neighbor management.

## Consequences

### Positive
- One migration path for the default tenant population.
- Simpler onboarding and centralized operations.
- Efficient use of database infrastructure.
- Easier cross-tenant operational reporting when properly authorized.

### Negative / trade-offs
- A tenant-filtering defect can have a broad impact if database isolation is not enforced.
- Tenants share database resources.
- Tenant-specific restore and customization are more complicated than with database-per-tenant.

## Implementation guidance

- Add `tenant_id NOT NULL` to tenant-owned tables.
- Use UUID tenant identifiers.
- Include `tenant_id` in relevant unique constraints and indexes.
- Use composite foreign keys where they prevent cross-tenant relationships.
- Define an explicit classification for global, tenant-owned, and system-owned data.
- Apply RLS policies as specified in ADR-003.
- Ensure background jobs, imports, exports, scheduled tasks, and AI workflows carry a validated tenant context.
- Design a future tenant-placement abstraction so selected enterprise tenants can move to dedicated databases if justified. Do not build database-per-tenant complexity before there is a real requirement.

## Migration trigger

Revisit this ADR if a tenant requires contractual or regulatory database isolation, independent restore guarantees, tenant-specific maintenance windows, or sustained resource isolation that cannot be met economically in the shared environment.

## Validation

- Automated tests attempt cross-tenant reads, writes, updates, deletes, and relationship creation.
- Tenant onboarding and schema migration are tested with many tenant records.
- Noisy-neighbor tests assess the effect of a high-volume tenant on other tenants.
