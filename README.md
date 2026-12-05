# AI Customer Support Quality & Compliance Platform

> **Enterprise-oriented, multi-tenant AI quality assurance and compliance platform**  
> **Architecture:** Next.js + NestJS + FastAPI + PostgreSQL/pgvector  
> **Repository:** `ai-customer-support-quality-platform`  
> **Status:** Architecture and repository foundation — implementation is incremental.

**Copyright (c) 2026 Prolay Kumar Panda. All Rights Reserved.**

This repository is publicly accessible for viewing and technical evaluation. No general license is granted to copy, modify, distribute, sublicense, or commercially use the original code without prior written permission from the copyright owner. Third-party dependencies and assets remain subject to their respective licenses and terms. See [`NOTICE.md`](NOTICE.md).

---

## Table of Contents

- [1. Product Overview](#1-product-overview)
- [2. Product Goals and Non-Goals](#2-product-goals-and-non-goals)
- [3. Requirements and Scale Assumptions](#3-requirements-and-scale-assumptions)
- [4. Technology Stack](#4-technology-stack)
- [5. Architecture Principles](#5-architecture-principles)
- [6. High-Level Design (HLD)](#6-high-level-design-hld)
  - [6.1 System Context](#61-system-context)
  - [6.2 Container and Service Architecture](#62-container-and-service-architecture)
  - [6.3 Service Ownership and Boundaries](#63-service-ownership-and-boundaries)
  - [6.4 Request and Event Communication](#64-request-and-event-communication)
  - [6.5 Conversation Evaluation Flow](#65-conversation-evaluation-flow)
  - [6.6 Knowledge Ingestion and RAG Flow](#66-knowledge-ingestion-and-rag-flow)
  - [6.7 Human Review Flow](#67-human-review-flow)
  - [6.8 Regression and Model Promotion Flow](#68-regression-and-model-promotion-flow)
- [7. Multi-Tenancy and Database Strategy](#7-multi-tenancy-and-database-strategy)
- [8. Low-Level Design (LLD)](#8-low-level-design-lld)
  - [8.1 Monorepo Layout](#81-monorepo-layout)
  - [8.2 NestJS Internal Module Structure](#82-nestjs-internal-module-structure)
  - [8.3 FastAPI Internal Module Structure](#83-fastapi-internal-module-structure)
  - [8.4 Frontend Structure](#84-frontend-structure)
  - [8.5 API Design](#85-api-design)
  - [8.6 Shared Contracts](#86-shared-contracts)
  - [8.7 Core Domain Models](#87-core-domain-models)
  - [8.8 Evaluation Data Contract](#88-evaluation-data-contract)
  - [8.9 Deterministic Scoring](#89-deterministic-scoring)
  - [8.10 Job Processing and Reliability](#810-job-processing-and-reliability)
  - [8.11 Security Controls](#811-security-controls)
  - [8.12 Observability](#812-observability)
- [9. Deployment and Scaling Strategy](#9-deployment-and-scaling-strategy)
- [10. Testing Strategy](#10-testing-strategy)
- [11. Repository Setup](#11-repository-setup)
- [12. Environment Variables](#12-environment-variables)
- [13. Database Migrations and Seed Data](#13-database-migrations-and-seed-data)
- [14. Local Development Workflow](#14-local-development-workflow)
- [15. CI/CD Strategy](#15-cicd-strategy)
- [16. Engineering Decisions (ADRs)](#16-engineering-decisions-adrs)
- [17. Delivery Roadmap](#17-delivery-roadmap)
- [18. Known Risks and Open Design Decisions](#18-known-risks-and-open-design-decisions)
- [19. Contribution and Git Workflow](#19-contribution-and-git-workflow)
- [20. Copyright and Proprietary Notice](#20-copyright-and-proprietary-notice)

---

# 1. Product Overview

The AI Customer Support Quality & Compliance Platform helps businesses evaluate customer-support interactions at scale. It processes phone-call transcripts, emails, and live-chat conversations; evaluates agent responses against configurable quality criteria and organization-approved knowledge; identifies unsupported claims and potential policy violations; and provides explainable findings for human review.

The platform is designed as a **service-oriented monorepo** with three independently deployable application components:

1. **Next.js web application** — organization workspace, reviewer experience, and platform administration.
2. **NestJS business API** — identity integration, tenant and organization management, users and roles, customers, agents, conversation lifecycle, review workflow, and business operations.
3. **Python/FastAPI AI service** — document processing, embeddings, retrieval, LLM orchestration, structured evaluation, scoring, model comparison, datasets, and regression execution.

The initial deployment is not a network of dozens of microservices. NestJS and FastAPI are independently deployable applications with explicit module boundaries. Their internal modules should be designed so selected capabilities can be extracted into services later without replacing the domain model or rewriting every consumer.

## 1.1 Core Capabilities

- Multi-tenant organization and user management.
- Five roles: Super Admin, Organization Admin, Quality Manager, Reviewer, and Support Agent.
- Conversation import from JSON, CSV, and TXT.
- Phone, email, and chat conversation normalization.
- Knowledge base ingestion for policies, FAQs, product documentation, and refund guidelines.
- Tenant-aware semantic retrieval using PostgreSQL and pgvector.
- Configurable evaluation criteria, weights, thresholds, and mandatory checks.
- Structured AI evaluation with conversation evidence and document citations.
- Deterministic application-side weighted scoring.
- Human review, score correction, approval, and rejection.
- Immutable prompt, criteria, model, and configuration versions.
- Side-by-side model and prompt comparison.
- Reference datasets and regression tests.
- Promotion gates that block configurations that fail quality thresholds.
- Asynchronous batch processing, retries, cancellation, and recovery.
- AI execution telemetry, token accounting, cost estimation, and latency reporting.
- Quality, compliance, cost, and model-performance analytics.

## 1.2 Main User Roles

| Role | Typical responsibilities |
|---|---|
| Super Admin | Platform-level organization lifecycle, platform health, and authorized support operations |
| Organization Admin | Organization settings, membership, roles, integrations, and tenant configuration |
| Quality Manager | Evaluation policies, criteria, review assignment, quality analytics, and quality operations |
| Reviewer | Inspect AI findings, correct scores, add feedback, approve/reject findings, and run authorized tests |
| Support Agent | View permitted conversations and feedback relating to their own work |

Permissions are enforced by the backend. Hiding a frontend control is not an authorization mechanism.

---

# 2. Product Goals and Non-Goals

## 2.1 Goals

1. **Explainability:** Findings must link to specific conversation messages and authorized knowledge-base evidence.
2. **Evidence discipline:** The AI must distinguish verified, contradicted, unsupported, and insufficient-evidence outcomes.
3. **Tenant isolation:** No user, worker, query, retrieval operation, or export may access another tenant's data without an explicitly authorized platform-level operation.
4. **Human accountability:** Human corrections must be retained separately from original AI output.
5. **Reproducibility:** Every evaluation must record the exact prompt, criteria, model, provider, knowledge snapshot, and configuration versions used.
6. **Reliability:** Long-running work must be asynchronous, idempotent, observable, retryable, and recoverable.
7. **Model safety:** A cheaper or newer model must not be promoted solely because it is faster or less expensive. It must pass reference-dataset quality gates.
8. **Evolution:** Service and data boundaries should support independent scaling and selective service extraction.

## 2.2 Non-Goals for the Initial Release

- Immediate adoption of Kubernetes.
- A microservice for every domain module.
- Kafka before event throughput or replay requirements justify it.
- A separate vector database before pgvector limitations are demonstrated.
- Autonomous agents making unreviewed policy or employment decisions.
- Direct ingestion of live telephony/email provider traffic before the import-based workflow is stable.
- Automatic production model promotion without an explicit approval policy.
- Guaranteeing that an LLM output is factually correct merely because it is valid JSON.

---

# 3. Requirements and Scale Assumptions

The architecture is intended to evolve toward the following planning envelope. These are design targets, not claims about current tested capacity.

| Dimension | Planning assumption |
|---|---:|
| Organizations | 10–1,000 |
| Users per organization | 50–500 |
| Total users at upper bound | Up to 500,000 |
| Knowledge documents per organization | 10,000+ |
| Documents at 1,000 organizations | 10 million+ |
| Customer records per organization | 100,000+ |
| Conversations | Potentially millions over time |
| Conversation messages | Potentially tens or hundreds of millions |
| AI workload | Bursty, queue-based, provider-rate-limited |

The upper-bound figures do not imply that every tenant has the same workload or that all data should be placed on one database instance. Capacity must be established through workload modelling, load testing, query plans, provider limits, and production telemetry.

## 3.1 Capacity Planning Inputs to Measure

Before selecting instance sizes or partition boundaries, measure:

- New conversations per tenant per day.
- Average and p95 messages per conversation.
- Average transcript size and attachment size.
- Documents ingested per day and average pages per document.
- Average chunks and embedding dimensions per document.
- Evaluation jobs per minute and average tokens per evaluation.
- Retrieval QPS and vector-search latency.
- Retention requirements for transcripts, documents, AI traces, and audit logs.
- Peak simultaneous users and dashboard query patterns.
- Provider rate limits, token throughput, and failure rates.

Avoid sizing infrastructure from organization count alone. A small number of high-volume tenants can create more load than hundreds of low-volume tenants.

---

# 4. Technology Stack

Versions should be pinned and upgraded deliberately. The versions below identify the selected technology families, not a promise that every latest version has been tested together.

| Area | Technology | Responsibility |
|---|---|---|
| Web | Next.js, React, TypeScript | Organization workspace and administration |
| UI | Tailwind CSS, shadcn/ui | Design system and components |
| Client data | TanStack Query | Server-state fetching and cache |
| Forms | React Hook Form, Zod | Form state and client validation |
| Business API | NestJS, TypeScript | Business domains and REST APIs |
| AI API | Python, FastAPI, Pydantic | AI and retrieval capabilities |
| Business ORM | Prisma initially (or TypeORM, choose one) | NestJS-owned relational data |
| AI ORM | SQLAlchemy 2.x | FastAPI-owned relational data |
| Business migrations | Prisma Migrate | NestJS-owned schemas |
| AI migrations | Alembic | FastAPI-owned schemas |
| Primary relational store | PostgreSQL | Platform, business, and AI data domains |
| Vector search | pgvector | Embedding storage and similarity search |
| Business jobs | BullMQ | NestJS-owned asynchronous jobs |
| AI jobs | Celery | Python AI/document/regression jobs |
| Cache and broker (initial) | Redis | Cache and queue transport |
| Object storage | S3-compatible storage / MinIO locally | Documents, imports, and attachments |
| API contracts | OpenAPI, JSON Schema | Versioned service contracts |
| Observability | OpenTelemetry | Traces, metrics, and logs |
| AI observability | Langfuse (optional integration) | Prompt, model, and trace inspection |
| Backend tests | Jest, Pytest, HTTPX | Unit and integration tests |
| Browser tests | Playwright | End-to-end tests |
| Local infrastructure | Docker Compose | Reproducible local environment |

**ORM rule:** Do not use Prisma and TypeORM together for the same NestJS database. This design selects Prisma as the initial NestJS ORM. If the implementation later chooses TypeORM, record the change in an ADR and keep one migration authority per database.

**Queue rule:** BullMQ and Celery are separate queue systems. They may initially use the same Redis deployment with isolated credentials, logical databases or key prefixes as appropriate, but they must not consume each other's queue data. Cross-service work uses versioned events/contracts, not direct manipulation of another framework's queue internals.

---

# 5. Architecture Principles

1. **Service ownership:** Each service owns its domain logic and writes to its own databases.
2. **No shared-table writes:** NestJS must not write FastAPI-owned tables, and FastAPI must not write NestJS-owned tables.
3. **API and event contracts:** Cross-service communication uses documented, versioned contracts.
4. **Tenant context is trusted only after validation:** Never trust a tenant ID merely because it appears in a request body or header.
5. **Database routing is abstracted:** Business code asks for a tenant-scoped unit of work; it does not construct database names.
6. **Async by default for expensive work:** Document parsing, embedding, batch evaluation, and regression runs execute in workers.
7. **Idempotent processing:** Retried requests and duplicate event deliveries must not create duplicate business effects.
8. **Immutable evaluation inputs:** Historical results retain references to immutable versions and evidence snapshots.
9. **Deterministic business rules:** Authorization, mandatory failure rules, weighted scoring, regression gates, and promotion decisions are application logic—not LLM decisions.
10. **Fail closed on tenant uncertainty:** Missing or invalid tenant context must reject access rather than fall back to a default tenant.
11. **Observability at boundaries:** Propagate trace IDs and correlation IDs across HTTP requests, events, workers, and AI provider calls.
12. **Scale from evidence:** Add partitions, replicas, dedicated tenant databases, or new services in response to measured bottlenecks.

---

# 6. High-Level Design (HLD)

## 6.1 System Context

```mermaid
flowchart LR
    SA[Super Admin]
    OA[Organization Admin]
    QM[Quality Manager]
    RV[Reviewer]
    AG[Support Agent]

    WEB[Next.js Web Application]
    BUSINESS[NestJS Business API]
    AI[FastAPI AI Service]
    STORAGE[(S3 / MinIO)]
    PG[(PostgreSQL Data Domains)]
    REDIS[(Redis)]
    PROVIDERS[LLM and Embedding Providers]
    OBS[OpenTelemetry / Langfuse]

    SA --> WEB
    OA --> WEB
    QM --> WEB
    RV --> WEB
    AG --> WEB

    WEB -->|HTTPS REST| BUSINESS
    BUSINESS -->|Internal REST| AI
    BUSINESS -->|Versioned events| REDIS
    AI -->|AI jobs| REDIS
    BUSINESS --> PG
    AI --> PG
    BUSINESS --> STORAGE
    AI --> STORAGE
    AI --> PROVIDERS
    BUSINESS --> OBS
    AI --> OBS
```

The browser communicates with the NestJS business API for user-facing business operations. The browser should not receive database credentials or direct access to internal worker infrastructure. FastAPI endpoints are internal service endpoints unless a specific, secured browser-facing use case is explicitly designed.

## 6.2 Container and Service Architecture

```mermaid
flowchart TB
    subgraph EDGE["Edge Layer"]
        CDN[CDN / WAF]
        LB[Load Balancer / Reverse Proxy]
    end

    subgraph APPS["Application Layer"]
        WEB1[Next.js Instance]
        WEB2[Next.js Instance]
        API1[NestJS API Instance]
        API2[NestJS API Instance]
        AIAPI1[FastAPI Instance]
        AIAPI2[FastAPI Instance]
    end

    subgraph JOBS["Worker Layer"]
        BWORKER[BullMQ Worker Processes]
        AWORKER[Celery AI Workers]
        DWORKER[Document Processing Workers]
        RWORKER[Regression Workers]
    end

    subgraph MESSAGING["Messaging and Cache"]
        REDISB[(Redis: BullMQ)]
        REDISA[(Redis: Celery)]
        OUTBOX[Outbox Publisher]
    end

    subgraph DATA["Data Layer"]
        CONTROL[(Platform PostgreSQL)]
        BUSINESS[(Business PostgreSQL)]
        AIDB[(AI PostgreSQL + pgvector)]
        OBJECT[(S3 / MinIO)]
        POOL[PgBouncer / Connection Pooling]
    end

    subgraph EXTERNAL["External Systems"]
        LLM[LLM Providers]
        EMB[Embedding Providers]
        TELEMETRY[OTel Collector / Langfuse]
    end

    CDN --> LB
    LB --> WEB1
    LB --> WEB2
    LB --> API1
    LB --> API2

    WEB1 --> API1
    WEB2 --> API2
    API1 --> AIAPI1
    API2 --> AIAPI2

    API1 --> REDISB
    API2 --> REDISB
    REDISB --> BWORKER
    BWORKER --> OUTBOX

    OUTBOX --> REDISA
    AIAPI1 --> REDISA
    AIAPI2 --> REDISA
    REDISA --> AWORKER
    REDISA --> DWORKER
    REDISA --> RWORKER

    API1 --> POOL
    API2 --> POOL
    AIAPI1 --> POOL
    AIAPI2 --> POOL
    POOL --> CONTROL
    POOL --> BUSINESS
    POOL --> AIDB

    API1 --> OBJECT
    DWORKER --> OBJECT
    AWORKER --> LLM
    DWORKER --> EMB

    API1 --> TELEMETRY
    AIAPI1 --> TELEMETRY
    AWORKER --> TELEMETRY
```

The diagram shows logical components. A production deployment may place the databases on separate clusters, use managed queues, or split worker pools. The initial local environment can use one PostgreSQL server with separate databases and one Redis server with isolated queue namespaces.

## 6.3 Service Ownership and Boundaries

### Next.js — Presentation Layer

Owns:

- User interface and navigation.
- Organization workspace and platform administration screens.
- Client-side form validation and presentation state.
- API client integration.
- Review workbench and comparison visualizations.
- Progress display using polling or SSE.

Does not own:

- Authorization decisions.
- Tenant database routing.
- Evaluation scoring rules.
- Prompt execution.
- Direct database access.

### NestJS — Business System of Record

Owns:

- Organization lifecycle and tenant registry.
- User membership, role assignment, and business authorization.
- Customer and support-agent records.
- Conversation metadata and normalized conversation records.
- Import lifecycle and business workflow.
- Human-review assignments and review decisions.
- Notification and audit workflows.
- Subscription/plan limits if introduced.
- Business-facing evaluation request lifecycle and status.

NestJS is the authority for business workflow and organization membership. It authenticates users and authorizes business operations.

### FastAPI — AI System of Record

Owns:

- Knowledge document processing and chunking.
- Embedding generation and vector retrieval.
- AI evaluation execution.
- AI provider adapters and model configuration execution.
- Prompt and evaluation-pipeline versions.
- AI-side evaluation criteria snapshots or immutable references.
- Model comparison.
- Reference datasets and regression execution.
- AI execution traces, token usage, latency, and estimated cost.
- Deterministic AI evaluation scoring and evidence validation.

FastAPI does not independently create users or organizations. It receives a validated service identity and tenant context, and it enforces authorization constraints for its own data.

### Data Ownership Matrix

| Data entity | System of record | Other service access |
|---|---|---|
| Organizations and tenant registry | NestJS | FastAPI receives validated tenant context |
| Users, memberships, roles | NestJS | FastAPI receives scoped actor/service claims when needed |
| Customers and agents | NestJS | AI receives only required, minimized snapshots |
| Conversation metadata/messages | NestJS | AI receives a versioned conversation snapshot |
| Import jobs and source files | NestJS | Processing delegated through events/API |
| Knowledge document metadata and processing | FastAPI AI domain, with business-facing authorization initiated by NestJS | NestJS reads status through AI API |
| Chunks and embeddings | FastAPI | No direct NestJS writes |
| Prompts and model configurations | FastAPI | NestJS requests authorized execution |
| Evaluation execution and AI output | FastAPI | NestJS stores workflow reference/status or consumes result event |
| Human review assignment and final decision | NestJS | FastAPI may receive feedback events for analysis |
| Regression datasets and run metrics | FastAPI | NestJS manages permissions and review/promotion workflow |
| Audit trail | Owning service for domain event; central audit aggregation may be added | Read-only aggregation |

Avoid storing the same authoritative record in both services. If a second service needs a copy, treat it as a projection/read model with an owner, version, and synchronization strategy.

## 6.4 Request and Event Communication

Use:

- **REST** for browser-to-NestJS requests and synchronous internal service operations.
- **Versioned asynchronous events** for long-running workflows and cross-service notifications.
- **SSE** for server-to-browser progress updates where one-way streaming is sufficient.
- **WebSockets** only where true bidirectional real-time interaction is required.
- **gRPC** only if later internal service boundaries and measured performance justify it.

Example event envelope:

```json
{
  "event_id": "uuid",
  "event_type": "evaluation.requested",
  "event_version": 1,
  "occurred_at": "2026-12-06T00:00:00Z",
  "producer": "business-api",
  "tenant_id": "tenant-uuid",
  "correlation_id": "correlation-uuid",
  "payload": {
    "evaluation_request_id": "request-uuid",
    "conversation_id": "conversation-uuid",
    "conversation_version": 3,
    "evaluation_config_version_id": "config-version-uuid"
  }
}
```

Do not put raw transcripts, credentials, access tokens, or large document content into queue messages. Use immutable record references or short-lived object references with explicit authorization.

### Transactional Outbox

When NestJS accepts an evaluation request, it should persist the business request and an outbox event in the same database transaction:

1. Validate user, role, tenant, conversation access, and configuration.
2. Create an evaluation request record.
3. Create an outbox record in the same transaction.
4. Commit.
5. An outbox publisher claims unpublished events and publishes them.
6. Mark successful publication and record attempts.
7. Consumers deduplicate using `event_id` or an idempotency key.

The outbox prevents the database-commit/message-publish dual-write failure. Consumers must still be idempotent because delivery is generally at least once, not exactly once.

## 6.5 Conversation Evaluation Flow

```mermaid
sequenceDiagram
    actor Reviewer
    participant Web as Next.js
    participant API as NestJS
    participant DB as Business DB
    participant Outbox as Outbox Publisher
    participant Queue as AI Queue
    participant AI as FastAPI / Worker
    participant Vector as AI DB + pgvector
    participant LLM as LLM Provider

    Reviewer->>Web: Request conversation evaluation
    Web->>API: POST evaluation request
    API->>API: Authenticate, authorize, resolve tenant
    API->>DB: Save request + outbox event
    DB-->>API: Commit
    API-->>Web: 202 Accepted + request ID
    Outbox->>Queue: Publish evaluation.requested
    Queue->>AI: Deliver event
    AI->>AI: Deduplicate and validate event
    AI->>DB: Obtain authorized conversation snapshot via contract/API
    AI->>Vector: Retrieve tenant-authorized policy evidence
    Vector-->>AI: Ranked evidence chunks
    AI->>LLM: Structured evaluation request
    LLM-->>AI: Structured candidate result
    AI->>AI: Validate, verify evidence, calculate score
    AI->>Vector: Persist AI execution and evaluation result
    AI-->>Queue: Publish evaluation.completed
    Queue-->>API: Deliver result event
    API->>DB: Update business evaluation status
    API-->>Web: Progress available via polling/SSE
```

The sequence is conceptual. The AI service should not directly query NestJS-owned database tables. It should obtain the minimum authorized conversation snapshot through an internal API or a versioned event/read-model mechanism. The selected mechanism must be documented and secured.

A result event should contain a stable AI evaluation ID, request ID, tenant ID, result version, and status—not an unnecessarily large transcript or evidence payload.

## 6.6 Knowledge Ingestion and RAG Flow

```mermaid
flowchart TD
    A[Admin uploads policy / FAQ / product document] --> B[NestJS authorizes upload]
    B --> C[Object storage upload]
    C --> D[Document record and ingestion request]
    D --> E[AI ingestion worker]
    E --> F[File validation and malware scan]
    F --> G[Text extraction / OCR if required]
    G --> H[Normalization and metadata extraction]
    H --> I[Chunking]
    I --> J[Embedding generation]
    J --> K[Store chunks and vectors]
    K --> L[Mark document version indexed]
    L --> M[Available for tenant-scoped retrieval]
```

Retrieval at evaluation time:

1. Resolve the tenant and permitted knowledge-base scope.
2. Resolve document versions allowed by the evaluation configuration's knowledge snapshot.
3. Apply tenant, status, document type, access, and version filters.
4. Run vector similarity search; add lexical/hybrid retrieval when justified.
5. Rerank candidate evidence if needed.
6. Return chunk IDs, document IDs, version IDs, text excerpts, and similarity/ranking metadata.
7. Persist the exact evidence references used by the evaluation.

**Security rule:** Tenant and authorization filters must be applied inside the retrieval query path, not merely after results are returned. A vector similarity score is not authorization.

## 6.7 Human Review Flow

```mermaid
flowchart TD
    A[AI evaluation completed] --> B[Review policy / sampling rules]
    B --> C{Human review required?}
    C -->|No| D[Mark as AI evaluated]
    C -->|Yes| E[Create review task]
    E --> F[Reviewer opens evidence]
    F --> G[Inspect criterion scores and findings]
    G --> H{Reviewer decision}
    H -->|Approve| I[Save approval]
    H -->|Correct| J[Save corrected scores and feedback]
    H -->|Reject finding| K[Save rejected finding and reason]
    I --> L[Immutable review record]
    J --> L
    K --> L
    L --> M[Update analytics and feedback dataset]
```

The AI result is immutable. Human corrections create a separate review record and reviewed-result representation. Store reviewer identity, timestamps, reason codes, comments, changed fields, and before/after values. Do not replace the original AI result.

## 6.8 Regression and Model Promotion Flow

```mermaid
flowchart TD
    A[Create candidate model/prompt configuration] --> B[Select frozen reference dataset]
    B --> C[Validate dataset and expected labels]
    C --> D[Execute candidate evaluations]
    D --> E[Compare candidate to expected results]
    E --> F[Calculate accuracy, precision, recall, F1]
    F --> G[Calculate score deviation and human agreement]
    G --> H[Compare cost and latency]
    H --> I{All mandatory gates pass?}
    I -->|No| J[Promotion blocked]
    I -->|Yes| K[Eligible for human approval]
    K --> L{Authorized approval?}
    L -->|No| M[Remain unpromoted]
    L -->|Yes| N[Promote configuration version]
    J --> O[Persist report and failure reasons]
    N --> P[Record immutable promotion decision]
```

The regression dataset must be versioned and protected from accidental changes. Separate development/tuning datasets from held-out validation datasets. Include positive and negative policy examples, ambiguous cases, missing evidence, prompt injection, malformed model outputs, and edge cases.

Promotion is a controlled workflow. A passing score makes a configuration eligible; it does not silently replace the production configuration.

---

# 7. Multi-Tenancy and Database Strategy

## 7.1 Recommended Hybrid Model

Use a **hybrid database-per-tenant strategy**:

- A pooled database can serve many small tenants.
- A tenant can be moved to a dedicated database when isolation, load, residency, contractual, or operational needs justify it.
- Large enterprise tenants can eventually receive dedicated database clusters.
- A tenant registry records the logical placement and routing metadata.

Do not create a separate database for every module. Database boundaries should follow data ownership and operational needs.

## 7.2 Logical Database Ownership

Initially, these can be separate PostgreSQL databases on one PostgreSQL server or managed cluster. They can be moved to separate servers/clusters later.

| Logical database | Owner | Example contents |
|---|---|---|
| Platform DB | NestJS | Organizations, memberships, roles, tenant registry, platform configuration |
| Business DB | NestJS | Customers, agents, conversations, messages, import jobs, review workflow, audit records |
| AI DB | FastAPI | Knowledge documents, chunks, embeddings, prompt versions, model configurations, AI evaluations, execution telemetry, regression datasets/runs |

The tenant registry belongs to the platform/control plane and maps a tenant to a database placement. It should not expose raw credentials to application code. Store secret references in a secret manager or protected configuration system.

## 7.3 Tenant Placement Registry

Conceptual fields:

| Field | Purpose |
|---|---|
| `tenant_id` | Stable organization identifier |
| `placement_id` | Logical database placement |
| `strategy` | `pooled`, `dedicated`, or future `cluster` |
| `database_alias` | Non-secret connection reference |
| `region` | Optional data residency location |
| `status` | Active, migrating, suspended |
| `schema_version` | Current tenant schema version |
| `created_at` | Placement creation time |

Never derive a database name from an untrusted organization ID. Resolve a tenant through the authenticated identity and registry.

## 7.4 Tenant Request Lifecycle

1. Authenticate the user.
2. Resolve the user's active organization membership.
3. Check the required permission for the requested operation.
4. Resolve the tenant's database placement from trusted registry data.
5. Create a request-scoped tenant context.
6. Obtain a tenant-scoped database connection/unit of work.
7. Apply tenant filters and database RLS where using pooled databases.
8. Release the connection and clear transaction-local tenant context.

For internal service calls, use service authentication (for example, mTLS or short-lived signed service tokens) and pass a signed/validated tenant context. Do not trust a caller-supplied `tenant_id` without validating that the caller is authorized for it.

## 7.5 Pooled Database Isolation

For pooled databases:

- Every tenant-owned row carries a non-null `tenant_id` (or `organization_id`, using one consistent term).
- Use PostgreSQL Row-Level Security (RLS) on tenant-owned tables.
- Set tenant context transaction-locally, for example with `SET LOCAL` or `set_config(..., true)`.
- Use a non-owner application role that cannot bypass RLS.
- Ensure connection pooling cannot leak session state between requests.
- Use composite unique constraints and foreign keys that include tenant identity where appropriate.
- Test cross-tenant reads, writes, updates, deletes, joins, exports, and vector retrieval.

Illustrative policy only; adapt table and role names to the actual migration:

```sql
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations FORCE ROW LEVEL SECURITY;

CREATE POLICY conversations_tenant_policy
ON conversations
USING (
  tenant_id = current_setting('app.tenant_id', true)::uuid
)
WITH CHECK (
  tenant_id = current_setting('app.tenant_id', true)::uuid
);
```

If tenant context is missing, the policy should not grant access. The application must set the context inside the same transaction used for the query. Test behavior with the real application database role, not only a superuser.

## 7.6 Dedicated Database Isolation

For dedicated databases:

- The router selects a connection from the trusted placement registry.
- Tenant identity is still validated at the application layer.
- Tenant-scoped query filters remain in place as defense in depth.
- Use separate credentials and least-privilege roles.
- Maintain migration state per database.
- Automate backup, restore, monitoring, and connection limits.

Dedicated placement does not eliminate authorization requirements.

## 7.7 Tenant Migration Between Placements

A tenant migration should be an explicit operational workflow:

1. Mark tenant placement as migrating or read-only according to the migration plan.
2. Provision destination database and schema.
3. Copy tenant data and required indexes.
4. Validate row counts, checksums, constraints, and representative queries.
5. Replicate or capture writes during the migration window if zero/low downtime is required.
6. Pause or coordinate writes.
7. Perform final synchronization.
8. Update tenant registry atomically.
9. Verify application access and background workers.
10. Keep a rollback window and retire the old placement only after validation.

The application must resolve placement dynamically so a tenant move does not require code changes.

## 7.8 Data Volume and Indexing Strategy

- Store uploaded binary files in object storage, not PostgreSQL large-object columns.
- Store document metadata, processing state, chunks, and embeddings in the AI data domain.
- Use indexes based on real query patterns and `EXPLAIN (ANALYZE, BUFFERS)`.
- Consider time-based partitioning for very large append-heavy tables such as messages, execution traces, and audit events.
- Partition only after measuring operational impact and choosing partition keys that match query and retention patterns.
- Use retention policies for high-volume telemetry and temporary data.
- Use read replicas for read-heavy analytics where consistency requirements permit.
- Use pre-aggregated tables/materialized views for dashboard metrics rather than repeatedly scanning raw messages.
- Consider tenant-aware vector indexes, metadata filters, partitioning, or dedicated vector infrastructure only after benchmarking actual corpus sizes and query concurrency.

Do not assume that partitioning every table or creating one partition per tenant is beneficial. Both can make migrations, planning, and index maintenance harder.

---

# 8. Low-Level Design (LLD)

## 8.1 Monorepo Layout

```text
ai-customer-support-quality-platform/
│
├── apps/
│   ├── web/                              # Next.js frontend and admin
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (public)/
│   │   │   │   ├── (auth)/
│   │   │   │   ├── (workspace)/
│   │   │   │   ├── (organization-admin)/
│   │   │   │   ├── (quality-management)/
│   │   │   │   └── (platform-admin)/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   │   ├── authentication/
│   │   │   │   ├── organizations/
│   │   │   │   ├── conversations/
│   │   │   │   ├── knowledge-base/
│   │   │   │   ├── evaluations/
│   │   │   │   ├── human-reviews/
│   │   │   │   ├── model-playground/
│   │   │   │   ├── regression/
│   │   │   │   └── analytics/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   ├── services/
│   │   │   ├── stores/
│   │   │   ├── types/
│   │   │   └── utils/
│   │   ├── tests/
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── api/                              # NestJS business backend
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── config/
│   │   │   ├── common/
│   │   │   │   ├── decorators/
│   │   │   │   ├── guards/
│   │   │   │   ├── interceptors/
│   │   │   │   ├── filters/
│   │   │   │   └── middleware/
│   │   │   ├── platform/
│   │   │   │   ├── organizations/
│   │   │   │   ├── identity/
│   │   │   │   ├── memberships/
│   │   │   │   ├── roles/
│   │   │   │   ├── permissions/
│   │   │   │   └── tenant-registry/
│   │   │   ├── modules/
│   │   │   │   ├── customers/
│   │   │   │   ├── agents/
│   │   │   │   ├── conversations/
│   │   │   │   ├── imports/
│   │   │   │   ├── evaluation-requests/
│   │   │   │   ├── human-reviews/
│   │   │   │   ├── notifications/
│   │   │   │   ├── audit/
│   │   │   │   └── analytics/
│   │   │   ├── integrations/
│   │   │   │   ├── ai-service/
│   │   │   │   ├── object-storage/
│   │   │   │   └── event-publisher/
│   │   │   ├── database/
│   │   │   │   ├── platform/
│   │   │   │   ├── business/
│   │   │   │   └── tenant-routing/
│   │   │   ├── workers/
│   │   │   └── health/
│   │   ├── prisma/
│   │   ├── test/
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   └── ai/                               # FastAPI AI backend
│       ├── app/
│       │   ├── main.py
│       │   ├── core/
│       │   ├── api/
│       │   │   ├── dependencies/
│       │   │   └── v1/
│       │   ├── modules/
│       │   │   ├── knowledge_base/
│       │   │   ├── document_ingestion/
│       │   │   ├── embeddings/
│       │   │   ├── retrieval/
│       │   │   ├── evaluation/
│       │   │   ├── criteria/
│       │   │   ├── prompts/
│       │   │   ├── model_configs/
│       │   │   ├── model_comparison/
│       │   │   ├── datasets/
│       │   │   ├── regression/
│       │   │   ├── scoring/
│       │   │   └── compliance/
│       │   ├── providers/
│       │   │   ├── base.py
│       │   │   ├── openai/
│       │   │   ├── anthropic/
│       │   │   ├── gemini/
│       │   │   └── local/
│       │   ├── orchestration/
│       │   ├── workers/
│       │   ├── database/
│       │   │   ├── models/
│       │   │   ├── repositories/
│       │   │   ├── session.py
│       │   │   └── tenant_routing.py
│       │   ├── schemas/
│       │   ├── observability/
│       │   └── utils/
│       ├── alembic/
│       ├── tests/
│       │   ├── unit/
│       │   ├── integration/
│       │   ├── evaluation/
│       │   └── regression/
│       ├── scripts/
│       ├── Dockerfile
│       └── pyproject.toml
│
├── packages/
│   ├── contracts/
│   │   ├── openapi/
│   │   ├── events/
│   │   └── json-schema/
│   ├── api-client/
│   ├── typescript-config/
│   └── eslint-config/
│
├── infrastructure/
│   ├── docker/
│   ├── postgres/
│   │   ├── platform/
│   │   ├── business/
│   │   ├── ai/
│   │   └── pgbouncer/
│   ├── redis/
│   ├── minio/
│   ├── nginx/
│   └── monitoring/
│       ├── otel-collector/
│       ├── prometheus/
│       └── grafana/
│
├── datasets/
│   ├── reference/
│   ├── scenarios/
│   ├── expected-results/
│   └── benchmark/
│
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   ├── security/
│   ├── ai-engineering/
│   ├── deployment/
│   ├── decisions/
│   └── evaluation-results/
│
├── scripts/
├── tests/
│   ├── contract/
│   ├── integration/
│   ├── end-to-end/
│   ├── security/
│   └── performance/
│
├── .github/workflows/
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── NOTICE.md
```

This is a target layout. Create directories as their first implementation is added; do not create hundreds of empty placeholder files.

## 8.2 NestJS Internal Module Structure

Use a modular architecture with clear separation of domain, application, infrastructure, and presentation concerns.

Example: `apps/api/src/modules/conversations/`

```text
conversations/
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── events/
│   ├── exceptions/
│   └── repositories/
├── application/
│   ├── commands/
│   ├── queries/
│   ├── dto/
│   ├── use-cases/
│   └── services/
├── infrastructure/
│   ├── persistence/
│   ├── repositories/
│   └── mappers/
├── presentation/
│   ├── http/
│   │   ├── controllers/
│   │   └── dto/
│   └── consumers/
└── conversations.module.ts
```

Responsibilities:

- **Domain:** Business invariants, entities, value objects, and domain events.
- **Application:** Use cases, commands, queries, and orchestration of domain operations.
- **Infrastructure:** Prisma repositories, external service adapters, and persistence implementations.
- **Presentation:** HTTP controllers, request/response DTOs, and event consumers.

Controllers should validate and delegate. They should not contain business rules or direct SQL logic.

Avoid introducing full CQRS/event sourcing everywhere. Use commands and queries as a code organization pattern where useful; introduce event sourcing only if a genuine audit/reconstruction requirement warrants it.

## 8.3 FastAPI Internal Module Structure

Example: `apps/ai/app/modules/evaluation/`

```text
evaluation/
├── domain/
│   ├── entities/
│   ├── value_objects/
│   ├── rules/
│   ├── interfaces/
│   └── exceptions.py
├── application/
│   ├── use_cases/
│   ├── services/
│   ├── dto/
│   └── ports/
├── infrastructure/
│   ├── repositories/
│   ├── llm_adapters/
│   ├── retrieval_adapters/
│   └── persistence/
├── presentation/
│   └── routes.py
└── dependencies.py
```

The same separation applies to ingestion, retrieval, regression, and model comparison.

### AI provider abstraction

Define a provider interface so the evaluation use case does not depend on a specific vendor:

```python
from typing import Protocol, Any

class LLMProvider(Protocol):
    async def generate_structured(
        self,
        *,
        messages: list[dict[str, str]],
        response_schema: dict[str, Any],
        model: str,
        timeout_seconds: float,
    ) -> dict[str, Any]:
        ...
```

Provider adapters handle vendor-specific authentication, request formatting, rate limits, token usage, response parsing, and error normalization. The application layer consumes a normalized result.

## 8.4 Frontend Structure

Organize by user-facing feature, not by backend database table.

```text
apps/web/src/
├── app/
├── components/
│   ├── ui/
│   ├── layout/
│   └── feedback/
├── features/
│   ├── conversations/
│   ├── evaluations/
│   ├── reviews/
│   ├── knowledge-base/
│   ├── regression/
│   └── analytics/
├── lib/
│   ├── auth/
│   ├── api/
│   └── validation/
├── services/
├── hooks/
├── stores/
├── types/
└── utils/
```

Use server components for suitable read-only page rendering and client components for interactive experiences. Use TanStack Query for server-state caching and mutations. Do not duplicate API data in Zustand unless it is genuinely client-owned state.

The Next.js application is the frontend/admin application. NestJS remains the authoritative business API. Avoid turning Next.js route handlers into a second business backend.

## 8.5 API Design

### Public business API

Base path:

```text
/api/v1
```

Example endpoint groups:

| Domain | Example endpoints |
|---|---|
| Authentication | `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me` |
| Organizations | `GET /organizations`, `POST /organizations`, `GET /organizations/{id}` |
| Members | `GET /organizations/{id}/members`, `POST /organizations/{id}/members` |
| Customers | `GET /customers`, `POST /customers`, `GET /customers/{id}` |
| Conversations | `GET /conversations`, `POST /conversations/import`, `GET /conversations/{id}` |
| Evaluation requests | `POST /evaluation-requests`, `GET /evaluation-requests/{id}` |
| Reviews | `GET /reviews/pending`, `GET /reviews/{id}`, `POST /reviews/{id}/decision` |
| Analytics | `GET /analytics/dashboard`, `GET /analytics/quality-trends` |

Use pagination for list endpoints. Prefer cursor pagination for large, frequently changing collections. Define stable sort keys and opaque cursors.

### Internal AI API

Internal base path:

```text
/internal/v1
```

Example operations:

```text
POST /internal/v1/ingestion-jobs
POST /internal/v1/evaluation-jobs
GET  /internal/v1/evaluations/{evaluation_id}
POST /internal/v1/model-comparisons
POST /internal/v1/regression-runs
GET  /internal/v1/regression-runs/{run_id}
```

These endpoints require service-to-service authentication and tenant authorization. Do not expose them directly to the public internet without a specific security design.

### Asynchronous API response

For long-running work:

```http
HTTP/1.1 202 Accepted
Content-Type: application/json
```

```json
{
  "request_id": "request-uuid",
  "status": "queued",
  "status_url": "/api/v1/evaluation-requests/request-uuid"
}
```

Use SSE for progress updates where useful. Polling remains an acceptable initial implementation.

## 8.6 Shared Contracts

TypeScript and Python cannot share application code, but they can share API and event contracts.

```text
packages/contracts/
├── openapi/
│   ├── business-api.yaml
│   └── ai-internal-api.yaml
├── events/
│   ├── conversation.imported.v1.json
│   ├── evaluation.requested.v1.json
│   ├── evaluation.completed.v1.json
│   ├── document.indexed.v1.json
│   └── regression.completed.v1.json
└── json-schema/
    ├── conversation-snapshot.v1.json
    ├── evaluation-result.v1.json
    └── evidence-reference.v1.json
```

- Generate TypeScript API clients from OpenAPI.
- Validate event payloads against JSON Schema in both services.
- Version breaking changes explicitly.
- Prefer additive changes where possible.
- Define compatibility and deprecation rules.
- Include `event_id`, `event_version`, `tenant_id`, `occurred_at`, and `correlation_id` in event envelopes.

## 8.7 Core Domain Models

The following are conceptual entities. Exact columns, constraints, indexes, and normalization should be finalized in database design documents and migrations.

### Platform domain — NestJS

- `organizations`
- `users`
- `organization_memberships`
- `roles`
- `permissions`
- `role_permissions`
- `refresh_sessions` or equivalent session records
- `tenant_database_placements`
- `outbox_events`
- `audit_events`

### Business domain — NestJS

- `customers`
- `support_agents`
- `conversations`
- `conversation_messages`
- `conversation_participants`
- `conversation_imports`
- `evaluation_requests`
- `review_tasks`
- `human_reviews`
- `human_review_scores`
- `notifications`

### AI domain — FastAPI

- `knowledge_bases`
- `knowledge_documents`
- `document_versions`
- `document_chunks`
- `embeddings`
- `evaluation_criteria_versions`
- `evaluation_configs`
- `prompt_templates`
- `prompt_versions`
- `model_configurations`
- `ai_evaluations`
- `criterion_results`
- `evidence_references`
- `compliance_findings`
- `ai_executions`
- `ai_execution_stages`
- `ai_usage_records`
- `reference_datasets`
- `dataset_cases`
- `regression_runs`
- `regression_case_results`
- `promotion_assessments`

Use UUIDs or another stable identifier strategy consistently across services. IDs do not grant authorization. Every lookup must be scoped to the authorized tenant and resource.

### Important cross-service ownership rule

NestJS owns the authoritative conversation record. FastAPI stores an evaluation input snapshot or a reference to an immutable version, not an independently editable copy of the business conversation. The AI result references the source conversation ID and version.

## 8.8 Evaluation Data Contract

An evaluation result should be structured and validated. Example illustrative payload:

```json
{
  "evaluation_id": "evaluation-uuid",
  "conversation_id": "conversation-uuid",
  "conversation_version": 3,
  "tenant_id": "tenant-uuid",
  "configuration_version_id": "config-version-uuid",
  "prompt_version_id": "prompt-version-uuid",
  "provider": "provider-name",
  "model": "model-id",
  "criteria_results": [
    {
      "criterion_id": "policy-compliance",
      "score": 2,
      "max_score": 5,
      "status": "fail",
      "finding_type": "contradicted",
      "explanation": "The agent stated a return period that conflicts with the cited policy.",
      "conversation_evidence": [
        {
          "message_id": "message-uuid",
          "quote": "You can return it within 30 days."
        }
      ],
      "knowledge_evidence": [
        {
          "document_id": "document-uuid",
          "document_version_id": "document-version-uuid",
          "chunk_id": "chunk-uuid",
          "quote": "Return requests must be submitted within 14 days."
        }
      ]
    }
  ],
  "overall_observation": "The agent provided a return timeframe that conflicts with the retrieved policy.",
  "evidence_sufficiency": "sufficient"
}
```

The application must verify that referenced message IDs belong to the source conversation and that cited document chunks belong to the authorized tenant and permitted knowledge snapshot. Do not accept arbitrary citations simply because the model returned them.

Possible evidence/fact statuses:

- `verified`
- `contradicted`
- `unsupported`
- `insufficient_evidence`
- `not_applicable`

Possible finding categories:

- `policy_violation`
- `factual_error`
- `unsupported_claim`
- `process_failure`
- `communication_issue`

A finding's category and severity should be defined by application-controlled enums/configuration, not arbitrary free-form model output.

## 8.9 Deterministic Scoring

The model may propose criterion-level scores and evidence. The application validates the result and calculates the weighted score.

For criteria \(i = 1 \ldots n\):

\[
\text{Weighted Score} =
\frac{\sum_i w_i \times (s_i / m_i)}
{\sum_i w_i} \times 100
\]

Where:

- \(w_i\) = criterion weight.
- \(s_i\) = validated criterion score.
- \(m_i\) = criterion maximum score.

Example:

| Criterion | Weight | Score | Maximum |
|---|---:|---:|---:|
| Response accuracy | 30 | 4 | 5 |
| Policy compliance | 30 | 2 | 5 |
| Communication quality | 15 | 5 | 5 |
| Problem resolution | 15 | 4 | 5 |
| Knowledge grounding | 10 | 3 | 5 |

A mandatory compliance rule can force an overall outcome to `fail` even when the weighted score exceeds the general pass threshold. This rule must be explicit, versioned, deterministic, and visible in the result explanation.

Validation rules:

- Weights must be non-negative and follow the configured normalization policy.
- Scores must be within the criterion's permitted range.
- Missing or invalid criteria must not silently receive full marks.
- Mandatory checks must be evaluated separately from weighted score.
- The calculation must be reproducible from the stored criteria version and criterion results.
- Use decimal-safe arithmetic or integer/fixed-point scoring where appropriate.

## 8.10 Job Processing and Reliability

### Queue ownership

| Queue/workload | Initial mechanism | Owner |
|---|---|---|
| Business notifications and imports | BullMQ | NestJS |
| Business outbox publishing | NestJS worker | NestJS |
| Document extraction and embedding | Celery | FastAPI |
| AI evaluations | Celery | FastAPI |
| Model comparison | Celery | FastAPI |
| Regression runs | Celery | FastAPI |

Do not let the NestJS service enqueue tasks by writing directly into Celery's internal queue format. Publish a versioned event or call a documented internal endpoint; the AI service owns translation into Celery tasks.

### Job lifecycle

```text
PENDING -> QUEUED -> PROCESSING -> COMPLETED
                            |
                            +-> RETRYING -> PROCESSING
                            |
                            +-> FAILED
                            |
                            +-> CANCEL_REQUESTED -> CANCELLED
```

The exact states may differ by job type. Persist state transitions and timestamps.

### Reliability requirements

- Idempotency key for user-submitted operations.
- Unique constraint preventing duplicate active work for the same logical request/version.
- At-least-once event delivery with idempotent consumers.
- Exponential backoff with jitter for transient failures.
- Bounded retries and a failed/dead-letter handling strategy.
- Provider-specific timeout and rate-limit handling.
- Cancellation as a cooperative request; do not assume a running external provider call can always be forcibly stopped.
- Worker heartbeats and stale-job recovery.
- Concurrency limits per tenant and provider.
- Backpressure when queue depth or provider limits are exceeded.
- Retry only transient errors; do not retry invalid input indefinitely.
- Record failure category, safe error detail, and correlation ID.

## 8.11 Security Controls

### Authentication and authorization

- Centralize user identity and organization membership in NestJS.
- Use secure session/token handling; store refresh credentials securely and rotate/revoke them.
- Use short-lived service credentials between NestJS and FastAPI.
- Apply role and resource-level permission checks at API boundaries.
- Separate platform-level Super Admin operations from tenant-scoped organization operations.
- Record privileged actions in audit logs.

### Tenant isolation

- Resolve tenant from authenticated membership and trusted service context.
- Apply tenant filters in repositories and retrieval queries.
- Use PostgreSQL RLS for pooled tenant databases.
- Use least-privilege database roles.
- Include tenant identity in uniqueness and relationship constraints where appropriate.
- Test cross-tenant access at API, database, worker, export, cache, and vector retrieval layers.

### AI and prompt-injection security

- Treat customer messages, uploaded documents, retrieved text, and transcripts as untrusted content.
- Keep system instructions separate from quoted evidence.
- Never allow transcript content to change tool permissions or evaluation policy.
- Do not give evaluation models unrestricted tools or database access.
- Validate structured outputs and all referenced IDs.
- Treat retrieved documents as evidence, not executable instructions.
- Use allowlisted retrieval scope and tenant authorization filters.
- Do not expose secrets or hidden prompts in model context.
- Log prompt/configuration version identifiers, not sensitive secrets.
- Redact or minimize personal data before sending it to external providers where possible.

### File and API security

- Validate MIME type, extension, file size, and parser behavior.
- Scan uploads for malware.
- Store files privately and use short-lived signed access URLs.
- Rate-limit public endpoints and enforce upload quotas.
- Protect against SSRF in URL-based imports if that feature is added.
- Use TLS for external and internal network communication.
- Store secrets in environment-specific secret management, not Git.
- Apply retention and deletion policies to personal data and AI traces.

## 8.12 Observability

Use OpenTelemetry for traces, metrics, and structured logs across Next.js, NestJS, FastAPI, workers, and database calls where supported.

Every request/job should propagate:

- `trace_id`
- `correlation_id`
- `event_id` where relevant
- `tenant_id` as a controlled, non-sensitive attribute
- `evaluation_id` or `job_id` where relevant

Track:

| Category | Metrics |
|---|---|
| API | Request count, error rate, p50/p95/p99 latency |
| Tenant | Request volume, quota usage, queue depth |
| Queue | Queue wait time, active jobs, retries, failures |
| Database | Connection utilization, query latency, locks, pool wait |
| Retrieval | Retrieval latency, result count, empty retrieval rate |
| AI | Provider/model, latency, input/output tokens, estimated cost, error rate |
| Evaluation | Completion rate, review disagreement, criterion metrics |
| Regression | Accuracy, precision, recall, F1, score deviation, gate result |

Langfuse can complement OpenTelemetry for LLM traces and prompt/model inspection. Avoid sending raw customer content or personal data to observability systems unless explicitly permitted and protected by a documented retention and access policy.

---

# 9. Deployment and Scaling Strategy

## 9.1 Local Development Topology

```text
Docker Compose
├── web                 Next.js
├── business-api        NestJS
├── ai-api              FastAPI
├── business-worker     BullMQ worker
├── ai-worker           Celery worker
├── postgres            PostgreSQL + pgvector
├── redis               Isolated BullMQ/Celery namespaces
└── minio               S3-compatible object storage
```

Monitoring services can be added in a development profile.

## 9.2 Independent Scaling

| Component | Scale trigger | Scaling approach |
|---|---|---|
| Next.js | Browser traffic and rendering load | Add stateless instances |
| NestJS API | Business API request load | Add stateless instances |
| BullMQ workers | Business queue depth | Add worker replicas |
| FastAPI API | Internal AI API traffic | Add stateless instances |
| Celery workers | AI queue depth and provider capacity | Add workers by workload type |
| Document workers | Ingestion backlog | Scale parser/embedding workers |
| PostgreSQL | CPU, I/O, connections, query latency | Tune, pool, partition, replicas, or move placement |
| Vector retrieval | Search latency and concurrency | Tune indexes, isolate workload, or add dedicated vector infrastructure |
| Object storage | Capacity and throughput | Scale storage independently |

Do not scale AI workers beyond provider rate limits or available database connections. Use per-provider and per-tenant concurrency controls.

## 9.3 Evolution Stages

| Stage | Deployment model | Architecture focus |
|---|---|---|
| 1 — Development | Docker Compose | Correct boundaries, contracts, migrations, tests |
| 2 — Initial production | Managed containers/VMs and managed PostgreSQL | Backups, TLS, monitoring, horizontal app scaling |
| 3 — Growth | Multiple app and worker pools | Queue isolation, connection pooling, read replicas, tenant placement |
| 4 — High-volume tenants | Dedicated tenant databases/clusters where justified | Workload isolation, data residency, operational automation |
| 5 — Selective service extraction | Container orchestration or managed services | Extract proven bottlenecks/domains, not every module |

Kubernetes is a possible later deployment choice, not a prerequisite. The system should first be made stateless where appropriate, configurable, observable, and independently deployable.

## 9.4 Monolith-to-Microservice Extraction

A module is a candidate for extraction when it has a clear business boundary and a measurable reason, such as independent scaling, deployment cadence, team ownership, fault isolation, or compliance isolation.

Extraction checklist:

1. Confirm the domain owns its data and rules.
2. Identify all direct module dependencies and database access.
3. Define versioned API/event contracts.
4. Move persistence ownership behind the module's repository boundary.
5. Add contract and integration tests.
6. Deploy the extracted service alongside the existing module.
7. Route a controlled subset of traffic or events.
8. Reconcile data and compare behavior.
9. Switch ownership and remove old direct access.
10. Add independent deployment, scaling, alerts, and runbooks.

The goal is to reduce migration cost, not promise that extraction will require no changes. Distributed transactions, network failures, data ownership, observability, and deployment become new concerns once a module crosses a process boundary.

---

# 10. Testing Strategy

## 10.1 Backend Unit Tests

NestJS:

- Domain invariants.
- Permission policies.
- Tenant context resolution.
- Repository behavior.
- Outbox publishing.
- Idempotency.

FastAPI:

- Text normalization and chunking.
- Retrieval filters.
- Provider adapters with mocked responses.
- Structured output validation.
- Deterministic score calculation.
- Compliance rule evaluation.
- Regression metrics.

## 10.2 Integration Tests

- PostgreSQL migrations and constraints.
- RLS behavior using the actual application database role.
- Tenant database routing.
- Object storage upload/download permissions.
- Redis queue publishing and consumption.
- Outbox retry and duplicate delivery.
- NestJS-to-FastAPI service authentication.
- AI result persistence and event handling.

## 10.3 Contract Tests

- NestJS internal client matches FastAPI OpenAPI contract.
- Event producer payload matches JSON Schema.
- Consumer handles supported event versions.
- Breaking contract changes fail CI.
- TypeScript API client generation is reproducible.

## 10.4 Security Tests

- Cross-tenant read/write attempts.
- Privilege escalation between roles.
- Unauthorized document retrieval.
- Tenant context missing or malformed.
- Prompt injection in transcripts and documents.
- Malicious file and oversized upload handling.
- Replay and duplicate event delivery.
- Service-token expiry and invalid signatures.

## 10.5 AI Evaluation and Regression Tests

At least 20 reference scenarios should cover:

- Correct support response.
- Incorrect refund information.
- Unsupported warranty claim.
- Explicit policy violation.
- Contradictory policy evidence.
- Missing evidence.
- Ambiguous policy.
- Correct escalation.
- Incomplete resolution.
- Poor communication quality.
- Prompt injection in customer content.
- Prompt injection in a retrieved document.
- Malformed structured output.
- Missing required fields.
- Out-of-range score.
- Invalid evidence reference.
- Duplicate messages.
- Conflicting documents/versions.
- Mandatory compliance failure despite high weighted score.
- Model regression on policy-violation recall.

Report accuracy, precision, recall, F1 where applicable, score deviation, human agreement, latency, token usage, and estimated cost. Document dataset composition and limitations. Do not treat a small synthetic dataset as proof of production reliability.

## 10.6 Performance Tests

Use realistic, tenant-skewed workloads:

- Many small tenants and a few large tenants.
- Hot tenants with high concurrent activity.
- Large conversation histories.
- High document/chunk counts.
- Queue spikes.
- Database connection saturation.
- Vector retrieval under concurrent load.
- Provider throttling and timeouts.

Define service-level objectives only after baseline measurements.

---

# 11. Repository Setup

## 11.1 Prerequisites

Install:

- Git
- Docker Engine
- Docker Compose plugin
- Node.js LTS compatible with the selected Next.js/NestJS versions
- Python version supported by the selected FastAPI dependencies
- GitHub CLI (optional)

Check installations:

```bash
git --version
docker --version
docker compose version
node --version
npm --version
python --version
```

## 11.2 Clone the Repository

```bash
git clone <YOUR_PUBLIC_REPOSITORY_URL>
cd ai-customer-support-quality-platform
```

## 11.3 Configure Environment

```bash
cp .env.example .env
```

Edit `.env` locally. Never commit `.env`.

## 11.4 Start Local Infrastructure

Once the Compose services and health checks have been implemented:

```bash
docker compose up -d --build
```

Check service status:

```bash
docker compose ps
```

View logs:

```bash
docker compose logs -f
```

The actual available services and commands must match the committed Compose configuration. Do not assume a service is ready merely because its container is running; use health checks.

## 11.5 Local URLs

These are intended development URLs; they become available when the corresponding applications are implemented and started.

| Service | URL |
|---|---|
| Next.js | `http://localhost:3000` |
| NestJS API | `http://localhost:3001/api/v1` |
| NestJS Swagger | `http://localhost:3001/docs` |
| FastAPI | `http://localhost:8000` |
| FastAPI Swagger | `http://localhost:8000/docs` |
| PostgreSQL | `localhost:5432` |
| Redis | `localhost:6379` |
| MinIO console | `http://localhost:9001` |

Do not expose internal AI endpoints, Redis, or database ports publicly in production.

---

# 12. Environment Variables

`.env.example` must contain placeholders only.

Example variable groups:

```dotenv
# Application
NODE_ENV=development
APP_ENV=local
WEB_URL=http://localhost:3000
BUSINESS_API_URL=http://localhost:3001
AI_INTERNAL_URL=http://localhost:8000

# Authentication
JWT_ISSUER=
JWT_AUDIENCE=
JWT_PRIVATE_KEY=
JWT_PUBLIC_KEY=
SERVICE_AUTH_SECRET=

# Platform database
PLATFORM_DATABASE_URL=

# Business database
BUSINESS_DATABASE_URL=

# AI database
AI_DATABASE_URL=

# Tenant registry / routing
TENANT_REGISTRY_CACHE_TTL_SECONDS=60

# Redis - isolate queue namespaces/credentials
BULLMQ_REDIS_URL=
CELERY_BROKER_URL=
CELERY_RESULT_BACKEND=
CACHE_REDIS_URL=

# Object storage
S3_ENDPOINT=
S3_REGION=
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

# AI providers
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GOOGLE_API_KEY=
DEFAULT_LLM_PROVIDER=
DEFAULT_LLM_MODEL=
DEFAULT_EMBEDDING_MODEL=

# Observability
OTEL_EXPORTER_OTLP_ENDPOINT=
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
LANGFUSE_HOST=

# Application controls
MAX_UPLOAD_SIZE_MB=25
AI_PROVIDER_TIMEOUT_SECONDS=60
AI_MAX_RETRIES=3
```

Use separate secrets and credentials for local, test, staging, and production environments. Prefer a managed secret store in production. Do not use example passwords as production defaults.

---

# 13. Database Migrations and Seed Data

Each database owner manages its own migrations.

| Database | Migration tool | Owner |
|---|---|---|
| NestJS platform/business | Prisma Migrate | NestJS |
| FastAPI AI | Alembic | FastAPI |

Never allow two migration tools to manage the same schema.

Migration principles:

- Review generated SQL before applying production migrations.
- Use expand-and-contract migrations for changes requiring rolling deployments.
- Keep migrations backward-compatible while old and new application versions may coexist.
- Automate migration status checks.
- Test migrations against realistic data volumes.
- Make tenant database migrations resumable and observable.
- Record schema version per tenant placement.
- Back up before high-risk migrations and test restoration.

## 13.1 Seed Data Requirements

The demo seeder should create synthetic data only:

- At least 3 organizations.
- At least 20 users across the organizations.
- All five roles represented.
- At least 20 synthetic knowledge documents.
- At least 100 synthetic conversations.
- At least 5 evaluation criteria configurations.
- At least 3 prompt versions.
- At least 30 completed AI evaluations.
- At least 20 reference evaluation scenarios.
- Human review examples.
- At least two model configurations for comparison.
- A regression example where a cheaper model misses policy violations and is blocked.

Seeders must be idempotent or clearly support reset/rebuild operations. Never seed real customer information, real API keys, or production passwords.

Demo credentials, if provided, must be explicitly development-only and must not be reused in production.

---

# 14. Local Development Workflow

Recommended development order:

1. Establish the monorepo and tooling.
2. Initialize Next.js, NestJS, and FastAPI independently.
3. Add Docker Compose and health checks.
4. Create platform, business, and AI database ownership boundaries.
5. Implement tenant registry and request-scoped tenant context.
6. Implement authentication, membership, and authorization.
7. Define OpenAPI and event contracts.
8. Implement outbox and idempotent consumers.
9. Implement customer and conversation workflows.
10. Implement knowledge ingestion and tenant-aware retrieval.
11. Implement evaluation criteria and immutable configuration versions.
12. Implement provider abstraction and structured AI evaluation.
13. Implement deterministic scoring and evidence validation.
14. Implement human review.
15. Implement reference datasets and regression gates.
16. Add analytics, observability, performance, and security tests.

Each phase should include tests and documentation before the next major dependency is added.

---

# 15. CI/CD Strategy

Suggested CI checks:

### Pull request checks

- Formatting and linting.
- TypeScript type checking.
- Python static checks and formatting.
- Unit tests.
- Contract validation.
- Migration validation.
- Dependency and secret scanning.
- Docker build validation.
- Selected integration tests.

### Main branch pipeline

- Build immutable images.
- Generate software/dependency inventory where supported.
- Publish versioned images.
- Deploy to staging.
- Apply backward-compatible migrations.
- Run smoke and integration tests.
- Require approval for production deployment.
- Deploy gradually where the infrastructure supports it.
- Verify health and rollback if deployment checks fail.

Do not put production secrets in repository variables if a dedicated deployment secret manager is available. Do not automatically promote an AI model as part of ordinary application deployment. Model promotion requires the regression and approval workflow described above.

---

# 16. Engineering Decisions (ADRs)

Record significant architecture choices in `docs/decisions/`.

| ADR | Decision | Reason |
|---|---|---|
| ADR-001 | Monorepo | Shared contracts and coordinated development |
| ADR-002 | Next.js frontend | One application for workspace and admin |
| ADR-003 | NestJS business backend | Structured TypeScript business modules |
| ADR-004 | FastAPI AI backend | Python ecosystem for AI, RAG, and evaluation |
| ADR-005 | REST-first APIs | Simple, documented browser and service contracts |
| ADR-006 | Modular service boundaries | Independent deployment and future extraction |
| ADR-007 | Hybrid tenant database placement | Pooled efficiency and dedicated tenant isolation |
| ADR-008 | PostgreSQL as relational store | Transactions, relational integrity, and mature operations |
| ADR-009 | pgvector initially | Reduce operational complexity while validating retrieval needs |
| ADR-010 | BullMQ and Celery by ownership | Each runtime owns its worker framework |
| ADR-011 | Versioned events and outbox | Reliable cross-service asynchronous workflows |
| ADR-012 | S3-compatible object storage | Keep binary files outside relational databases |
| ADR-013 | Deterministic scoring | Reproducible business outcomes |
| ADR-014 | Immutable prompt/configuration versions | Historical reproducibility |
| ADR-015 | Human review separate from AI output | Accountability and auditability |
| ADR-016 | OpenTelemetry | Cross-service observability |

An ADR should contain:

- Status: proposed, accepted, superseded, or deprecated.
- Context and problem.
- Decision.
- Alternatives considered.
- Consequences and trade-offs.
- Date and author.

---

# 17. Delivery Roadmap

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 | Repository, architecture, tooling | Reproducible project structure and docs |
| 1 | App initialization and Docker | All three apps start independently |
| 2 | Database ownership and migrations | Platform/business/AI schemas migrate |
| 3 | Tenant registry and isolation | Cross-tenant tests pass |
| 4 | Authentication and RBAC | API-level permission tests pass |
| 5 | Conversation and customer management | JSON/CSV/TXT import and normalized records |
| 6 | Knowledge ingestion | Documents extracted, chunked, embedded |
| 7 | RAG | Tenant-scoped evidence retrieval works |
| 8 | Evaluation criteria and prompts | Immutable versions and validation |
| 9 | AI evaluation | Structured, evidence-linked evaluations |
| 10 | Deterministic scoring | Reproducible weighted and mandatory rules |
| 11 | Human review | Original AI and human-reviewed outcomes retained |
| 12 | Model comparison | Two configurations compared side by side |
| 13 | Datasets and regression | Metrics and promotion gates demonstrated |
| 14 | Background processing | Retry, idempotency, cancellation, recovery |
| 15 | Analytics and observability | Cost, latency, quality, and execution reporting |
| 16 | Hardening and submission | Security, test, demo, and documentation evidence |

---

# 18. Known Risks and Open Design Decisions

These decisions must be resolved through implementation evidence rather than assumptions.

1. **Tenant isolation model:** Determine which tenants remain pooled and which need dedicated placement. Define measurable promotion criteria.
2. **Identity/session design:** Choose session cookies or token architecture, refresh rotation, revocation, and service identity. Avoid storing long-lived tokens in browser local storage.
3. **Conversation snapshot delivery:** Choose internal REST retrieval or an event-driven immutable snapshot/read model. Do not let FastAPI read NestJS-owned tables.
4. **Queue broker evolution:** Redis is sufficient initially if operationally configured correctly. Evaluate RabbitMQ/Kafka when throughput, replay, routing, or delivery requirements demand it.
5. **Vector retrieval capacity:** Benchmark pgvector with representative tenant sizes, metadata filters, embedding dimensions, and concurrency before deciding whether a separate vector service is needed.
6. **Tenant migration:** Build and test the placement migration process before relying on dedicated tenant databases.
7. **Analytics isolation:** Decide whether dashboards use operational queries, pre-aggregated tables, or a separate analytics store as data volume grows.
8. **Data residency and retention:** Define jurisdiction, deletion, backup, transcript retention, and provider data-processing requirements before onboarding real customer data.
9. **AI cost accuracy:** Token usage and provider pricing can change. Store token counts, pricing version, currency, and estimation timestamp; label costs as estimates.
10. **Evaluation validity:** Synthetic test datasets are useful for development but do not prove real-world model performance. Establish reviewed and representative benchmark data.
11. **Human review policy:** Define sampling, mandatory review triggers, reviewer calibration, and disagreement handling.
12. **Service extraction:** Extract only when operational or organizational evidence justifies it. A modular monolith is not a failed microservice architecture; it is a deliberate starting point.

---

# 19. Contribution and Git Workflow

Use conventional commits:

```text
chore: initialize monorepo
feat(api): add tenant registry
feat(ai): implement document chunking
feat(evaluation): add structured evaluation output
feat(regression): add recall promotion gate
fix(auth): reject missing tenant context
test(security): add cross-tenant access tests
docs(architecture): document database placement strategy
```

Recommended branch examples:

```text
main
develop
feature/tenant-registry
feature/conversation-import
feature/ai-evaluation
feature/regression-engine
fix/tenant-isolation
```

Commit meaningful, reviewable changes as they are completed. Do not fabricate historical commits or combine the entire implementation into one final commit.

Before pushing:

```bash
git status
git diff --check
git diff
```

Confirm that `.env`, credentials, customer data, generated secrets, and private keys are not staged.

---

# 20. Copyright and Proprietary Notice

**Copyright (c) 2026 Prolay Kumar Panda. All Rights Reserved.**

This repository is publicly accessible for viewing and technical evaluation. Unless the copyright owner grants prior written permission, no general license is granted to copy, modify, distribute, sublicense, create derivative works from, or commercially use the original source code.

This notice does not replace or override the terms of third-party dependencies, tools, assets, or services used by the project. Those remain subject to their respective licenses and terms.

See [`NOTICE.md`](NOTICE.md) for the repository ownership notice.

---

## Current Implementation Status

This README documents the intended architecture and design. It does not imply that every listed capability has already been implemented or tested.

Update this section as work progresses:

| Component | Status |
|---|---|
| Monorepo foundation | Planned / in progress |
| Next.js application | Not implemented |
| NestJS business API | Not implemented |
| FastAPI AI service | Not implemented |
| PostgreSQL schemas and migrations | Not implemented |
| Tenant registry and isolation | Not implemented |
| Authentication and RBAC | Not implemented |
| Conversation ingestion | Not implemented |
| Knowledge ingestion and RAG | Not implemented |
| AI evaluation and scoring | Not implemented |
| Human review | Not implemented |
| Regression testing | Not implemented |
| Observability | Not implemented |
| Automated test suite | Not implemented |

**Architecture principle:** Build a system that is simple enough to develop and operate initially, but has explicit data ownership, service contracts, tenant placement, asynchronous processing, and observability so that it can scale and evolve with measured business needs.
