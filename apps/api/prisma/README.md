# AI Customer Support Quality & Compliance Platform
# Prisma Control Plane Database

This directory contains the Prisma schema and migration history for the platform control plane.

The control plane is owned by the **NestJS Platform API**. It manages platform identities, tenant registration, database placement, tenant provisioning, schema-version tracking, resource usage, health monitoring, and platform-level audit/event records.

Tenant operational data is stored in each tenant's dedicated PostgreSQL database. The control plane stores tenant metadata and infrastructure references; it does not store tenant conversations, customer records, knowledge documents, embeddings, or AI evaluation payloads.

> **Current scope:** Platform Super Admin administration and tenant lifecycle management. Tenant-facing authentication, organization-level authorization workflows, and the tenant business/AI application modules can be implemented in later milestones.

---

## 1. Database architecture

### 1.1 Logical topology

- One shared **Platform PostgreSQL database** contains the control-plane schema.
- Each organization (tenant) receives its own **dedicated PostgreSQL database**.
- Tenant databases are initially hosted on one or more shared PostgreSQL clusters. A dedicated database does not imply a dedicated PostgreSQL server per tenant.
- Each tenant database contains two separately owned schemas:
  - `business` — owned by NestJS; operational customer-support data.
  - `ai` — owned by FastAPI; knowledge, RAG, evaluation, prompt, model, and regression data.

```mermaid
flowchart TB
    SA[Platform Super Admin]
    WEB[Next.js Platform Admin]
    API[NestJS Platform API]

    SA --> WEB --> API

    subgraph CONTROL["Platform PostgreSQL — Control Plane"]
      APP[(app schema)]
      APP --> USERS[Platform identity and roles]
      APP --> TENANTS[Tenants]
      APP --> PLACEMENTS[Database clusters and placements]
      APP --> PROVISION[Provisioning jobs and attempts]
      APP --> MIGRATIONS[Migration runs and attempts]
      APP --> OUTBOX[Transactional outbox]
      APP --> MONITOR[Schema versions, usage, health]
      APP --> AUDIT[Platform audit logs]
    end

    API --> APP

    subgraph CLUSTER1["Tenant PostgreSQL Cluster"]
      T1[(tenant_org_001)]
      T2[(tenant_org_002)]
      T1 --> T1B[business schema]
      T1 --> T1A[ai schema]
      T2 --> T2B[business schema]
      T2 --> T2A[ai schema]
    end

    API --> ROUTER[Tenant placement resolver]
    ROUTER --> T1
    ROUTER --> T2
```

### 1.2 Ownership boundaries

| Data domain | Database/schema | Owning service | ORM/migration tool |
|---|---|---|---|
| Platform users, credentials, sessions, platform roles | Platform DB, `app` | NestJS | Prisma |
| Tenants, memberships, invitations, tenant roles | Platform DB, `app` | NestJS | Prisma |
| Database clusters and tenant placements | Platform DB, `app` | NestJS | Prisma |
| Tenant provisioning and migration orchestration | Platform DB, `app` | NestJS | Prisma |
| Platform outbox, audit, usage and health history | Platform DB, `app` | NestJS | Prisma |
| Tenant customers, agents, conversations, messages and human reviews | Tenant DB, `business` | NestJS | Prisma (separate tenant schema/migration history) |
| Tenant knowledge, chunks, embeddings, AI evaluations, prompts and regression data | Tenant DB, `ai` | FastAPI | SQLAlchemy + Alembic |

Do not let FastAPI write to NestJS-owned control-plane or `business` tables. Do not let NestJS directly modify FastAPI-owned AI tables. Cross-service interactions use authenticated APIs/events and stable identifiers.

There are no PostgreSQL foreign keys across separate databases. Cross-database references are represented by stable UUIDs and validated by the owning service.

---

## 2. Prisma schema

- `schema.prisma` — complete Prisma model definition for the control-plane `app` schema.
- `prisma.config.ts` — Prisma 7 connection/configuration entry point (kept outside or alongside this directory according to the application setup).
- `migrations/` — append-only Prisma migration history.

The current schema defines **28 Prisma models**. The database's Prisma migration bookkeeping table (`_prisma_migrations`) is managed by Prisma and is not a Prisma model in `schema.prisma`.

All application models map to PostgreSQL schema `app`. The PostgreSQL database itself is configured by the environment-specific Prisma configuration; do not commit connection strings or credentials.

### 2.1 Model inventory

| Domain | Prisma models | Responsibility |
|---|---|---|
| Platform identity | `PlatformUser`, `PlatformUserCredential`, `PlatformUserSession`, `PlatformAuthEvent` | Platform identity, password credentials, refresh sessions and authentication audit events |
| Tenant registry and access foundation | `Tenant`, `TenantMembership`, `TenantInvitation`, `TenantRole`, `TenantPermission`, `TenantMembershipRole`, `TenantRolePermission`, `TenantDomain` | Tenant lifecycle, future tenant membership and role/permission administration, domain mapping |
| Database placement | `DatabaseCluster`, `TenantDatabasePlacement` | PostgreSQL cluster metadata and each tenant's database location/secret references |
| Tenant provisioning | `TenantProvisioningJob`, `TenantProvisioningStep`, `TenantProvisioningStepAttempt` | Durable provisioning workflow, individual steps and retry attempts |
| Tenant migrations | `TenantMigrationRun`, `TenantMigrationAttempt`, `TenantSchemaVersion` | Migration execution history, attempts and current installed schema-version snapshot |
| Platform authorization | `PlatformRole`, `PlatformPermission`, `PlatformUserRole`, `PlatformRolePermission` | Platform-level roles and permissions |
| Platform operations | `PlatformAuditLog`, `PlatformOutboxEvent`, `TenantResourceUsage`, `TenantHealthCheck` | Administrative audit, reliable event dispatch, usage snapshots and infrastructure health history |

### 2.2 Platform identity and authentication

The platform authentication models are:

1. `PlatformUser` — platform identity. `identityIssuer` and `identitySubject` form the stable identity namespace; do not use a mutable email address as the JWT subject.
2. `PlatformUserCredential` — one-to-one password credential record. Store only an Argon2id password hash, never a plaintext password.
3. `PlatformUserSession` — stores a one-way hash of each opaque refresh token, token-family identifier, expiry and revocation metadata. Never persist the raw refresh token.
4. `PlatformAuthEvent` — append-oriented security event history for successful/failed login, logout, refresh, password changes and lockouts.

Authentication security requirements:

- Hash passwords with Argon2id in NestJS.
- Generate cryptographically random opaque refresh tokens; store only a one-way hash.
- Rotate refresh tokens on every successful refresh.
- Reuse of an already-rotated refresh token should revoke the active token family and require re-authentication.
- Keep access JWTs short-lived and validate issuer, subject, expiration, and allowed signing algorithm (and audience when configured).
- Never put password hashes, refresh tokens, or secrets in JWT claims or authentication-event metadata.
- Rate-limit login and refresh endpoints and return generic credential failure responses to reduce account enumeration.
- Restrict ordinary runtime database permissions from updating/deleting authentication audit events where practical.

The initial product milestone uses a Platform Super Admin. Public Super Admin registration must not be exposed. Bootstrap the initial administrator through a controlled seed/bootstrap process.

### 2.3 Tenant and database placement

- `Tenant` is the canonical organization/tenant entity. Do not create a second `organizations` table for the same concept.
- `DatabaseCluster` stores non-secret metadata about PostgreSQL clusters.
- `TenantDatabasePlacement` maps a tenant to a database name on a cluster and stores secret references for runtime and migration credentials.
- Database passwords and private credentials must live in a secrets manager or protected deployment secret store. The registry stores references, not plaintext credentials.
- `TenantDatabasePlacement` supports placement versioning so a tenant can be moved to another database/cluster while retaining placement history.
- The application should resolve the active placement through a tenant database router. Business logic must not hard-code tenant database names or hosts.

Keep `tenant_id` on tenant-owned records inside tenant databases where it is useful for defense-in-depth, export, diagnostics, and future flexibility, even though the database itself is dedicated to one tenant.

---

## 3. The four operational models

The following models extend the existing provisioning, migration, placement, and tenant registry design. They do not replace the existing job/attempt tables.

### 3.1 `PlatformOutboxEvent` — `platform_outbox_events`

**Purpose:** Persist events in the same transaction as the platform state change that requires them to be published. A separate publisher dispatches committed events to the queue/event transport.

Typical event types:

- `tenant.created`
- `tenant.provisioning.requested`
- `tenant.database.created`
- `tenant.provisioning.completed`
- `tenant.provisioning.failed`
- `tenant.migration.completed`
- `tenant.suspended`

Important fields:

| Field | Purpose |
|---|---|
| `eventType`, `eventVersion` | Event name and payload contract version |
| `aggregateType`, `aggregateId` | Entity type and entity identifier associated with the event |
| `tenantId` | Optional tenant association; platform-wide events may be null |
| `idempotencyKey` | Prevents duplicate logical event creation |
| `payload`, `headers` | JSON event data and non-secret metadata |
| `status` | Dispatch lifecycle |
| `attempts`, `maxAttempts` | Retry tracking |
| `availableAt` | Earliest time the event can be claimed |
| `lockedAt`, `lockedBy` | Worker claim/lease metadata |
| `publishedAt` | Successful dispatch timestamp |
| `lastError` | Most recent dispatch failure |

Recommended status values: `PENDING`, `PROCESSING`, `PUBLISHED`, `FAILED`.

**Dispatch rules:**

- Insert the outbox event in the same database transaction as the related control-plane state change.
- A publisher claims due events in a short transaction, typically using PostgreSQL `FOR UPDATE SKIP LOCKED`, and records a worker/lease claim.
- Do not hold a database transaction open while making a network call to a message broker.
- Mark an event `PUBLISHED` only after the broker confirms acceptance.
- Retry transient failures with bounded exponential backoff and jitter; move exhausted events to `FAILED` for operator inspection/replay.
- Assume at-least-once delivery. Consumers must be idempotent and deduplicate using the event ID or a stable idempotency key.
- Keep secrets, credentials, raw tokens, and unnecessary personal data out of event payloads.
- The current Prisma model uses a globally unique nullable `idempotencyKey`. Producers should generate globally unique keys (include tenant and operation identity in the key for tenant-scoped work).

### 3.2 `TenantSchemaVersion` — `tenant_schema_versions`

**Purpose:** Store the current known installed schema version for each independently migrated component on a tenant database placement.

Example:

| Tenant | Placement | Component | Version | Status |
|---|---|---|---|---|
| Tenant A | placement 1 | `BUSINESS` | `1.0.0` | `CURRENT` |
| Tenant A | placement 1 | `AI` | `1.0.0` | `CURRENT` |
| Tenant B | placement 1 | `BUSINESS` | `1.1.0` | `CURRENT` |
| Tenant B | placement 1 | `AI` | `1.0.0` | `CURRENT` |

Important fields:

- `tenantId` and `placementId` identify the tenant and exact database placement.
- `component` identifies the independently migrated component (initially `BUSINESS` or `AI`).
- `schemaName` records the PostgreSQL schema name (initially `business` or `ai`).
- `version` and `checksum` identify the installed release/migration state.
- `status`, `appliedAt`, and `verifiedAt` describe application and verification state.

The unique key `(placementId, component)` makes this a **current-version snapshot**, not a migration history table.

`TenantMigrationRun` and `TenantMigrationAttempt` remain the authoritative execution history: they record which migration was attempted, when, by whom, and whether it succeeded. Update `TenantSchemaVersion` only after the relevant migration has completed and the resulting schema has been verified.

### 3.3 `TenantResourceUsage` — `tenant_resource_usage`

**Purpose:** Store periodic resource-usage measurements for a tenant database placement.

Example metric keys and units:

| Metric key | Example unit |
|---|---|
| `database_size` | `bytes` |
| `storage_used` | `bytes` |
| `conversation_count` | `count` |
| `document_count` | `count` |
| `embedding_count` | `count` |
| `ai_input_tokens` | `tokens` |
| `ai_output_tokens` | `tokens` |
| `estimated_ai_cost` | `USD` |

Important fields:

- `metricKey` identifies the metric.
- `dimensionKey` distinguishes multiple series for the same metric (for example, model/provider or storage class).
- `value` is a decimal measurement; `unit` defines its unit.
- `periodStart` and `periodEnd` define the measurement window.
- `measuredAt` records when the measurement was collected.
- `source` identifies the collecting subsystem.
- `dimensions` holds optional structured dimensions.

The unique key `(placementId, metricKey, dimensionKey, periodStart)` prevents duplicate snapshots for the same series and period. Use an upsert if a collector re-measures the same period.

**Collection guidance:**

- Prefer hourly or daily aggregated snapshots for most metrics.
- Do not write one control-plane usage row for every API request, message, token, or embedding operation. High-volume events should be aggregated in the owning service and periodically reported to the control plane.
- Define units and metric semantics consistently; do not mix bytes with MB or estimated cost with invoiced cost.
- Establish retention and archival policies before this table grows substantially. Consider time-based partitioning or moving older aggregates to cheaper storage only after measuring volume and query patterns.

### 3.4 `TenantHealthCheck` — `tenant_health_checks`

**Purpose:** Store historical health-check results for tenant infrastructure and schema components.

Example checks:

| Component | Check type | Example status |
|---|---|---|
| `DATABASE` | `CONNECTION` | `HEALTHY` |
| `DATABASE` | `QUERY_READINESS` | `HEALTHY` |
| `BUSINESS_SCHEMA` | `MIGRATION_VERSION` | `HEALTHY` |
| `AI_SCHEMA` | `MIGRATION_VERSION` | `HEALTHY` |
| `OBJECT_STORAGE` | `CONNECTIVITY` | `DEGRADED` |

Important fields:

- `component` and `checkType` identify what was checked.
- `status` records the result.
- `checkedAt` and `durationMs` record timing.
- `details` contains safe diagnostic metadata.
- `errorCode` and `errorMessage` capture a sanitized failure description.

Recommended status values: `HEALTHY`, `DEGRADED`, `UNHEALTHY`, `UNKNOWN`.

Do not store credentials, connection strings, raw SQL containing sensitive values, or customer content in `details` or error messages. Health checks should have timeouts and should avoid expensive queries.

This table is historical. A current health view should select the latest result per tenant/placement/component/check type or use a separate cache/read model if dashboard query volume requires it.

---

## 4. Existing workflow models and how they fit together

The new tables complement the existing workflow tables:

| Existing model | Responsibility | Not replaced by |
|---|---|---|
| `TenantProvisioningJob` | Overall tenant provisioning operation and status | `PlatformOutboxEvent` |
| `TenantProvisioningStep` | Named step within a provisioning job | `TenantSchemaVersion` |
| `TenantProvisioningStepAttempt` | Individual retry/execution attempt for a provisioning step | `TenantHealthCheck` |
| `TenantMigrationRun` | A migration version execution for a placement | `TenantSchemaVersion` |
| `TenantMigrationAttempt` | Individual attempt to execute a migration run | `TenantHealthCheck` |
| `TenantDatabasePlacement` | Tenant database location and placement version | `TenantResourceUsage` |

A typical tenant provisioning flow is:

```mermaid
flowchart TD
    A[Super Admin requests tenant creation] --> B[Transaction: create Tenant]
    B --> C[Create TenantProvisioningJob and steps]
    C --> D[Insert tenant.provisioning.requested outbox event]
    D --> E[Commit control-plane transaction]
    E --> F[Outbox publisher dispatches event]
    F --> G[Provisioning worker claims job]
    G --> H[Create tenant PostgreSQL database]
    H --> I[Create business and ai schemas]
    I --> J[Run NestJS Prisma migrations for business]
    J --> K[Run FastAPI Alembic migrations for ai]
    K --> L[Record TenantMigrationRun/Attempt results]
    L --> M[Upsert TenantSchemaVersion for BUSINESS and AI]
    M --> N[Run connectivity and schema health checks]
    N --> O{All required checks pass?}
    O -- Yes --> P[Mark tenant ACTIVE and job complete]
    O -- No --> Q[Keep tenant non-active; record failure and retry/recover]
```

Provisioning is a multi-step workflow, not one atomic PostgreSQL transaction: creating a database, applying migrations, initializing object storage, and publishing events cannot be committed as one transaction. Make every step idempotent, persist progress, use bounded retries, and provide recovery/compensation procedures. A tenant must not become `ACTIVE` until required provisioning and verification steps pass.

---

## 5. Status and constraint conventions

The Prisma models use `String` for status/component fields so the application can evolve without coupling every state change to a PostgreSQL enum migration. Enforce allowed values in application validation and, where appropriate, reviewed PostgreSQL `CHECK` constraints.

Suggested initial values:

| Field | Suggested values |
|---|---|
| Tenant status | `PENDING`, `PROVISIONING`, `ACTIVE`, `SUSPENDED`, `FAILED`, `DEPROVISIONING`, `DEPROVISIONED` |
| Placement status | `PROVISIONING`, `ACTIVE`, `MIGRATING`, `RETIRED`, `FAILED` |
| Outbox status | `PENDING`, `PROCESSING`, `PUBLISHED`, `FAILED` |
| Schema-version component | `BUSINESS`, `AI` |
| Schema-version status | `CURRENT`, `PENDING`, `FAILED`, `UNKNOWN` |
| Health-check status | `HEALTHY`, `DEGRADED`, `UNHEALTHY`, `UNKNOWN` |

Add reviewed SQL `CHECK` constraints for numeric invariants such as:

- outbox `event_version > 0`
- outbox `attempts >= 0`
- outbox `max_attempts > 0`
- resource usage `period_end > period_start`
- health-check `duration_ms IS NULL OR duration_ms >= 0`

Also review and test the intended uniqueness behavior for nullable idempotency keys, active tenant placements, and tenant placement/component schema versions.

---

## 6. Prisma migration workflow

### 6.1 Before changing the database

1. Confirm the target database and schema in the local environment.
2. Back up the Platform Database.
3. Check that the existing migration history is healthy.
4. Keep all previously applied migration directories. Never replace or rewrite an applied migration.
5. Review the current Prisma schema and migration SQL together.

### 6.2 Validate and format

Run commands from the NestJS API workspace, adjusting paths if the repository uses a different layout:

```bash
npx prisma format --schema=prisma/schema.prisma
npx prisma validate --schema=prisma/schema.prisma
```

If Prisma 7 configuration is used, make sure the command loads the intended `prisma.config.ts` and environment.

### 6.3 Create a migration in development

```bash
npx prisma migrate dev --create-only --name add_platform_outbox_and_tenant_monitoring
```

Inspect the generated SQL before applying it. Confirm it only adds the intended four tables, indexes, foreign keys, and constraints. Then apply it in the development database:

```bash
npx prisma migrate dev
npx prisma generate
```

Do not manually apply the same migration SQL and then run Prisma migration commands. That can desynchronize `_prisma_migrations`.

### 6.4 Deploy to a production-like environment

After committing the reviewed migration directory:

```bash
npx prisma migrate deploy
npx prisma generate
```

Use `migrate deploy` for staging/production deployment. Do not run `prisma migrate dev` against production.

If a migration is supplied as reviewed custom SQL, put it in the correct timestamped migration directory and let Prisma's migration workflow apply it. Do not apply it manually and then also run `migrate deploy`.

### 6.5 Tenant database migrations are separate

The Platform Database migration above changes only the control-plane `app` schema.

It does **not** automatically migrate each tenant database. Tenant provisioning/migration orchestration must separately:

- Run the NestJS-owned Prisma migration set against each tenant's `business` schema/database.
- Run the FastAPI-owned Alembic migration set against each tenant's `ai` schema/database.
- Record execution in `TenantMigrationRun` / `TenantMigrationAttempt`.
- Update `TenantSchemaVersion` after successful verification.

Do not point the control-plane Prisma migration command at tenant databases.

---

## 7. Verification queries

Run these against the Platform Database after the migration.

### 7.1 Confirm the four new tables

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'app'
  AND table_name IN (
    'platform_outbox_events',
    'tenant_schema_versions',
    'tenant_resource_usage',
    'tenant_health_checks'
  )
ORDER BY table_name;
```

Expected: four rows.

### 7.2 Inspect indexes

```sql
SELECT
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'app'
  AND tablename IN (
    'platform_outbox_events',
    'tenant_schema_versions',
    'tenant_resource_usage',
    'tenant_health_checks'
  )
ORDER BY tablename, indexname;
```

### 7.3 Inspect foreign keys

```sql
SELECT
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS referenced_table,
    ccu.column_name AS referenced_column,
    rc.delete_rule,
    rc.update_rule
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
 AND tc.constraint_schema = kcu.constraint_schema
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
 AND ccu.constraint_schema = tc.constraint_schema
JOIN information_schema.referential_constraints AS rc
  ON rc.constraint_name = tc.constraint_name
 AND rc.constraint_schema = tc.constraint_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'app'
  AND tc.table_name IN (
    'platform_outbox_events',
    'tenant_schema_versions',
    'tenant_resource_usage',
    'tenant_health_checks'
  )
ORDER BY tc.table_name, kcu.column_name;
```

### 7.4 Inspect current schema-version records

```sql
SELECT
    tenant_id,
    placement_id,
    component,
    schema_name,
    version,
    status,
    applied_at,
    verified_at
FROM app.tenant_schema_versions
ORDER BY tenant_id, component;
```

### 7.5 Inspect pending outbox events

```sql
SELECT
    id,
    event_type,
    aggregate_type,
    aggregate_id,
    status,
    attempts,
    available_at,
    created_at
FROM app.platform_outbox_events
WHERE status IN ('PENDING', 'PROCESSING', 'FAILED')
ORDER BY available_at, created_at;
```

---

## 8. Operational and security guidance

- Use separate least-privilege database roles for platform runtime access and migrations.
- The runtime role should not be a PostgreSQL superuser, database owner, or have `BYPASSRLS` unless a separately reviewed operational requirement demands it.
- Keep migration credentials separate from runtime credentials.
- Keep database passwords and signing secrets outside source control.
- Restrict access to health-check details, audit records, and provisioning diagnostics.
- Use TLS for database connections across hosts/networks.
- Set connection, statement, lock, and worker timeouts.
- Monitor PostgreSQL connection counts, pool wait time, database size, replication/backup health, failed provisioning jobs, outbox backlog, migration failures, and health-check trends.
- Establish backup retention and regularly test tenant database restore procedures.
- Apply retention/partitioning policies to high-growth tables such as outbox events, resource-usage snapshots, health checks, and audit events based on measured volume and compliance needs.

---

## 9. Current implementation milestone

The first platform milestone is complete when a Platform Super Admin can:

1. Authenticate through the NestJS Platform API.
2. Create a tenant record in the control-plane database.
3. Create a durable provisioning job and its steps.
4. Write a provisioning event transactionally to the outbox.
5. Provision a dedicated PostgreSQL database for the tenant.
6. Initialize the `business` and `ai` schemas.
7. Run the NestJS Prisma and FastAPI Alembic tenant migrations.
8. Record migration history and current schema versions.
9. Run and store tenant health checks.
10. Activate the tenant only after all required steps pass.

Resource usage collection and historical operational dashboards can be added after provisioning and health monitoring are reliable.

---

## 10. Related documentation

Keep architecture decisions and operational procedures in the repository documentation, for example:

- `docs/database/01-database-architecture.md`
- `docs/database/02-multi-tenancy-design.md`
- `docs/database/03-tenant-database-provisioning.md`
- `docs/database/04-database-migration-strategy.md`
- `docs/security/` — credential handling, service boundaries, authorization and audit controls.

Update this README whenever the Prisma models, ownership boundaries, migration workflow, or operational status conventions change.
