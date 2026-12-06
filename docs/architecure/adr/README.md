# Architecture Decision Records (ADRs)

ADRs record the context, decision, alternatives, consequences, implementation guidance, and validation for material architecture choices.

## Status
- **Proposed** — recommended but not yet ratified.
- **Accepted** — selected baseline.
- **Deprecated** — no longer recommended.
- **Superseded** — replaced by a later ADR.

## Decision register

| ADR | Decision | Status |
|---|---|---|
| ADR-001 | PostgreSQL as the primary relational database platform | Accepted |
| ADR-002 | Dedicated PostgreSQL database per tenant, plus a control-plane database | Accepted |
| ADR-003 | RLS as optional intra-tenant defense in depth, not the primary tenant boundary | Proposed |
| ADR-004 | NestJS for core business APIs; FastAPI for AI workloads | Accepted |
| ADR-005 | REST as the default synchronous API style | Accepted |
| ADR-006 | Next.js for customer application and administration UI | Accepted |
| ADR-007 | Prisma for NestJS; SQLAlchemy/Alembic for Python-owned data | Proposed |
| ADR-008 | Authentication, tenant membership, authorization, and database routing | Proposed |
| ADR-009 | Redis and asynchronous job processing | Proposed |
| ADR-010 | Object storage for documents and derived artifacts | Proposed |
| ADR-011 | LangGraph for stateful AI workflows | Proposed |
| ADR-012 | OpenTelemetry for application observability | Proposed |
| ADR-013 | Langfuse for LLM tracing and evaluation observability | Proposed |
| ADR-014 | Modular monolith first, with extraction-ready service boundaries | Proposed |

## Architecture baseline

- Web: Next.js
- Core backend: NestJS
- AI backend: Python + FastAPI
- Database platform: PostgreSQL
- Tenancy: **dedicated PostgreSQL database per tenant**
- Control plane: separate database for tenant registry, placement metadata, provisioning state, and explicitly global platform data
- Tenant routing: trusted backend validates membership, resolves database placement, and opens a tenant-scoped connection
- RLS: optional for intra-tenant row restrictions; not the primary tenant-to-tenant boundary
- API style: REST by default

## Important distinction

Database-per-tenant means a distinct PostgreSQL database for each tenant. It does **not** require a separate PostgreSQL server or cluster per tenant. Initially, multiple tenant databases may reside on shared PostgreSQL clusters. Selected tenants can later be moved to dedicated clusters for compliance, residency, performance, or isolation requirements.

The control-plane database is shared intentionally, but must contain only platform/control-plane data—not tenant business records.

The expected 10–1,000 organizations, 50–500 users per organization, 10,000+ documents, and 100,000+ customers per organization are planning targets, not performance guarantees. Validate provisioning, migrations, connection limits, and workload capacity with representative tests.

## Change process

Create a new ADR for material decisions. Do not silently rewrite an Accepted ADR after implementation depends on it. When a decision changes, create a new ADR that supersedes the previous one. Keep HLD, LLD, deployment docs, and implementation aligned.
