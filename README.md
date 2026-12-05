# AI Customer Support Quality & Compliance Platform

An intended enterprise-grade, multi-tenant platform for quality assurance and
compliance analysis of customer support conversations across phone, email, and
live chat. The planned system will combine explainable AI assessments with
supervisor review, model comparison, reference datasets, regression testing,
and reliability monitoring.

> **Development status: Not started.** This repository currently contains
> project documentation and an initial engineering foundation only. The
> application, authentication, dashboards, AI evaluation, RAG, workers, and
> regression testing are not implemented. Architecture descriptions below are
> plans, not claims of existing functionality.

## Project objectives

- Evaluate support interactions consistently against versioned organizational
  policies and quality criteria.
- Surface evidence-backed findings and compliance risks for human review.
- Preserve tenant boundaries and auditable histories for evaluations,
  configuration, and reviewer decisions.
- Compare AI providers and model configurations against controlled reference
  datasets before promotion.
- Monitor reliability, quality drift, cost, and operational health over time.

## Key features (planned)

- Conversation ingestion for calls, email, and live chat.
- Configurable, versioned evaluation criteria and policy references.
- Explainable AI assessments with evidence tied to source conversations.
- Supervisor queues, overrides, and review outcomes.
- Provider abstraction, initially targeting OpenAI, with future Anthropic and
  Gemini support.
- Retrieval-Augmented Generation (RAG) over approved policy material.
- Model comparison, offline evaluation, regression checks, and reliability
  monitoring.
- Tenant-aware access control, auditability, and data retention controls.

None of these product features are implemented yet.

## Technology stack

| Area | Planned technology |
| --- | --- |
| API | Python, FastAPI, Pydantic v2 |
| Persistence and migrations | SQLAlchemy 2.0, PostgreSQL, Alembic, pgvector |
| Asynchronous processing | Celery, Redis |
| Web application | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui |
| Web data and forms | TanStack Query, React Hook Form, Zod |
| Object storage | MinIO |
| AI | OpenAI API initially, embeddings, custom Python orchestration |
| Testing | pytest, HTTPX, Playwright |
| Observability | OpenTelemetry |
| Local infrastructure | Docker, Docker Compose |

## System architecture

The planned design is a modular monolith: a web client uses a versioned API;
the API owns domain and tenant boundaries, PostgreSQL persistence, and job
dispatch; workers perform longer-running evaluations; and approved AI
providers and object storage are accessed behind application abstractions.
The deployment topology and integrations will be refined as implementation
begins.

### Overall system architecture

```mermaid
flowchart LR
    User[Agents and supervisors] --> Web[Next.js web application]
    Web --> API[FastAPI modular monolith]
    API --> DB[(PostgreSQL and pgvector)]
    API --> Redis[(Redis broker)]
    API --> Store[(MinIO object storage)]
    Redis --> Worker[Celery workers]
    Worker --> DB
    Worker --> Store
    Worker --> AI[AI provider abstraction]
    AI --> OpenAI[OpenAI API initially]
    API --> Telemetry[OpenTelemetry instrumentation]
    Worker --> Telemetry
```

### Monorepo directory structure

```text
ai-customer-support-quality-platform/
├── apps/
│   ├── web/                       # Planned Next.js application
│   └── api/
│       ├── app/
│       │   ├── core/              # Configuration and shared application concerns
│       │   ├── modules/           # Domain modules
│       │   ├── ai/                # Provider and evaluation orchestration
│       │   ├── workers/           # Background task definitions
│       │   ├── database/          # Persistence setup
│       │   ├── schemas/           # API and domain schemas
│       │   └── utils/             # Small shared utilities
│       ├── migrations/            # Alembic migrations
│       ├── tests/
│       ├── scripts/
│       └── pyproject.toml
├── infrastructure/
│   ├── docker/
│   ├── postgres/
│   ├── redis/
│   └── minio/
├── datasets/
│   ├── reference/
│   ├── scenarios/
│   └── expected_results/
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   ├── decisions/
│   └── evaluation-results/
├── scripts/
├── docker-compose.yml
├── .env.example
├── .gitignore
├── README.md
└── NOTICE.md
```

Directory-level README files mark planned locations; no empty application
implementation files have been added.

## Core application modules (planned)

The backend is expected to be organized around cohesive modules such as
organizations and tenants, users and access control, conversation ingestion,
policies and evaluation criteria, evaluations, human reviews, model
configurations, datasets, and audit events. Shared infrastructure concerns
belong in `core`, `database`, and `utils`; provider and prompt orchestration
belong in `ai`. These modules do not exist yet.

## Database architecture overview (planned)

PostgreSQL is the source of truth for tenant-owned records, configuration,
evaluation results, review decisions, and audit history. Relational data will
use SQLAlchemy 2.0 and Alembic. pgvector is planned for embeddings that support
policy retrieval, avoiding a separate vector database at the initial scale.
Object storage is intended for larger source artifacts where appropriate;
retention, encryption, and access policies need to be established before
handling real customer data.

## Multi-tenant architecture (planned)

Tenant-owned records are expected to carry an organization/tenant identifier.
The application will derive tenant scope from authenticated identity rather
than trust caller-supplied tenant identifiers, enforce it in service and
repository boundaries, and use PostgreSQL Row-Level Security (RLS) as a
database-level defense in depth. Connection-pool and transaction behavior
must set and clear tenant context safely. No tenant isolation is implemented
yet, and real customer data must not be loaded before these controls are
designed, implemented, and tested.

## AI evaluation workflow (planned)

The intended pipeline normalizes an interaction, selects immutable versions
of criteria and prompts, retrieves approved policy context as needed, invokes
a provider through an abstraction, validates the structured response, and
computes deterministic application-level scores. Results should include
evidence and provenance and enter a human review path when required. AI
outputs are advisory; deterministic validation and human oversight are
essential. This pipeline is not implemented.

```mermaid
flowchart LR
    Input[Conversation input] --> Normalize[Normalize and redact]
    Normalize --> Version[Select criteria and prompt versions]
    Version --> Retrieve[Retrieve approved policy context]
    Retrieve --> Provider[Provider abstraction]
    Provider --> Validate[Validate structured findings]
    Validate --> Score[Deterministic scoring]
    Score --> Persist[Persist result and provenance]
    Persist --> Review[Supervisor review]
```

## RAG architecture (planned)

Approved policy documents may be parsed, chunked, versioned, and embedded into
pgvector. Retrieval should be tenant-scoped and constrained to authorized,
approved sources. Retrieved passages should be traceable in assessments, and
the system should treat retrieved text as untrusted input rather than
instructions. Indexing, retrieval quality checks, deletion propagation, and
document lifecycle controls remain design and implementation work.

## Human review workflow (planned)

Supervisors are expected to review flagged or sampled assessments, inspect
supporting conversation evidence and policy citations, record agreement or
correction, and provide reasoned overrides. Reviewer actions should be
auditable and should not silently rewrite the original model output. Review
queues and audit workflows are not implemented.

## Model comparison architecture (planned)

Candidate model/provider configurations should run against the same
versioned inputs, criteria, and evaluation harness. The comparison layer
should record configuration and prompt versions, normalized outputs, quality
metrics, latency, and cost so results are reproducible. Provider credentials
must be managed outside source control. No comparison capability is
implemented.

## AI regression testing architecture (planned)

Curated, privacy-reviewed reference datasets and expected outcomes should be
used to detect regressions in quality, policy adherence, structured output,
latency, and cost. Changes to models, prompts, retrieval, or criteria should
be evaluated before promotion, with human approval for release thresholds.
No datasets or regression runner have been implemented.

### Model regression testing pipeline

```mermaid
flowchart LR
    Change[Candidate model, prompt, or criteria] --> Suite[Versioned reference suite]
    Suite --> Run[Run controlled evaluations]
    Run --> Metrics[Compare quality, safety, latency, and cost]
    Metrics --> Gate{Promotion thresholds met?}
    Gate -->|No| Investigate[Review failures and revise]
    Gate -->|Yes| Approve[Human approval]
    Approve --> Promote[Promote configuration]
    Promote --> Monitor[Monitor production reliability]
```

## Background job processing (planned)

Celery and Redis are intended for tasks that should not block API requests,
such as ingestion, evaluation, embedding, and regression runs. Jobs should be
idempotent where possible, tenant-scoped, bounded by retries and timeouts, and
observable. The API should persist durable state transitions and report
failures rather than imply success after a failed task. Workers and task
definitions are not implemented.

```mermaid
flowchart LR
    Client[Web client] --> API[FastAPI]
    API --> DB[(PostgreSQL: job state)]
    API --> Broker[(Redis broker)]
    Broker --> Worker[Celery worker]
    Worker --> Provider[AI and storage integrations]
    Worker --> DB
    Worker --> Telemetry[OpenTelemetry]
    API --> Telemetry
```

## Security architecture (planned)

- Keep secrets in local environment or an approved secret manager; never in
  source control, images, logs, or test fixtures.
- Enforce tenant authorization at application boundaries and PostgreSQL RLS.
- Apply least privilege, input validation, secure session design, and
  dependency/license review as implementation begins.
- Minimize, redact, encrypt, and retain conversation data only under an
  approved data-handling policy.
- Audit privileged changes and human overrides without logging unnecessary
  sensitive conversation content.
- Treat model output and retrieved documents as untrusted; validate outputs
  before persistence or display.
- Use TLS and production-grade secrets and access controls outside local
  development.

These are design intentions, not implemented controls or a security
certification.

## Docker development setup

Docker Compose currently describes local PostgreSQL with pgvector, Redis, and
MinIO services. API and web application containers are intentionally not
connected yet because their application code and package manifests do not
exist. The backend and frontend Dockerfiles are starter build definitions and
will become buildable when those app scaffolds are added.

1. Install Docker Engine and the Docker Compose plugin.
2. Copy `.env.example` to `.env` and set local-only database and MinIO
   credentials. Keep the `DATABASE_URL` credentials aligned with
   `POSTGRES_USER` and `POSTGRES_PASSWORD`. If running an API directly on the
   host, use `localhost` instead of `postgres` in `DATABASE_URL`. Do not commit
   `.env`.
3. Start infrastructure with `docker compose up -d`.
4. Stop it with `docker compose down`. Add `-v` only when intentionally
   discarding local database and object-storage data.

Local ports are bound to `127.0.0.1`; do not expose this development stack
directly to the internet.

## Environment configuration

`.env.example` contains placeholders only. Copy it to `.env` and replace the
empty credentials with unique local development values. Values in the sample
`DATABASE_URL` are illustrative placeholders, not usable credentials; keep
its user/password aligned with the PostgreSQL variables and use `postgres` as
the hostname only for clients running in the Compose network. Keep real
`.env` files untracked and never paste production credentials into issue
reports or logs.

## Installation instructions

There is no runnable API or web application to install yet. For the current
infrastructure-only foundation:

```bash
cp .env.example .env
# Edit .env and supply unique local-only passwords and MinIO credentials.
docker compose up -d
```

Python and Node dependencies will be installed after the corresponding
application scaffolds are introduced. No production deployment procedure is
defined yet.

## Database migration instructions

No schema or Alembic migration exists yet. Once the API is implemented, the
intended workflow will use Alembic from `apps/api`:

```bash
cd apps/api
alembic upgrade head
```

Do not run this command until Alembic configuration and migrations have been
added.

## Seeder instructions

No seed data or seeder is included. Add only synthetic, non-sensitive
development fixtures when the data model is established. Reference evaluation
datasets should be reviewed for privacy and usage rights before inclusion.

## Backend testing instructions

No backend tests exist yet. The planned test stack is pytest and HTTPX, with
unit, integration, tenant-isolation, and migration coverage added alongside
implementation. Run tests from `apps/api` after the test suite is established.

## Frontend testing instructions

No frontend application or tests exist yet. The planned browser test stack is
Playwright. Add component and end-to-end coverage when the Next.js scaffold
and user workflows are implemented.

## API documentation URL

When the FastAPI application is running, its interactive OpenAPI UI is
expected at `http://localhost:8000/docs`. The API does not exist yet, so this
URL is not currently available.

## Development roadmap

1. Establish application scaffolds, local configuration, and CI conventions.
2. Define tenant, identity, authorization, audit, and data lifecycle
   foundations.
3. Implement conversation and policy/criteria domain workflows.
4. Add deterministic evaluation contracts and human review.
5. Add provider abstraction and explainable AI evaluation.
6. Add tenant-safe RAG and curated reference datasets.
7. Add comparison, regression gates, and reliability monitoring.
8. Harden operational security, observability, and deployment.

This roadmap is directional; priorities and acceptance criteria remain to be
agreed by the repository owner.

## Engineering decisions

| Decision | Rationale |
| --- | --- |
| Modular monolith before microservices | Keeps early development and deployment understandable while preserving clear domain boundaries; split services only when evidence warrants it. |
| FastAPI for the backend | Provides a Python-native API framework with typed request handling and OpenAPI support. |
| Next.js for the frontend | Provides a mature React application framework suitable for an evolving product UI. |
| PostgreSQL as the primary database | Provides transactional relational storage and mature operational tooling for core platform records. |
| pgvector instead of a separate vector database | Keeps initial retrieval infrastructure close to source data and reduces operational components; revisit if scale or isolation needs change. |
| Redis and Celery for asynchronous processing | Separate longer-running jobs from request latency using familiar Python task infrastructure. |
| Custom Python AI orchestration initially | Allows explicit control over provider calls, validation, retries, and provenance without committing early to an orchestration framework. |
| Deterministic application-level scoring | Keeps score calculation testable and consistent rather than delegating arithmetic or policy thresholds to generative output. |
| Immutable prompt and evaluation-criteria versions | Makes results traceable and enables meaningful comparison and regression reproduction. |
| Human-in-the-loop evaluation | Keeps consequential quality and compliance decisions reviewable by accountable people. |
| PostgreSQL Row-Level Security for tenant isolation | Adds database-enforced defense in depth alongside application authorization, subject to careful connection and transaction context handling. |
| Regression testing before model promotion | Detects quality or reliability changes against controlled reference cases before rollout. |

These are initial decisions for validation during implementation, not evidence
that the corresponding mechanisms exist.

## Known limitations

- The project is documentation and infrastructure configuration only.
- Application containers, APIs, UI, authentication, persistence models, jobs,
  AI integrations, and tests are not implemented.
- No production secrets, sample customer conversations, or real datasets are
  included.
- Dockerfiles are starter definitions and cannot build runnable application
  images until each app's source and dependency manifest is added.
- Operational policies for retention, privacy, access, and deployment still
  require owner review.

## Copyright and proprietary ownership

Copyright (c) 2026 Prolay Kumar Panda.

All Rights Reserved.

This repository is publicly accessible for viewing and evaluation purposes
only. No general permission is granted to copy, modify, distribute,
sublicense, or commercially use this code without prior written permission
from the copyright owner. See [NOTICE.md](./NOTICE.md). No open-source
license is granted by this repository. Third-party dependencies remain
subject to their respective licenses.
