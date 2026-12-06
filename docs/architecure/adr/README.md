# Architecture Decision Records (ADRs)

This directory contains the architecture decisions for the AI Customer Support Quality Platform.

## How to read these ADRs

Each ADR records:
- **Context** — the problem and constraints.
- **Decision** — the selected direction.
- **Alternatives** — credible options considered.
- **Consequences** — trade-offs and operational implications.
- **Implementation guidance** — constraints that should be reflected in code and infrastructure.
- **Validation** — how the decision will be tested.

ADRs explain *why* the architecture is shaped as it is. They do not replace the HLD, LLD, API specifications, database schema, threat model, or runbooks.

## Status convention

- **Proposed** — recommended, but not yet ratified through implementation or an explicit project decision.
- **Accepted** — selected as the project's baseline.
- **Deprecated** — no longer recommended for new work.
- **Superseded** — replaced by a later ADR.

## Decision register

| ADR | Decision | Status |
|---|---|---|
| [ADR-001](ADR-001-postgresql-primary-database.md) | PostgreSQL as the primary relational database | Accepted |
| [ADR-002](ADR-002-shared-schema-multi-tenancy.md) | Shared database and shared schema tenancy model | Accepted |
| [ADR-003](ADR-003-postgresql-row-level-security.md) | PostgreSQL RLS for tenant data isolation | Accepted |
| [ADR-004](ADR-004-backend-service-boundaries.md) | NestJS for core business APIs; FastAPI for AI workloads | Accepted |
| [ADR-005](ADR-005-rest-api-architecture.md) | REST as the default synchronous API style | Accepted |
| [ADR-006](ADR-006-nextjs-frontend-and-admin.md) | Next.js for the customer application and administration UI | Accepted |
| [ADR-007](ADR-007-prisma-and-python-data-access.md) | Prisma for NestJS; SQLAlchemy and Alembic for Python | Proposed |
| [ADR-008](ADR-008-authentication-and-authorization.md) | Central identity, tenant membership, RBAC, and service-to-service identity | Proposed |
| [ADR-009](ADR-009-redis-and-background-jobs.md) | Redis and asynchronous job processing strategy | Proposed |
| [ADR-010](ADR-010-document-object-storage.md) | Object storage for uploaded documents and derived artifacts | Proposed |
| [ADR-011](ADR-011-langgraph-ai-orchestration.md) | LangGraph for stateful, multi-step AI workflows | Proposed |
| [ADR-012](ADR-012-opentelemetry-observability.md) | OpenTelemetry for application observability | Proposed |
| [ADR-013](ADR-013-langfuse-ai-observability.md) | Langfuse for LLM tracing and evaluation observability | Proposed |
| [ADR-014](ADR-014-scalability-and-service-evolution.md) | Modular monolith first, with extraction-ready service boundaries | Proposed |

## Project-specific baseline

The current target stack is:

- **Web:** Next.js
- **Core backend:** NestJS
- **AI backend:** Python + FastAPI
- **Primary database:** PostgreSQL
- **Multi-tenancy:** shared database/shared schema, tenant ID on tenant-owned rows
- **Tenant isolation:** PostgreSQL RLS plus application-level authorization
- **API style:** REST by default
- **AI orchestration/observability:** LangGraph and Langfuse are proposed choices
- **Cross-cutting observability:** OpenTelemetry is the proposed standard

Expected scale discussed during architecture planning:
- 10–1,000 organizations
- 50–500 users per organization
- 10,000+ documents per organization
- 100,000+ customer records per organization

These are design targets, not a performance guarantee. Capacity must be established by load tests using representative data and workloads.

## Change process

1. Create a new ADR for a material architecture decision, or amend an existing ADR when the decision is still under consideration.
2. Do not silently rewrite an Accepted ADR after implementation has depended on it.
3. If a decision changes, create a new ADR that supersedes the old one and link both records.
4. Keep the HLD, LLD, deployment documentation, and implementation aligned with Accepted ADRs.
5. Record the decision owner and date when the team ratifies a Proposed ADR.

## Naming

Use sequential names:

`ADR-NNN-short-kebab-case-title.md`

Do not reuse an ADR number, even if an ADR is later rejected or superseded.
