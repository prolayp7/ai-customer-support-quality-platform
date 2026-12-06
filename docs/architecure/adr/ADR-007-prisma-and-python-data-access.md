# ADR-007: Data Access and Migration Strategy Across Tenant Databases

- **Status:** Proposed
- **Date:** 2026-12-06 (updated)
- **Related:** ADR-001, ADR-002, ADR-003, ADR-004

## Context
NestJS and FastAPI may access PostgreSQL. The architecture now has a control-plane database plus one database per tenant. Data access must route safely, keep schemas in sync, and avoid competing migration histories.

## Decision
Proposed baseline:
- Prisma for NestJS data access.
- SQLAlchemy 2.x for Python data access where direct DB access is justified.
- Alembic only for clearly Python-owned schema objects if migration ownership is deliberately split.
- One authoritative migration owner per schema/table set.
- A trusted database-routing abstraction resolves control-plane vs tenant database using authenticated request context.

Control-plane migrations and tenant database migrations are tracked independently. Do not let Prisma and Alembic both manage the same tables.

## Consequences
- Type-safe TypeScript access and Python-native data access.
- Multiple clients and runtimes increase operational complexity.
- Dynamic database routing and client lifecycle require careful pool management.
- Tenant DB migrations become a fleet operation.

## Implementation guidance
- Keep control-plane DB access separate from tenant DB access.
- Resolve tenant ID from authenticated identity and validated membership.
- Never accept database URL, hostname, database name, or credentials from the client.
- Store credentials in a secret manager; registry stores secret references only.
- Implement bounded pools, idle eviction, reuse, and metrics; do not create an unbounded Prisma client/pool per tenant.
- Track schema version and migration status per database.
- Make migrations batchable, retryable, observable, and safe after partial failure.
- Avoid direct Python writes to NestJS-owned business tables unless ownership is explicitly defined.
- If RLS is used for intra-tenant authorization, apply transaction-local context as described in ADR-003.

## Open questions
- Will FastAPI access tenant DBs directly initially, or use authorized NestJS APIs?
- Which service owns AI-specific persistence/checkpoints?
- Will Prisma own all tenant schema migrations, with Python migrations limited to separate AI-owned tables?
- What pool limits and eviction policy will be used?

## Validation
- Tests prove tenant routing resolves only the authorized DB.
- Migration tests cover new DB, upgrade, partial failure, and retry.
- Connection tests simulate many tenants and prove pools are bounded.
