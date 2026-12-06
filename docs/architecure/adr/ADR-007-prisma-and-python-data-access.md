# ADR-007: Data Access Strategy for TypeScript and Python Services

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-001, ADR-003, ADR-004

## Context

The platform uses PostgreSQL from two runtimes: NestJS/TypeScript and FastAPI/Python. The project needs type-safe data access, reliable migrations, transaction scoping for RLS, and clear ownership of schema changes.

## Decision

Proposed baseline:

- Use **Prisma** for NestJS data access and TypeScript model generation.
- Use **SQLAlchemy 2.x** for Python data access.
- Use **Alembic** for Python-side migration tooling only if Python-owned tables or schema changes are introduced.
- Establish one authoritative migration ownership process so Prisma and Alembic do not independently manage the same schema objects.

Initially, NestJS should own migrations for core business tables. Python should access those tables through approved service contracts where possible. If Python needs direct database access for a specific AI-owned data domain, define ownership and migration boundaries before implementation.

## Alternatives considered

### Prisma from both runtimes
Prisma is TypeScript-first and is not a natural Python ORM choice.

### SQLAlchemy for all database access
Possible, but would give up the selected Prisma workflow in NestJS.

### Raw SQL everywhere
Can be efficient and explicit, but increases manual mapping and maintenance overhead.

## Consequences

### Positive
- Prisma provides generated TypeScript types and a productive NestJS workflow.
- SQLAlchemy is mature and Python-native.
- Explicit ownership avoids competing migration histories.

### Negative / trade-offs
- Two data-access libraries increase operational knowledge requirements.
- Cross-runtime schema coordination must be explicit.
- Prisma transaction scoping must be designed carefully to ensure RLS context is set and used on the same transaction connection.

## Implementation guidance

- Maintain a single canonical schema ownership map.
- Never let two migration systems alter the same table independently.
- Use transaction-scoped tenant context for all RLS-protected operations.
- Avoid direct Python writes to NestJS-owned business tables unless a documented use case and contract authorize them.
- Use migrations for all schema changes; do not rely on production `db push` workflows.
- Review generated SQL for constraints, indexes, and RLS policy changes.
- Keep tenant-aware constraints and RLS policies in version-controlled migrations.

## Open questions before acceptance

- Will FastAPI need direct access to PostgreSQL in the first release, or can it use NestJS APIs for business data?
- Which service owns AI-specific persistence such as evaluation traces, embeddings metadata, and workflow checkpoints?
- Will a single migration tool own the full database schema, or will ownership be split by schema/table boundary?

## Validation

- CI verifies migrations from an empty database and from the previous released schema.
- Integration tests prove RLS works through both Prisma and SQLAlchemy paths if both are enabled.
- A migration ownership check prevents overlapping table ownership.
