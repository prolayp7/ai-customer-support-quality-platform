# High-Level Design (HLD)
## AI Customer Support Quality Platform

- **Document:** `docs/architecture/HLD.md`
- **Status:** Architecture baseline — some technology choices remain proposed
- **Last updated:** 2026-12-07
- **Related:** `LLD.md`, `SYSTEM-ARCHITECTURE.md`, `docs/architecture/adr/`, `docs/security/`

---

## 1. Executive summary

The AI Customer Support Quality Platform is a multi-tenant SaaS application for managing customer-support quality operations and applying AI to interactions and documents. It provides a web application and administration experience, core business APIs, AI processing services, tenant-isolated relational data, asynchronous processing, and platform-level tenant lifecycle management.

The selected baseline is:

- **Frontend:** Next.js for the customer-facing application and administration UI.
- **Core backend:** NestJS for non-AI business capabilities, APIs, authorization enforcement, tenant lifecycle, and platform operations.
- **AI backend:** Python + FastAPI for AI-specific processing and AI-facing APIs.
- **Database:** PostgreSQL.
- **Multi-tenancy:** Dedicated PostgreSQL database per tenant, with a separate shared control-plane database.
- **Initial application decomposition:** Modular NestJS application plus separately deployable FastAPI AI service. Do not introduce a large microservice estate before there is a measured need.
- **Object storage:** S3-compatible object storage for binary documents, recordings, and large artifacts.
- **Vector search:** PostgreSQL with pgvector is the initial candidate; benchmark before adopting a separate vector database.
- **Observability:** OpenTelemetry for application telemetry; Langfuse for LLM traces/evaluation visibility is a proposed choice.
- **AI orchestration:** LangGraph is a proposed choice for stateful, multi-step AI workflows.
- **Asynchronous processing:** A tenant-aware queue/worker design is required. Redis is a candidate for queue/cache infrastructure; the durable queue technology is not yet ratified.

The architecture is intended to support an initial deployment with a small number of organizations and an evolution path toward the planning target of approximately 10–1,000 organizations, each potentially having 50–500 users, 10,000+ documents, and 100,000+ customer records. These are planning targets, not capacity guarantees.

## 2. Goals

1. Provide secure organization-level data isolation.
2. Support organizations with different users, roles, workflows, integrations, and quality configurations.
3. Process support interactions, recordings, transcripts, documents, and AI evaluations.
4. Keep AI workloads independently deployable and scalable from core business operations.
5. Support asynchronous work without tying long-running AI tasks to HTTP request lifetimes.
6. Provision, migrate, suspend, restore, and decommission tenant databases through controlled workflows.
7. Make tenant database placement changeable without rewriting business-domain code.
8. Establish observability, auditability, backup, and recovery foundations.
9. Keep initial operational complexity appropriate to the product's current stage.

## 3. Non-goals

The initial architecture does not require:

- One PostgreSQL server or cluster per tenant.
- A full microservice for every business module.
- A separate vector database before PostgreSQL/pgvector is benchmarked.
- Direct browser access to databases, object storage credentials, or internal AI services.
- Immediate adoption of Kubernetes, service mesh, Patroni, Vault, or a large distributed platform stack.
- Cross-tenant business queries from normal request paths.

These technologies may be introduced later if operational, compliance, or measured scaling requirements justify them.

## 4. Architecture principles

### 4.1 Tenant isolation by database

Each tenant has a separate PostgreSQL database. A separate control-plane database stores platform-wide tenant registry, identity/membership references, database placement metadata, provisioning state, and other genuinely global records.

A dedicated database does not imply a dedicated PostgreSQL server. Multiple tenant databases may initially share one PostgreSQL cluster. Selected tenants may move to separate clusters later.

### 4.2 Trusted tenant resolution

The browser may identify the organization it wants to work in, but that identifier is not proof of authorization. The backend authenticates the user, validates tenant membership and permissions, and resolves database placement using trusted control-plane metadata.

### 4.3 Clear service and data ownership

NestJS owns core business rules and authorization. FastAPI owns AI processing and AI-specific orchestration. Avoid two services independently writing the same business tables. Any direct FastAPI database access must use a defined ownership contract and the same trusted tenant-routing model.

### 4.4 Modular monolith first

Organize NestJS into business modules with explicit boundaries. Keep FastAPI independently deployable for AI workloads. Extract additional services only when measured scaling, release cadence, failure isolation, security, or team ownership justifies it.

### 4.5 Asynchronous by default for long-running work

Document ingestion, transcription, embedding generation, AI evaluation, imports/exports, and report generation should run asynchronously. Jobs must be idempotent, tenant-scoped, observable, retryable, and safe under duplicate delivery.

### 4.6 Secure by default

Use least-privilege database roles, secret management, private object storage, authenticated service-to-service communication, audit logs, and controlled administrative access.

## 5. System context

```mermaid
flowchart TB
    User[Customer / QA Analyst / Tenant Admin]
    PlatformAdmin[Platform Administrator]
    Browser[Next.js Web Application]
    API[NestJS Core API]
    AI[FastAPI AI Service]
    CP[(Control-plane PostgreSQL DB)]
    TDB[(Tenant PostgreSQL Databases)]
    Queue[Queue / Worker Infrastructure]
    Object[(S3-compatible Object Storage)]
    LLM[External LLM / Speech / AI Providers]
    Obs[OpenTelemetry + Langfuse]

    User --> Browser
    PlatformAdmin --> Browser
    Browser --> API
    API <--> CP
    API --> TDB
    API --> Queue
    API --> Object
    Queue --> AI
    AI --> LLM
    AI --> Object
    AI --> Obs
    API --> Obs
    AI -. approved data contract / scoped access .-> TDB
```

The dotted AI-to-tenant-database path is conditional. The initial implementation should prefer NestJS-owned APIs/contracts for business data. Direct FastAPI access may be introduced for high-volume AI workloads after access control, routing, and table ownership are explicitly designed.

## 6. Logical architecture

### 6.1 Presentation layer — Next.js

Responsibilities:
- Customer and tenant user interface.
- Tenant administration UI.
- Platform administration UI, subject to platform-admin authorization.
- Authentication/session presentation.
- Forms, dashboards, reporting views, and operational workflows.
- Calling NestJS APIs.
- Rendering progress/status for asynchronous jobs.

The frontend must not:
- Connect directly to PostgreSQL.
- Contain database credentials or secret-manager access.
- Select database hosts or connection strings.
- Call internal FastAPI endpoints directly unless a deliberately designed public-facing API gateway/security contract permits it.

### 6.2 Core business layer — NestJS

Responsibilities:
- Authentication integration and request authorization.
- Tenant membership and tenant context validation.
- Control-plane operations and tenant registry access.
- Tenant provisioning orchestration.
- Tenant database resolution and connection management.
- Core business APIs and domain rules.
- Customer, interaction, document metadata, quality configuration, and integration lifecycle.
- Job submission, status APIs, and event publication.
- Audit events and platform administration.

Suggested business modules include:
- Identity and access
- Tenants and memberships
- Tenant provisioning
- Customers and contacts
- Interactions and calls
- Documents and metadata
- Quality management
- Integrations
- Notifications
- Reporting
- Billing/subscriptions (if included in product scope)

### 6.3 AI layer — FastAPI

Responsibilities:
- AI-specific APIs and worker endpoints.
- Document extraction and classification.
- Transcription and transcript processing.
- Chunking and embedding generation.
- RAG retrieval and answer generation.
- Quality evaluation and scoring execution.
- Prompt/model orchestration.
- AI-specific workflow state and artifacts.
- AI provider integration and cost/usage instrumentation.

Use LangGraph if its stateful workflow capabilities are validated for the product. Use Langfuse for LLM tracing/evaluation visibility if adopted. Keep AI logic out of core NestJS business modules.

### 6.4 Data layer

**Control-plane database** stores platform-level data:
- Tenant registry and lifecycle state.
- Tenant database placement and secret references.
- Provisioning and migration status.
- Central identity references and tenant memberships, depending on final identity design.
- Platform roles and platform-level audit.
- Plans/subscriptions and feature entitlements where required.

**Tenant database** stores one organization's business data:
- Tenant-specific users/profile projections if required.
- Customers and contacts.
- Calls, interactions, transcripts, and evaluation results.
- Quality rubrics, scorecards, and configurations.
- Document metadata and knowledge-base metadata.
- Tenant integrations, workflows, notifications, and audit records.

**Object storage** stores binary objects:
- Uploaded documents.
- Audio recordings.
- Large exports and generated reports.
- Derived artifacts that do not belong in relational rows.

**Vector storage:** Start by evaluating pgvector inside each tenant database. A separate vector service is a future option if benchmarked retrieval, scale, or operational requirements justify it.

## 7. Multi-tenancy and database topology

```mermaid
flowchart TB
    App[NestJS / approved AI workers]
    Resolver[Tenant Context + DB Resolver]
    CP[(ai_qa_platform_db)]
    Registry[Tenant Registry + Placement Metadata]
    Cluster1[(PostgreSQL Cluster 1)]
    CP -. control-plane database .-> Cluster1
    DB1[(ai_qa_tenant_01)]
    DB2[(ai_qa_tenant_02)]
    DB3[(ai_qa_tenant_03)]

    App --> Resolver
    Resolver --> CP
    CP --> Registry
    Resolver --> DB1
    Resolver --> DB2
    Resolver --> DB3
    DB1 --- Cluster1
    DB2 --- Cluster1
    DB3 --- Cluster1
```

The diagram illustrates multiple databases on one cluster. A future tenant placement record may point to another PostgreSQL cluster without changing the tenant's stable tenant ID.

### 7.1 Control-plane database

The control plane is shared intentionally. It is a high-value dependency because it influences tenant authorization and database routing. Protect it with least privilege, backups, monitoring, and restricted administrative operations.

### 7.2 Tenant databases

Each tenant receives a separate database. Tenant database credentials must be scoped to that database. Runtime services must not use the PostgreSQL superuser or a universal unrestricted application credential.

### 7.3 RLS

RLS is not the primary tenant-to-tenant isolation mechanism in this design. It may be used selectively for intra-tenant restrictions such as team, department, project, or sensitive-record visibility. See ADR-003.

## 8. Tenant lifecycle

Tenant lifecycle states should be explicit, for example:

`PENDING → PROVISIONING → ACTIVE`

Other states may include:
`MIGRATING`, `SUSPENDED`, `FAILED`, `DELETING`, and `DELETED`.

Provisioning is asynchronous and idempotent:
1. Create tenant/control-plane record.
2. Select a PostgreSQL cluster.
3. Create tenant database.
4. Create tenant-scoped migration and runtime roles.
5. Generate credentials and store them in a secret manager.
6. Configure ownership and permissions.
7. Create the application schema.
8. Apply versioned tenant migrations.
9. Verify connectivity, schema version, and permissions.
10. Create initial tenant administrator/membership.
11. Mark tenant active only after successful verification.

A failed step must be recorded and safely retryable. Never mark a tenant active before initialization succeeds.

## 9. Request and data flow

### 9.1 Synchronous business request

1. User signs in.
2. Next.js sends an authenticated request to NestJS.
3. NestJS validates the token/session.
4. NestJS validates the user's membership and permissions for the requested tenant.
5. Tenant resolver obtains database placement from trusted control-plane metadata.
6. Connection manager returns a tenant-scoped database client/session.
7. Business module executes authorized operations.
8. Audit and telemetry context are recorded.
9. NestJS returns the response.

### 9.2 Asynchronous AI workflow

1. User requests an AI operation through Next.js.
2. NestJS authenticates and authorizes the request.
3. NestJS stores the job/business state in the appropriate database and publishes a small, versioned job message.
4. Worker validates the message and tenant lifecycle state.
5. Worker resolves tenant resources using trusted server-side metadata.
6. FastAPI performs AI processing and accesses authorized inputs.
7. Binary outputs are stored in private object storage; structured results are persisted through the agreed data-ownership contract.
8. Job status and errors are recorded.
9. UI retrieves status/results through NestJS.

## 10. Connection management

A tenant-aware connection manager is required because database URLs differ by tenant.

Responsibilities:
- Resolve tenant database placement.
- Retrieve secrets securely.
- Reuse clients/pools.
- Enforce per-client and cluster-wide connection budgets.
- Bound cache size and idle lifetime.
- Evict only idle clients; never close active transactions.
- Handle connection failures and stale placement metadata.
- Expose pool metrics.

Do not create an unbounded connection pool for every tenant. Do not create/disconnect an ORM client on every HTTP request. Evaluate PgBouncer only after testing the selected Prisma/driver/SQLAlchemy configuration and pooling mode.

## 11. Migration strategy

- Control-plane schema migrations are managed separately from tenant schema migrations.
- Each tenant database maintains its own migration history.
- A central orchestrator tracks migration status per tenant database.
- Migrations execute in controlled batches with retries and failure reporting.
- Use expand-and-contract migrations to support rolling application releases.
- Do not run all tenant migrations concurrently without a tested capacity limit.
- Ensure one authoritative migration owner per table/schema set. Do not let Prisma and Alembic independently manage the same objects.

The proposed data-access baseline is Prisma for NestJS and SQLAlchemy for Python where direct database access is justified. The migration owner for each schema/table set must be finalized before implementation.

## 12. Security architecture

- Central authentication with tenant membership validation.
- Separate platform-admin and tenant-admin privileges.
- Tenant database-scoped runtime roles.
- Separate migration credentials from runtime credentials.
- Secret manager for production credentials; control-plane stores secret references only.
- Private object storage with short-lived signed URLs issued after authorization.
- Authenticated service-to-service communication.
- No client-supplied database connection details.
- Audit privileged operations, tenant membership changes, database placement changes, exports, and support access.
- TLS for remote database connections and restricted network access.
- RLS only where intra-tenant row restrictions require it.

## 13. Availability, resilience, and recovery

The initial deployment must define:
- Control-plane backup and recovery.
- Tenant database backup and tenant-specific restoration procedure.
- Object-storage versioning/retention and recovery.
- Queue retry and dead-letter behavior.
- Idempotent job processing.
- Graceful handling of one tenant database outage.
- Health checks and dependency timeouts.
- Tenant database migration/maintenance behavior.
- Disaster recovery objectives (RPO/RTO) — values remain to be decided.

A control-plane outage may affect tenant resolution or new connections. Any metadata caching must be short-lived and must not bypass authorization or tenant suspension state indefinitely.

## 14. Observability

Use consistent correlation and tenant context across Next.js, NestJS, workers, and FastAPI.

Recommended signals:
- Request rate, errors, latency (including p95/p99).
- Database pool usage and wait time.
- PostgreSQL active connections, locks, slow queries, database size.
- Queue depth, age, retries, and dead-letter count.
- AI provider latency, token usage, cost, and failure rate.
- Document ingestion and evaluation throughput.
- Tenant provisioning and migration outcomes.

OpenTelemetry is the proposed cross-service telemetry standard. Langfuse is a proposed AI tracing/evaluation tool. Do not put secrets, full credentials, or unnecessary sensitive customer content in logs/traces.

## 15. Scalability and evolution

The architecture scales along separate dimensions:
- Frontend/API replicas.
- AI worker concurrency and model/provider capacity.
- Queue throughput.
- PostgreSQL cluster capacity and tenant placement.
- Object storage throughput.
- Vector retrieval capacity.

Potential evolution:
1. Start with one cluster and multiple tenant databases.
2. Add controlled connection pooling and monitoring.
3. Move selected tenants to separate clusters when justified.
4. Separate AI workers and API replicas based on workload.
5. Extract NestJS modules into services only when measurable requirements justify it.
6. Introduce a separate analytics platform if cross-tenant reporting becomes substantial.

## 16. Key risks and mitigations

| Risk | Mitigation |
|---|---|
| Incorrect tenant routing | Validate membership before resolving tenant DB; integration tests |
| Credential compromise | Scoped roles, secret manager, rotation |
| Connection exhaustion | Bounded pools, cluster budgets, metrics |
| Provisioning partial failure | Idempotent steps, durable job state, retries |
| Migration failure | Batch orchestration, per-tenant version tracking |
| Noisy tenant | Resource metrics, workload controls, cluster placement |
| Queue message replay | Idempotency keys and safe side effects |
| Cross-tenant object access | Authorization before signed URL; opaque object keys |
| Control-plane compromise | Restricted access, audit, backups, secret-reference protection |
| Dual writes by NestJS/FastAPI | Explicit data ownership and contracts |

## 17. Decisions to finalize

The following are not yet fully ratified and must be resolved before production:
- Identity provider and exact session/token model.
- Authoritative ownership of tenant membership and role assignments.
- Whether FastAPI accesses tenant databases directly in the first release.
- Queue/broker choice shared by NestJS and Python.
- Production secret manager.
- Object-storage provider/account/region strategy.
- Prisma/Alembic migration ownership boundaries.
- Connection-pool and PgBouncer deployment strategy.
- Backup retention, RPO, and RTO.
- Cross-tenant analytics architecture.
- Final business domain scope and tenant ERD.

## 18. Related documents

- `docs/architecture/LLD.md`
- `docs/architecture/SYSTEM-ARCHITECTURE.md`
- `docs/architecture/adr/README.md`
- `docs/architecture/ADR-INTEGRATION-NOTES.md`
- `docs/security/postgresql-role-and-permission-setup.md`
- `docs/security/postgresql-database-roles-and-permissions.md`
