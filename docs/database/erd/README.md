# Control-plane ERD v2

Files:
- `control-plane-erd.md` — full logical ERD, entity catalogue, constraints, and implementation notes.
- `control-plane.dbml` — editable DBML source for diagramming tools.

Database: `ai_qa_platform_db`  
Schema: `app`

This version incorporates:
- Tenant invitations.
- Tenant-scoped RBAC with composite tenant-integrity constraints.
- Provisioning step attempt history.
- Migration attempt history.
- Explicitly deferred billing/subscription/feature-entitlement scope.
- Placement and domain uniqueness rules.

The ERD is a logical design proposal, not executable migrations. Review and approve it before generating Prisma models and SQL migrations.
