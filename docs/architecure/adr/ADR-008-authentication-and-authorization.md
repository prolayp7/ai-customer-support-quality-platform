# ADR-008: Authentication, Tenant Membership, Authorization, and Database Routing

- **Status:** Proposed
- **Date:** 2026-12-06 (updated)
- **Related:** ADR-002, ADR-003, ADR-004, ADR-005, ADR-006

## Context
A user may belong to multiple organizations and have different roles in each. With database-per-tenant, authentication, membership validation, authorization, and DB routing must form one trusted server-side flow.

## Decision
Proposed baseline:
1. Use central identity/authentication for human users.
2. Maintain an authoritative tenant registry and membership/authorization model in the control plane or a clearly defined identity provider.
3. NestJS is authoritative for core business authorization.
4. Resolve the active tenant from authenticated identity and validated membership.
5. Resolve tenant DB placement from the trusted control-plane registry. Never accept DB location or connection string from a client.
6. FastAPI authenticates service-to-service calls and receives scoped, verifiable user/tenant context.
7. Distinguish tenant admins from platform admins.
8. Enforce resource permissions inside the selected tenant DB; database-per-tenant does not replace intra-tenant authorization.

## Request flow
1. Authenticate user.
2. Identify requested organization.
3. Validate active membership and permissions.
4. Resolve DB placement and secret reference from control plane.
5. Obtain tenant-scoped DB session.
6. Execute authorized operation.
7. Audit tenant, actor, request ID, and relevant action.

## Implementation guidance
- Keep DB placement and credentials server-side.
- Store secrets in a secret manager.
- Prefer tenant-scoped DB roles/credentials where practical; avoid a universal unrestricted credential.
- Validate membership on tenant switch and sensitive operations.
- Never trust tenant ID, user ID, role, or permission from request body.
- Use scoped service-to-service identity.
- Audit membership/role changes, exports, support access, and DB-placement changes.
- Define time-limited, approved, audited break-glass access.
- Define session revocation and membership-change propagation.

## Open questions
- Which identity provider?
- Is membership authoritative in control plane or identity provider?
- SSO/MFA/session revocation requirements?
- Distinct DB role per tenant or a controlled connection broker?

## Validation
- Tests cover unauthorized tenant selection and privilege escalation.
- Tenant credentials cannot connect to another tenant DB.
- Revocation takes effect within a defined interval.
- FastAPI rejects invalid service identity/context.
- Privileged support and DB-placement changes are auditable.
