# System Architecture
## AI Customer Support Quality Platform

- **Document:** `docs/architecture/SYSTEM-ARCHITECTURE.md`
- **Status:** Architecture baseline and runtime view
- **Last updated:** 2026-12-07
- **Related:** `HLD.md`, `LLD.md`, ADRs, security documentation

---

## 1. System overview

The platform is a multi-tenant SaaS system with a Next.js web application, NestJS core backend, FastAPI AI backend, PostgreSQL database-per-tenant storage model, a shared control-plane database, object storage, and asynchronous AI processing.

The initial deployment is intentionally not a large microservice architecture. NestJS is organized as a modular monolith, while FastAPI is a separately deployable AI service. Additional services can be extracted when supported by measured requirements.

## 2. System landscape

```mermaid
flowchart TB
    subgraph Actors
      U[Tenant User / QA Analyst]
      TA[Tenant Administrator]
      PA[Platform Administrator]
    end

    subgraph Platform
      WEB[Next.js Web + Admin]
      API[NestJS Core API]
      AI[FastAPI AI API / Workers]
      Q[Queue / Background Job Infrastructure]
      OBJ[(Private Object Storage)]
      CP[(Control-plane PostgreSQL DB)]
      T1[(Tenant DB 01)]
      T2[(Tenant DB 02)]
      TN[(Tenant DB N)]
      LLM[LLM / Speech / AI Providers]
      TEL[OpenTelemetry]
      LF[Langfuse - proposed]
    end

    U --> WEB
    TA --> WEB
    PA --> WEB
    WEB --> API
    API <--> CP
    API --> T1
    API --> T2
    API --> TN
    API --> Q
    API --> OBJ
    Q --> AI
    AI --> LLM
    AI --> OBJ
    API --> TEL
    AI --> TEL
    AI --> LF
    AI -. approved access contract .-> T1
```

The AI-to-tenant-database path is conditional and must not be treated as blanket permission. Initially, NestJS should provide authorized business data through internal contracts. Direct AI database access is introduced only for approved workloads with explicit table ownership and tenant-routing controls.

## 3. Deployment view

### 3.1 Initial local/development topology

```mermaid
flowchart TB
    Dev[Developer Workstation]
    Browser[Browser]
    subgraph Local Runtime
      WEB[Next.js]
      API[NestJS]
      AI[FastAPI]
      PG[(PostgreSQL Cluster)]
      CP[(ai_qa_platform_db)]
      T01[(ai_qa_tenant_01)]
      REDIS[(Redis - when introduced)]
    end

    Dev --> Browser
    Browser --> WEB
    WEB --> API
    API --> CP
    API --> T01
    API --> REDIS
    REDIS --> AI
    AI --> PG
    CP --- PG
    T01 --- PG
```

The current pgAdmin setup has `ai_qa_platform_db` and `ai_qa_tenant_01`. Redis and direct FastAPI database access in this diagram are future/conditional elements, not confirmed as already installed or implemented.

### 3.2 Production logical topology

```mermaid
flowchart TB
    Internet[Users]
    Edge[HTTPS / Reverse Proxy / Load Balancer]
    WEB[Next.js replicas]
    API[NestJS API replicas]
    WORKER[NestJS worker replicas]
    AIAPI[FastAPI replicas]
    AIWORKER[FastAPI worker replicas]
    QUEUE[Durable Queue / Broker]
    CP[(Control-plane DB - HA/backup)]
    RESOLVER[Tenant Resolver + Connection Manager]
    POOL[Optional PgBouncer layer]
    CLUSTER_A[(PostgreSQL Cluster A)]
    CLUSTER_B[(PostgreSQL Cluster B - future)]
    OBJ[(Private Object Storage)]
    OBS[Metrics / Logs / Traces]
    LLM[External AI Providers]

    Internet --> Edge
    Edge --> WEB
    WEB --> API
    API --> CP
    API --> RESOLVER
    RESOLVER --> POOL
    POOL --> CLUSTER_A
    POOL --> CLUSTER_B
    API --> QUEUE
    WORKER --> QUEUE
    QUEUE --> AIWORKER
    AIAPI --> LLM
    AIWORKER --> LLM
    API --> OBJ
    AIWORKER --> OBJ
    API --> OBS
    WORKER --> OBS
    AIAPI --> OBS
    AIWORKER --> OBS
```

The production diagram is a logical target, not a claim that HA, PgBouncer, multiple clusters, or a specific broker have already been selected. Choose those components based on deployment requirements and tested compatibility.

## 4. Tenant database topology

```mermaid
flowchart TB
    CP[(ai_qa_platform_db)]
    REG[Tenant registry / database placement]
    RES[Tenant resolver]
    CP --> REG
    RES --> CP

    subgraph PostgreSQL Cluster 1
      DB1[(ai_qa_tenant_01)]
      DB2[(ai_qa_tenant_02)]
      DB3[(ai_qa_tenant_03)]
    end

    RES --> DB1
    RES --> DB2
    RES --> DB3

    subgraph Future PostgreSQL Cluster 2
      DBX[(Enterprise tenant database)]
    end

    RES -. placement can change .-> DBX
```

A tenant has a stable tenant ID independent of its database location. The control-plane registry stores the current placement and a secret reference. It must not store plaintext database passwords.

## 5. Trust boundaries

1. **Browser boundary:** Browser input is untrusted. Tenant selector values are requests, not authorization.
2. **Public API boundary:** NestJS authenticates and authorizes users before tenant resolution.
3. **Control-plane boundary:** Highly privileged metadata; access restricted to platform components.
4. **Tenant database boundary:** Tenant-scoped database credentials and permissions.
5. **Service boundary:** NestJS/FastAPI communication requires service authentication and scoped context.
6. **Object-storage boundary:** Private objects; backend authorizes access before issuing signed URLs.
7. **Platform administration boundary:** Platform-admin operations are distinct from tenant-admin operations.

## 6. Synchronous request sequence

```mermaid
sequenceDiagram
    actor User
    participant Web as Next.js
    participant API as NestJS
    participant Auth as AuthN/AuthZ
    participant CP as Control Plane
    participant Resolver as Tenant DB Resolver
    participant DB as Tenant Database

    User->>Web: Open tenant workspace
    Web->>API: Request with session and tenant selector
    API->>Auth: Validate identity
    Auth-->>API: Authenticated user
    API->>CP: Validate active tenant membership
    CP-->>API: Membership and permissions
    API->>Resolver: Resolve tenant database
    Resolver->>CP: Read tenant status and placement
    CP-->>Resolver: DB target + secret reference
    Resolver-->>API: Tenant-scoped DB client/session
    API->>DB: Execute authorized business query
    DB-->>API: Result
    API-->>Web: Tenant-scoped response
    Web-->>User: Render result
```

If authentication, membership, tenant status, placement, or credential retrieval fails, the request fails closed. It must not fall back to another tenant database.

## 7. Tenant provisioning sequence

```mermaid
sequenceDiagram
    actor Admin
    participant Web as Next.js
    participant API as NestJS
    participant CP as Control Plane
    participant Q as Provisioning Queue
    participant P as Provisioner
    participant PG as PostgreSQL
    participant SM as Secret Manager

    Admin->>Web: Register organization
    Web->>API: Create tenant request
    API->>CP: Create tenant PENDING + provisioning job
    API->>Q: Enqueue provisioning job
    API-->>Web: Accepted; provisioning pending
    Q->>P: Deliver job
    P->>CP: Read tenant and select cluster
    P->>PG: Create tenant database and scoped roles
    P->>SM: Store generated credentials
    P->>PG: Set owner, grants, app schema
    P->>PG: Apply tenant migrations
    P->>PG: Verify login, schema, permissions
    P->>CP: Record placement and ACTIVE status
    Web->>API: Check provisioning status
    API->>CP: Read job/tenant status
    API-->>Web: Active or actionable failure
```

Provisioning must be idempotent and step-tracked. A retry inspects actual state and resumes safely.

## 8. Asynchronous AI processing sequence

```mermaid
sequenceDiagram
    actor User
    participant Web as Next.js
    participant API as NestJS
    participant DB as Tenant DB
    participant Q as Queue
    participant AI as FastAPI Worker
    participant Store as Object Storage
    participant LLM as AI Provider

    User->>Web: Submit document for AI processing
    Web->>API: Upload/processing request
    API->>API: Authenticate and validate membership
    API->>Store: Authorize upload or issue signed upload URL
    API->>DB: Create document/job metadata
    API->>Q: Publish versioned tenant-scoped job
    API-->>Web: Job accepted
    Q->>AI: Deliver job
    AI->>AI: Validate service identity and job context
    AI->>Store: Read authorized document
    AI->>LLM: Extract/classify/evaluate
    LLM-->>AI: AI result
    AI->>Store: Write large derived artifact if needed
    AI->>API: Persist result through approved contract
    API->>DB: Store tenant-owned result
    Web->>API: Poll job/result status
    API-->>Web: Processing status/result
```

The exact persistence contract must be finalized. If FastAPI directly writes AI-owned tables, that ownership and the tenant database access mechanism must be explicit. Avoid dual writes to the same table.

## 9. Tenant connection lifecycle

```mermaid
flowchart TD
    A[Authenticated request/job] --> B[Validate tenant membership/context]
    B --> C{Tenant active?}
    C -- No --> X[Reject / policy response]
    C -- Yes --> D[Read placement from control plane]
    D --> E[Retrieve secret reference securely]
    E --> F{Cached client valid?}
    F -- Yes --> G[Reuse client/pool]
    F -- No --> H[Create client within connection budget]
    H --> I[Health/connection validation]
    I --> G
    G --> J[Execute tenant-scoped operation]
    J --> K[Release transaction/request scope]
    K --> L[Keep reusable pool or evict when idle]
```

The resolver and connection manager must enforce bounded resources. Never evict active transactions. Placement changes and credential rotation require cache invalidation.

## 10. Database security model

```text
PostgreSQL Cluster
│
├── ai_qa_platform_db
│   ├── owner/migrator: ai_qa_platform_migrator
│   └── runtime:        ai_qa_platform_app
│
└── ai_qa_tenant_01
    ├── owner/migrator: ai_qa_tenant_01_migrator
    └── runtime:        ai_qa_tenant_01_app
```

Role names reflect the current local setup. Future tenant databases receive their own tenant-scoped roles.

Runtime roles must not be superusers, database creators, role creators, replication roles, or RLS-bypass roles. Migration credentials are used only by controlled migration processes. The `app` schema is owned by the migration role; runtime has `USAGE` and approved object privileges but not schema `CREATE`.

The setup procedure is documented in `docs/security/postgresql-role-and-permission-setup.md`.

## 11. Component responsibility matrix

| Capability | Next.js | NestJS | FastAPI | PostgreSQL / Storage |
|---|---|---|---|---|
| UI and dashboards | Owns | API support | — | — |
| Authentication presentation | Uses | Enforces/validates | Service identity | Identity data per final design |
| Tenant membership | Displays context | Authoritative enforcement | Receives verified context | Control plane |
| Tenant provisioning | Admin UI | Orchestrates | — | Creates tenant DB |
| Customer lifecycle | UI | Owns rules/API | Reads through approved contract | Tenant DB |
| Document metadata | UI | Owns lifecycle/API | Processing state by contract | Tenant DB |
| Binary document | Upload UI | Authorizes access | Processes | Object storage |
| AI extraction/evaluation | Displays results | Submits/status API | Owns AI execution | AI result persistence by contract |
| Database migrations | — | Coordinates | Only for Python-owned schema if approved | Migration history |
| Observability | Frontend telemetry | Application telemetry | AI telemetry | Metrics/logs |

## 12. Operational and failure boundaries

- A tenant DB outage should affect that tenant's operations, not automatically all tenants.
- Control-plane unavailability can affect tenant resolution and provisioning; use HA/backup and carefully bounded metadata caching.
- Queue outage should not silently lose accepted durable work.
- AI provider outage should be retried or surfaced as a failed/deferred job according to policy.
- Object-storage outage should not cause the system to mark a document as fully processed.
- A migration failure must be visible and must not silently activate an incompatible tenant.
- Do not route to another tenant or the control-plane database as a fallback.

## 13. Scalability evolution

### Stage 1 — Local development
- One local PostgreSQL cluster.
- One control-plane database.
- One or more tenant databases.
- Next.js, NestJS, FastAPI run locally.
- pgAdmin for administration.
- No unnecessary HA stack.

### Stage 2 — Initial production
- One or a small number of PostgreSQL clusters.
- Automated tenant provisioning and migrations.
- Private object storage.
- Durable asynchronous processing.
- Backups, monitoring, and secret management.
- Bounded connection management.

### Stage 3 — Growth
- More API/AI worker replicas.
- Connection pooling where benchmarks justify it.
- Tenant placement across multiple clusters.
- Per-tenant resource controls and noisy-neighbor monitoring.
- Analytics pipeline for cross-tenant reporting.

### Stage 4 — Selective service extraction
- Extract only modules with measured scaling, deployment, ownership, or isolation requirements.
- Keep tenant database routing behind stable interfaces.
- Define service-owned data and event contracts before extraction.

## 14. Decisions still open

- Identity provider, SSO/MFA, and token/session details.
- Queue/broker selection and delivery guarantees.
- FastAPI direct tenant DB access in the first release.
- Exact AI result persistence ownership.
- Prisma dynamic client lifecycle and pool implementation.
- PgBouncer need and pooling mode.
- Production secret manager.
- Object storage provider and isolation model.
- Backup retention, RPO/RTO, and disaster recovery.
- Cross-tenant analytics architecture.
- Production deployment topology and HA requirements.

## 15. Related documents

- `docs/architecture/HLD.md`
- `docs/architecture/LLD.md`
- `docs/architecture/adr/`
- `docs/security/postgresql-role-and-permission-setup.md`
