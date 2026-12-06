# ADR-001: PostgreSQL Shared-Schema Multi-Tenancy

**Status:** Accepted  
**Date:** 2026-12-06  
**Decision Owners:** Architecture Team

## 1. Context

The AI QA Platform is designed as a multi-tenant SaaS application supporting multiple organizations.

Expected growth:

- 10–1,000 organizations.
- 50–500 users per organization.
- 10,000+ documents per organization.
- 100,000+ customer records per organization.

The database architecture must support tenant isolation, scalability, maintainability, and operational efficiency.

## 2. Decision

We will use PostgreSQL with a shared database and shared schema architecture.

Every tenant-owned table will contain a tenant_id column.

PostgreSQL Row-Level Security (RLS) will enforce tenant-level data isolation.

Composite indexes and tenant-aware foreign keys will be implemented where appropriate.

## 3. Alternatives Considered

### Option A: Database per Tenant

Advantages:
- Stronger physical database separation.
- Independent backup and restoration.
- Easier tenant-specific database customization.

Disadvantages:
- Higher operational complexity.
- More complicated database migrations.
- Increased connection management overhead.

### Option B: Schema per Tenant

Advantages:
- Logical separation between organizations.
- Independent schema-level customization.

Disadvantages:
- Schema migration complexity.
- Increased management overhead.
- More complicated cross-tenant reporting.

### Option C: Shared Database and Shared Schema

Advantages:
- Simplified infrastructure management.
- Centralized database migrations.
- Efficient resource utilization.
- Easier onboarding of new organizations.

Disadvantages:
- Requires strict tenant isolation.
- Shared infrastructure creates resource contention.
- Requires careful query and indexing strategies.

## 4. Consequences

Positive:
- Simplified tenant onboarding.
- Centralized database management.
- Lower initial infrastructure complexity.
- Consistent database architecture.

Negative:
- Requires disciplined tenant-context management.
- RLS policies must be tested thoroughly.
- Noisy-neighbor problems must be addressed as the platform grows.

## 5. Security Requirements

- Every tenant-owned record must have a tenant_id.
- Tenant context must be established from authenticated backend context.
- PostgreSQL RLS must enforce tenant isolation.
- Application database roles must not bypass RLS.
- Background jobs must establish explicit tenant context.
- Cross-tenant access must be covered by automated security tests.

## 6. Future Considerations

If individual enterprise customers require stronger isolation or independent infrastructure, we may introduce dedicated databases for selected tenants.

This should be implemented without changing the overall business-domain architecture.

## 7. References

- PostgreSQL Row-Level Security Documentation
- Database Architecture Documentation
- Multi-Tenancy High-Level Design