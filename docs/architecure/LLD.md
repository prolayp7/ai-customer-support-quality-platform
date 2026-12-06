# Low-Level Design (LLD)
## AI Customer Support Quality Platform

- **Document:** `docs/architecture/LLD.md`
- **Status:** Initial implementation design; open decisions are identified
- **Last updated:** 2026-12-07
- **Parent:** `HLD.md`
- **Companion:** `SYSTEM-ARCHITECTURE.md`

---

## 1. Purpose and scope

This document translates the HLD into implementable component boundaries, data responsibilities, request flows, interfaces, security controls, and operational behavior.

It is a design baseline, not a claim that all modules or schemas have already been implemented. Table inventories are logical starting points; final columns, constraints, indexes, and relationships require domain requirements and ERD review.

## 2. Repository and code organization

A proposed monorepo layout:

```text
ai-customer-support-quality-platform/
├── apps/
│   ├── web/                         # Next.js UI
│   ├── api/                         # NestJS core API and workers
│   └── ai/                          # FastAPI AI API/workers
├── packages/
│   ├── database/
│   │   ├── control-plane/
│   │   │   ├── prisma/
│   │   │   │   ├── schema.prisma
│   │   │   │   └── migrations/
│   │   │   └── src/
│   │   ├── tenant/
│   │   │   ├── prisma/
│   │   │   │   ├── schema.prisma
│   │   │   │   └── migrations/
│   │   │   └── src/
│   │   └── database-management/
│   │       ├── tenant-db-resolver/
│   │       ├── connection-manager/
│   │       ├── provisioning/
│   │       ├── migration-manager/
│   │       └── health/
│   ├── contracts/
│   │   ├── api/
│   │   ├── events/
│   │   └── jobs/
│   └── shared/
├── infrastructure/
│   ├── docker/
│   ├── postgres/
│   ├── redis/
│   ├── monitoring/
│   └── deployment/
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── security/
│   ├── deployment/
│   └── operations/
└── README.md
```

The Python service should keep Python-specific source, dependency management, SQLAlchemy models, and any separately owned Alembic migrations inside `apps/ai` or a clearly defined Python package. Do not make Python code depend on TypeScript runtime packages.

## 3. Component boundaries

### 3.1 Next.js (`apps/web`)

Responsibilities:
- UI and client-side interaction.
- Session handling according to the selected auth design.
- Calling NestJS public APIs.
- Displaying tenant-scoped data and job status.

Constraints:
- Never hold PostgreSQL credentials.
- Never choose a database host/name.
- Never call the control-plane database.
- Never trust a tenant ID from browser state without server validation.

### 3.2 NestJS (`apps/api`)

Suggested modules:

| Module | Responsibility |
|---|---|
| `auth` | Authentication integration, session/token validation |
| `authorization` | Roles, permissions, policy checks |
| `tenant-context` | Resolve requested tenant and validate membership |
| `tenants` | Tenant registry and lifecycle APIs |
| `tenant-provisioning` | Database and tenant bootstrap workflow |
| `database-management` | Resolver, client provider, pool lifecycle, health |
| `customers` | Customer and contact business operations |
| `interactions` | Calls and interaction lifecycle |
| `documents` | Upload authorization and document metadata |
| `quality-management` | Rubrics, scorecards, quality configuration |
| `integrations` | Provider credentials/references and sync lifecycle |
| `jobs` | Job submission, status, retries, cancellation |
| `audit` | Platform and tenant audit events |
| `notifications` | Notification lifecycle |
| `reporting` | Tenant reporting APIs |

Keep domain logic inside its owning module. Shared infrastructure provides tenant-scoped repositories/clients; modules should not build connection strings themselves.

### 3.3 FastAPI (`apps/ai`)

Suggested Python packages:

```text
apps/ai/
├── app/
│   ├── main.py
│   ├── api/
│   │   ├── routes/
│   │   └── dependencies/
│   ├── core/
│   │   ├── config.py
│   │   ├── security.py
│   │   └── observability.py
│   ├── workflows/
│   ├── ingestion/
│   ├── transcription/
│   ├── embeddings/
│   ├── retrieval/
│   ├── evaluation/
│   ├── providers/
│   ├── persistence/
│   └── workers/
├── tests/
└── pyproject.toml
```

AI service responsibilities:
- Validate internal service identity and scoped execution context.
- Run AI-specific processing.
- Store AI-owned state/artifacts under an explicit ownership contract.
- Emit telemetry and usage/cost events.

Do not assume FastAPI is allowed to write any NestJS-owned business table. Initially, prefer NestJS APIs/contracts for business data. Direct database access is a separately approved optimization.

## 4. Database topology and ownership

### 4.1 Control-plane database

Database: `ai_qa_platform_db`

Logical entities:

| Entity/table | Purpose |
|---|---|
| `tenants` | Stable tenant identity, slug, lifecycle status |
| `tenant_domains` | Verified custom domains/subdomains |
| `platform_users` | Central identity mapping, if locally managed |
| `tenant_memberships` | User-to-tenant membership and status |
| `tenant_databases` | Current tenant database placement and secret reference |
| `database_clusters` | Approved PostgreSQL cluster registry |
| `tenant_provisioning_jobs` | Provisioning state and retry metadata |
| `tenant_schema_versions` | Operational summary of tenant schema versions |
| `plans` / `tenant_subscriptions` | Subscription and entitlement metadata if in scope |
| `platform_roles` | Platform administrator roles |
| `platform_audit_logs` | Platform-level privileged activity |
| `tenant_feature_flags` | Tenant entitlements and rollout controls |

This is a logical inventory. Exact identity and subscription ownership must be finalized before schema creation.

Suggested core fields:

**tenants**
- `id UUID PRIMARY KEY`
- `name`
- `slug UNIQUE`
- `status`
- `created_at`, `updated_at`
- `activated_at`, `suspended_at`, `deleted_at` (nullable as applicable)

**tenant_databases**
- `id UUID PRIMARY KEY`
- `tenant_id` (unique FK to tenant for the current one-database-per-tenant model)
- `cluster_id`
- `database_name`
- `secret_reference` (never plaintext password)
- `schema_version`
- `status`
- timestamps

**database_clusters**
- `id UUID PRIMARY KEY`
- logical cluster name/identifier
- provider/region/environment metadata
- connection endpoint reference (restricted)
- status and capacity metadata

Avoid exposing internal endpoints or database names through public APIs.

### 4.2 Tenant database

Each tenant gets the same baseline schema version, with tenant-specific records.

Logical domains/tables may include:

| Domain | Candidate entities |
|---|---|
| Tenant profile | `organization_settings`, local user projections if required |
| CRM | `customers`, `customer_contacts`, `customer_attributes` |
| Interactions | `interactions`, `calls`, `call_recordings` metadata |
| Transcription | `transcripts`, `transcript_segments`, speaker metadata |
| Documents | `documents`, `document_versions`, processing state |
| Knowledge | `knowledge_bases`, `knowledge_sources`, `document_chunks` |
| Quality | `evaluation_rubrics`, `evaluation_categories`, `evaluation_questions` |
| Evaluation | `evaluation_runs`, `evaluation_scores`, `evaluation_evidence` |
| AI configuration | `ai_prompts`, `ai_model_configs`, workflow configuration |
| Integrations | `integrations`, `integration_sync_logs` |
| Jobs | tenant-owned job records where required |
| Notifications | tenant notifications and preferences |
| Audit | tenant audit events |

Use PostgreSQL `public` or the chosen `app` schema consistently. The current security setup uses schema `app`; this LLD assumes `app` is the application schema. Keep migration tooling and Prisma schema configuration aligned with that choice.

Do not add `tenant_id` to every tenant-owned business table merely for tenant separation. The database itself is the tenant boundary. Retain tenant identifiers in events, logs, object namespaces, and operational records where needed.

### 4.3 Identity data placement

Proposed hybrid:
- Control plane is authoritative for global identity mapping and tenant membership.
- Tenant databases may contain tenant-local profile/preferences or read-optimized projections.
- Do not duplicate passwords or maintain two independently editable identity authorities.
- Final identity provider and exact membership ownership remain open.

### 4.4 Binary and vector data

- Original documents, audio recordings, large reports: private object storage.
- Metadata and processing state: tenant PostgreSQL database.
- Transcripts and evaluation results: tenant PostgreSQL database.
- Embeddings: evaluate pgvector in each tenant database initially.
- Avoid putting large binary content in relational tables.

## 5. Database roles and permissions

For each database, create separate migration and runtime login roles.

Current names:

| Database | Migration | Runtime |
|---|---|---|
| `ai_qa_platform_db` | `ai_qa_platform_migrator` | `ai_qa_platform_app` |
| `ai_qa_tenant_01` | `ai_qa_tenant_01_migrator` | `ai_qa_tenant_01_app` |

Security baseline:
- No application role is a superuser.
- Runtime roles have no `CREATEDB`, `CREATEROLE`, `REPLICATION`, or `BYPASSRLS`.
- Migration roles are used only by controlled migration/provisioning processes.
- Runtime roles receive `CONNECT`, `USAGE` on `app`, and only the necessary table/sequence privileges.
- Database and schema ownership belong to migration identities according to the selected migration model.
- Credentials are held in a secret manager in production.
- Never use `postgres` as an application credential.

The current manual setup guide is `docs/security/postgresql-role-and-permission-setup.md`.

## 6. Tenant request context

A request context should be created only after authentication and membership validation.

Suggested immutable context:

```typescript
interface TenantRequestContext {
  tenantId: string;
  userId: string;
  membershipId: string;
  roles: string[];
  permissions: string[];
  requestId: string;
  correlationId: string;
}
```

The context is server-created. Do not deserialize roles or permissions from untrusted request-body fields.

A client may send an organization selector (for example, a tenant ID or verified tenant domain), but NestJS must validate that the authenticated user is an active member and is authorized for the requested action.

## 7. Tenant database resolver

Responsibilities:
1. Accept a validated tenant ID from trusted request/job context.
2. Read tenant lifecycle and current placement from control-plane data.
3. Reject suspended, deleting, failed, or otherwise unavailable tenants according to policy.
4. Resolve cluster/database identifier and secret reference.
5. Retrieve credentials from the secret provider.
6. Return a typed database target to the connection manager.
7. Never expose raw connection details to controllers or frontend code.

Suggested interface:

```typescript
interface TenantDatabaseTarget {
  tenantId: string;
  clusterId: string;
  databaseName: string;
  secretReference: string;
  placementVersion: number;
}

interface TenantDatabaseResolver {
  resolve(tenantId: string): Promise<TenantDatabaseTarget>;
}
```

Use placement versioning or an equivalent invalidation mechanism so a tenant move does not leave stale cached database targets in application instances.

## 8. Tenant connection manager

Responsibilities:
- Cache/reuse ORM clients or pools by tenant/placement.
- Bound total cached clients and total connections.
- Enforce per-cluster connection budgets.
- Apply idle timeout and LRU-style eviction only to idle clients.
- Never evict a client with active queries/transactions.
- Handle stale placement, credential rotation, connection errors, and graceful shutdown.
- Expose metrics and health information.

Important design constraints:
- Do not create one unbounded pool per tenant.
- Do not instantiate and disconnect Prisma on every request.
- Do not cache credentials indefinitely.
- Do not use the tenant ID supplied by a browser as the sole authorization check.
- Test client lifecycle with the exact Prisma version/driver adapter in use.

The precise Prisma dynamic datasource/client lifecycle implementation must be proven with a prototype before selecting the final implementation. Avoid assuming that a simple map of Prisma clients will be safe at 1,000 tenants.

### 8.1 Connection lifecycle

```mermaid
sequenceDiagram
    participant C as Controller
    participant T as Tenant Context
    participant R as DB Resolver
    participant CP as Control Plane
    participant M as Connection Manager
    participant DB as Tenant DB

    C->>T: Get validated tenant context
    T->>R: Resolve tenantId
    R->>CP: Read lifecycle and placement
    CP-->>R: Cluster, DB name, secret reference
    R-->>M: Trusted database target
    M->>M: Reuse client or create within budget
    M-->>C: Tenant-scoped repository/client
    C->>DB: Execute authorized query
    DB-->>C: Result
    C->>M: Release request/transaction scope
```

## 9. Tenant provisioning service

Provisioning must be a durable, asynchronous state machine.

Suggested states:
- `PENDING`
- `VALIDATING`
- `PROVISIONING`
- `DATABASE_CREATED`
- `ROLES_CREATED`
- `MIGRATING`
- `VERIFYING`
- `ACTIVE`
- `FAILED`
- `DELETING`
- `DELETED`

The exact state granularity can be adjusted, but every step and failure must be observable.

### 9.1 Provisioning sequence

```mermaid
sequenceDiagram
    participant W as Web
    participant API as NestJS
    participant CP as Control Plane
    participant Q as Provisioning Queue
    participant P as Provisioner
    participant PG as PostgreSQL
    participant S as Secret Manager

    W->>API: Create organization
    API->>API: Authenticate and authorize
    API->>CP: Create tenant (PENDING)
    API->>CP: Create provisioning job
    API->>Q: Publish job ID
    API-->>W: Accepted / provisioning status
    Q->>P: Deliver job
    P->>CP: Read tenant and select cluster
    P->>PG: Create tenant database
    P->>PG: Create migration/runtime roles and grants
    P->>S: Store generated credentials
    P->>PG: Create app schema and apply migrations
    P->>PG: Verify connectivity and permissions
    P->>CP: Record placement/version and ACTIVE
    W->>API: Poll provisioning status
    API->>CP: Read status
    API-->>W: ACTIVE or failure status
```

### 9.2 Idempotency and recovery

- Use stable tenant IDs and deterministic, safely generated database/role names.
- Record every provisioning step and its outcome.
- Before retrying, inspect actual PostgreSQL and secret-manager state.
- Do not blindly recreate an existing database or role.
- Retry transient errors with bounded exponential backoff.
- Mark permanent errors and require controlled remediation.
- Do not mark tenant active until all required verification passes.
- Keep a cleanup/compensation plan for partially provisioned resources.

Never concatenate untrusted input into SQL identifiers. Validate identifiers and use PostgreSQL-aware identifier quoting.

## 10. Migration orchestration

Requirements:
- Separate control-plane and tenant migration histories.
- One authoritative migration tool/owner per schema/table set.
- Track each tenant's schema version and migration state.
- Execute migrations in bounded batches.
- Support retries and partial failure.
- Record start/end, migration ID, tenant ID, outcome, and error classification.
- Check tenant lifecycle and active application compatibility.
- Use expand-and-contract migrations for zero/low-downtime evolution.

Proposed tools:
- Prisma Migrate for NestJS-owned schema.
- Alembic only for clearly Python-owned schema objects if migration ownership is split.
- Never let Prisma and Alembic both migrate the same tables.

A migration orchestrator should not run all tenant migrations at once. Concurrency limits must be configured per PostgreSQL cluster.

## 11. API and service contracts

The following are logical API examples, not finalized OpenAPI definitions.

### 11.1 Tenant management APIs

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/v1/tenants` | Create tenant and start provisioning |
| `GET` | `/api/v1/tenants/:tenantId` | Get authorized tenant details |
| `GET` | `/api/v1/tenants/:tenantId/provisioning` | Get provisioning status |
| `POST` | `/api/v1/tenants/:tenantId/suspend` | Suspend tenant (admin policy required) |
| `POST` | `/api/v1/tenants/:tenantId/reactivate` | Reactivate tenant (policy required) |

Platform-admin endpoints must be protected separately from tenant-admin endpoints.

### 11.2 Internal AI job contract

Example versioned job envelope:

```json
{
  "eventId": "uuid",
  "eventType": "document.process.requested",
  "schemaVersion": 1,
  "tenantId": "uuid",
  "actor": {
    "type": "user",
    "id": "uuid"
  },
  "resource": {
    "type": "document",
    "id": "uuid"
  },
  "correlationId": "uuid",
  "idempotencyKey": "stable-operation-key",
  "occurredAt": "ISO-8601 timestamp",
  "payload": {
    "objectKey": "opaque/tenant-scoped/object-key"
  }
}
```

The message must not contain database passwords, raw connection strings, or arbitrary database hosts. Workers validate message authenticity, schema version, tenant status, and resource authorization before processing.

### 11.3 Service-to-service security

- Authenticate NestJS-to-FastAPI calls and worker messages.
- Use service identity and scoped authorization.
- Propagate tenant ID, actor, request ID, and correlation ID as verified context.
- Do not trust an arbitrary tenant header from an unauthenticated caller.
- Restrict FastAPI endpoints from public access unless explicitly designed for it.

## 12. Object storage access

- Store object metadata in the tenant database.
- Store binary data in private object storage.
- Use opaque tenant namespaces or tenant-specific buckets where requirements justify them.
- Authorize object access through the backend before issuing short-lived signed URLs.
- Validate file size, MIME/type, checksum, and content.
- Scan uploads where required.
- Define retention, deletion, export, and legal-hold behavior.
- Do not store public URLs as the authoritative object reference.

Database-per-tenant does not automatically isolate object storage.

## 13. Background processing

Long-running jobs include:
- Document ingestion and extraction.
- Audio processing/transcription.
- Chunking and embedding generation.
- AI quality evaluation.
- RAG indexing.
- Imports, exports, and reports.
- Integration synchronization.

Each job requires:
- Tenant ID and trusted service/actor identity.
- Versioned payload.
- Correlation ID.
- Idempotency key.
- Timeout and retry policy.
- Cancellation semantics where appropriate.
- Dead-letter handling.
- Tenant-aware concurrency/rate limits.

Workers must resolve current tenant placement at execution time rather than trusting a stale database URL from the original request.

Queue/broker selection remains open pending a NestJS/Python interoperability proof of concept.

## 14. Error handling and failure behavior

| Failure | Expected behavior |
|---|---|
| User not a tenant member | Reject before tenant DB resolution |
| Tenant suspended | Reject new business operations according to policy |
| Tenant placement missing | Fail closed; raise operational alert |
| Secret retrieval fails | Do not fall back to another tenant credential |
| Tenant DB unavailable | Return controlled service error; circuit-break/retry policy |
| Pool exhausted | Apply bounded wait/backpressure; emit metrics |
| Migration fails | Mark tenant migration state failed; do not activate/advance blindly |
| Duplicate job | Idempotency prevents duplicate business side effects |
| Worker crashes | Retry or dead-letter according to job policy |
| Object access denied | Do not reveal object existence across tenant boundary |

Do not silently route to the control-plane database or another tenant database as a fallback.

## 15. Observability and audit

Required context fields where applicable:
- `tenant_id`
- `actor_id` or service identity
- `request_id`
- `correlation_id`
- `job_id`
- `database_cluster_id`
- operation name and outcome

Avoid logging passwords, tokens, connection strings, raw secrets, or unnecessary transcript/document content.

Metrics should cover:
- API latency and errors.
- Tenant resolver latency/cache hit rate.
- Pool size, active/idle connections, wait time, eviction.
- PostgreSQL connections, locks, query latency, database size.
- Queue depth, age, retries, and dead-letter volume.
- Provisioning and migration duration/failure.
- AI provider latency, token usage, cost, and error rates.

## 16. Testing requirements

### Unit tests
- Tenant context validation.
- Tenant resolver behavior.
- Lifecycle-state restrictions.
- Database target cache invalidation.
- Provisioning state transitions.
- Job idempotency and validation.

### Integration tests
- Control-plane repository operations.
- Tenant-scoped connection selection.
- Role/database permission enforcement.
- Schema migration on a newly provisioned tenant database.
- Default privileges for future tables/sequences.
- Secret resolution failure behavior.

### Isolation tests
- Tenant A runtime credentials cannot connect to Tenant B database.
- User A cannot request Tenant B data by changing a tenant selector.
- FastAPI rejects invalid internal service identity/context.
- Object identifiers cannot be used to retrieve another tenant's files.

### Resilience tests
- Tenant DB unavailable while other tenant DBs remain available.
- Control-plane outage and recovery behavior.
- Pool exhaustion and idle eviction.
- Provisioning crash at every stage and safe retry.
- Migration partial failure and retry.
- Duplicate job delivery and worker crash.

### Performance tests
Test representative tenant counts, connection concurrency, query patterns, document volume, and AI job backlog. Do not infer production capacity from a small local three-database setup.

## 17. Implementation sequence

1. Finalize control-plane ERD and identity/membership ownership.
2. Finalize tenant ERD and business data ownership.
3. Complete PostgreSQL role/database/schema permission setup.
4. Implement control-plane Prisma access.
5. Implement tenant database resolver and connection-manager prototype.
6. Prove dynamic Prisma client/pool lifecycle and connection bounds.
7. Implement tenant provisioning as an idempotent workflow.
8. Implement tenant migration orchestration.
9. Implement authentication and tenant membership enforcement.
10. Implement first business modules.
11. Integrate FastAPI through authenticated contracts.
12. Add AI workers and approved data-access patterns.
13. Add observability, backups, and load/failure testing.

## 18. Open implementation decisions

- Identity provider and session/token architecture.
- Whether memberships/roles are fully authoritative in the control plane.
- Prisma dynamic tenant client implementation and supported lifecycle.
- Exact connection pooling strategy and PgBouncer compatibility.
- Queue/broker shared by NestJS and Python.
- Initial FastAPI direct database access policy.
- Table ownership for AI outputs and evaluation results.
- Secret manager for production.
- Object storage provider and tenant isolation strategy.
- Exact tenant ERD and indexes.
- RPO/RTO and backup retention.
