# ADR-003: PostgreSQL Row-Level Security for Tenant Isolation

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture and security
- **Related ADRs:** ADR-001, ADR-002, ADR-007, ADR-008

## Context

Application-level tenant filters are necessary for business logic, but a missed filter in a repository method, raw SQL statement, reporting endpoint, or future service could expose another tenant's records.

The database should provide a second enforcement layer for tenant-owned rows.

## Decision

Enable **PostgreSQL Row-Level Security (RLS)** on tenant-owned tables.

Policies must restrict row visibility and writes to the tenant context established by a trusted backend transaction. Application-level authorization and tenant filtering remain required; RLS is defense in depth, not a replacement for authorization.

The runtime application role must not be a superuser, table owner with unrestricted bypass, or role with `BYPASSRLS`. Where appropriate, use `FORCE ROW LEVEL SECURITY` so table owners are also subject to policies.

## Tenant context

- Resolve the tenant from the authenticated user and validated organization membership.
- Set the tenant context transaction-locally, for example with `set_config('app.current_tenant', tenant_uuid, true)`.
- Run tenant-scoped database work within the same transaction/connection in which the context was set.
- Never use a persistent session-level tenant setting with pooled connections.
- Missing or invalid tenant context must fail closed; it must not result in unrestricted access.

Illustrative policy pattern (adapt to the final schema and role model):

```sql
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers FORCE ROW LEVEL SECURITY;

CREATE POLICY customers_tenant_policy
ON customers
USING (
  tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
)
WITH CHECK (
  tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
);
```

This is a pattern, not a complete migration. Apply and test equivalent policies to every tenant-owned table.

## Alternatives considered

### Application filtering only
Simpler initially, but one missed predicate can become a cross-tenant data leak.

### Separate database/schema per tenant
Provides stronger physical/logical separation but is not the selected default tenancy model (ADR-002).

## Consequences

### Positive
- Database-enforced row filtering across ORM and raw SQL access paths.
- Defense in depth against accidental missing tenant predicates.
- Centralized policy enforcement.

### Negative / trade-offs
- Policies add design, migration, and testing complexity.
- Incorrect transaction scoping can cause failures or context leakage.
- Administrative, migration, support, and background-worker access require carefully designed roles and explicit procedures.
- RLS does not protect against a fully compromised application role that can arbitrarily set tenant context; the backend must control that boundary.

## Implementation guidance

- Maintain a table inventory marking each table as tenant-owned, global, or system-only.
- Create deny-by-default policies for tenant-owned tables.
- Use transaction-local settings with Prisma transactions or equivalent transaction scopes.
- Ensure every query that depends on tenant context runs in the same transaction.
- Use separate, tightly controlled roles for migrations and operational administration.
- Do not expose arbitrary SQL execution to users or tenant administrators.
- Audit privileged cross-tenant support access.
- Test SELECT, INSERT, UPDATE, DELETE, joins, subqueries, bulk imports, and raw SQL.
- Test behavior when tenant context is absent, malformed, or changed during a transaction.

## Validation

A security test suite must prove that Tenant A cannot read or mutate Tenant B rows, including through raw SQL and background processing. Tests must also prove that a request without tenant context returns no tenant data and cannot insert tenant-owned rows.
