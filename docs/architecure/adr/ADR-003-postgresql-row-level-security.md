# ADR-003: PostgreSQL RLS Within Tenant Databases

- **Status:** Proposed
- **Date:** 2026-12-06 (updated)
- **Related:** ADR-001, ADR-002, ADR-007, ADR-008

## Context
The primary tenant boundary is database-per-tenant (ADR-002). RLS may still be useful for restricting visibility among users, teams, departments, projects, or sensitive records **inside the same tenant database**.

## Decision
Database-per-tenant is the primary tenant-to-tenant isolation mechanism. RLS is **not required merely to separate tenants**. Enable RLS selectively when the product has an intra-tenant row-level authorization requirement.

Do not add `tenant_id` predicates and RLS policies to every tenant table solely because the product is multi-tenant. Keep tenant identity in application/control-plane context and in records where needed for audit, event routing, storage namespaces, or analytics.

## Alternatives
- RLS as primary tenant boundary: suited to shared-schema tenancy, not the selected model.
- No RLS: simpler and may be sufficient if all authorized tenant users share the same row visibility.
- Selective RLS for intra-tenant scopes: proposed when domain rules require database-enforced row restrictions.

## Consequences
- Tenant-to-tenant isolation is based on database selection and database permissions.
- Intra-tenant row restrictions still need application authorization and may benefit from RLS.
- RLS adds transaction-context, role, and policy-testing complexity.

## Implementation if RLS is used
- Document the specific intra-tenant rule first.
- Set authorization context transaction-locally and execute protected queries in the same transaction/connection.
- Never use persistent session-level authorization settings with pooled connections.
- Ensure runtime roles do not have `BYPASSRLS`; consider `FORCE ROW LEVEL SECURITY`.
- Use deny-by-default policies and test missing/malformed context.
- Keep migration and break-glass roles separate and audited.
- Remember privileged PostgreSQL operators can bypass RLS; protect operational access.

## Validation
Tests must prove unauthorized users within the same tenant cannot access restricted rows. Separate tests must prove database routing and DB permissions prevent cross-tenant access even if RLS is disabled.
