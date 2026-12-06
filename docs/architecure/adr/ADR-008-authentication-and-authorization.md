# ADR-008: Authentication, Tenant Membership, and Authorization

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture and security
- **Related ADRs:** ADR-002, ADR-003, ADR-004, ADR-005, ADR-006

## Context

The platform is multi-tenant. A user may belong to one or more organizations and may hold different roles in each organization. The system also has platform-level administrators and internal service identities.

Authentication establishes who is calling. Authorization determines what that identity may do, within which tenant and resource scope.

## Decision

Proposed baseline:

1. Maintain a central identity and session/authentication flow for human users.
2. Model organization membership explicitly, with roles and/or permissions scoped to a tenant.
3. NestJS is the authoritative enforcement point for core business authorization.
4. Every request must resolve a validated active tenant membership before tenant-scoped operations.
5. FastAPI must authenticate service-to-service requests and receive a narrowly scoped, verifiable user/tenant context.
6. Use separate platform-administration permissions; a tenant administrator is not automatically a platform administrator.
7. Enforce authorization on the server for every operation, not only in the UI.

The specific identity provider and token/session implementation remain open until security and deployment requirements are finalized.

## Alternatives considered

### Custom authentication implementation
Offers control but creates responsibility for password security, MFA, recovery, session revocation, token lifecycle, and security maintenance.

### External identity provider
Can reduce identity-management burden and provide mature MFA/SSO features, but introduces provider cost, integration, and dependency considerations.

### Role-only authorization
Simple, but can become restrictive as permissions and resource-level rules grow.

## Consequences

### Positive
- Tenant membership and authorization are explicit.
- The same policy model can be applied across APIs and UI surfaces.
- Internal AI services do not become an authorization bypass.

### Negative / trade-offs
- Cross-service identity propagation needs careful design.
- Roles and permissions need governance and migration strategy.
- Platform support access requires auditability and strong controls.

## Implementation guidance

- Store user identity separately from tenant membership.
- Model membership status, role/permission assignments, invitation state, and revocation.
- Validate active membership on tenant selection and sensitive operations.
- Use short-lived access credentials and a secure refresh/session strategy appropriate to the selected provider.
- Never trust tenant ID, user ID, role, or permission claims supplied in an unverified request body.
- Use audience- and scope-restricted service credentials for service-to-service communication.
- Propagate correlation IDs and actor identity, but do not propagate long-lived user secrets.
- Audit privileged actions, membership changes, role changes, exports, and cross-tenant support access.
- Define break-glass access separately, with approval, time limits, and immutable audit events.

## Open questions before acceptance

- Which identity provider or self-hosted identity solution will be used?
- Will the first release require SSO/SAML/OIDC, MFA, or both?
- Which permission model is required: role-based only, RBAC with permission grants, or resource-level attributes?
- How will session revocation and tenant switching work?

## Validation

- Automated tests cover horizontal and vertical privilege escalation.
- Tenant membership revocation takes effect within a defined time.
- Service-to-service calls without valid identity are rejected.
- Privileged support actions are auditable.
