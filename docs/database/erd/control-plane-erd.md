# Control-Plane Database ERD

- **Database:** `ai_qa_platform_db`
- **PostgreSQL schema:** `app`
- **Architecture:** Shared control plane with a dedicated PostgreSQL database per tenant
- **Version:** Initial implementation baseline (v2)
- **Status:** Proposed ERD for review before Prisma schema and migrations
- **Last updated:** 2026-12-07

## 1. Purpose and scope

The control plane owns platform-wide identity mapping, tenant registration, tenant membership, tenant-scoped authorization metadata, database-cluster inventory, tenant database placement, provisioning orchestration, migration orchestration, platform administration, and platform audit records.

It does **not** store tenant business data such as customers, interactions, recordings, transcripts, documents, knowledge-base chunks, or AI evaluations. Those belong in each tenant's dedicated database.

The first implementation scope includes:
- Platform identity mapping and tenant registry.
- Tenant memberships and invitations.
- Tenant-level roles and permissions.
- Platform-level roles and permissions.
- Tenant domains.
- PostgreSQL cluster and tenant database placement registry.
- Provisioning jobs, steps, and step attempts.
- Tenant migration runs and attempts.
- Platform audit logs.

Subscription, billing, plan, and feature-entitlement tables are intentionally deferred. They can be added when the product's billing/entitlement scope is confirmed.

## 2. ERD

```mermaid
erDiagram
    PLATFORM_USERS ||--o{ TENANT_MEMBERSHIPS : joins
    TENANTS ||--o{ TENANT_MEMBERSHIPS : has
    PLATFORM_USERS ||--o{ TENANT_INVITATIONS : invites_or_receives
    TENANTS ||--o{ TENANT_INVITATIONS : invites_to
    TENANT_MEMBERSHIPS ||--o{ TENANT_MEMBERSHIP_ROLES : assigned
    TENANT_ROLES ||--o{ TENANT_MEMBERSHIP_ROLES : grants
    TENANT_ROLES ||--o{ TENANT_ROLE_PERMISSIONS : contains
    TENANT_PERMISSIONS ||--o{ TENANT_ROLE_PERMISSIONS : assigned
    TENANTS ||--o{ TENANT_ROLES : defines
    TENANTS ||--o{ TENANT_PERMISSIONS : defines
    TENANTS ||--o{ TENANT_DOMAINS : owns
    TENANTS ||--o{ TENANT_DATABASE_PLACEMENTS : placed
    DATABASE_CLUSTERS ||--o{ TENANT_DATABASE_PLACEMENTS : hosts
    TENANTS ||--o{ TENANT_PROVISIONING_JOBS : provisions
    TENANT_PROVISIONING_JOBS ||--o{ TENANT_PROVISIONING_STEPS : contains
    TENANT_PROVISIONING_STEPS ||--o{ TENANT_PROVISIONING_STEP_ATTEMPTS : attempts
    TENANTS ||--o{ TENANT_MIGRATION_RUNS : migrates
    TENANT_DATABASE_PLACEMENTS ||--o{ TENANT_MIGRATION_RUNS : targets
    TENANT_MIGRATION_RUNS ||--o{ TENANT_MIGRATION_ATTEMPTS : attempts
    PLATFORM_USERS ||--o{ PLATFORM_USER_ROLES : assigned
    PLATFORM_ROLES ||--o{ PLATFORM_USER_ROLES : grants
    PLATFORM_ROLES ||--o{ PLATFORM_ROLE_PERMISSIONS : contains
    PLATFORM_PERMISSIONS ||--o{ PLATFORM_ROLE_PERMISSIONS : assigned
    PLATFORM_USERS ||--o{ PLATFORM_AUDIT_LOGS : performs
    TENANTS ||--o{ PLATFORM_AUDIT_LOGS : context_for

    PLATFORM_USERS {
        uuid id PK
        string identity_issuer
        string identity_subject
        string email
        string display_name
        string status
        timestamptz created_at
        timestamptz updated_at
    }
    TENANTS {
        uuid id PK
        string name
        string slug UK
        string status
        string default_timezone
        string default_locale
        timestamptz created_at
        timestamptz updated_at
        timestamptz activated_at
        timestamptz suspended_at
        timestamptz deleted_at
    }
    TENANT_MEMBERSHIPS {
        uuid id PK
        uuid tenant_id FK
        uuid platform_user_id FK
        string status
        timestamptz joined_at
        timestamptz created_at
        timestamptz updated_at
    }
    TENANT_INVITATIONS {
        uuid id PK
        uuid tenant_id FK
        uuid invited_by_platform_user_id FK
        string email
        string token_hash UK
        string status
        timestamptz expires_at
        timestamptz accepted_at
        timestamptz created_at
    }
    TENANT_ROLES {
        uuid id PK
        uuid tenant_id FK
        string code
        string name
        boolean is_system
        timestamptz created_at
    }
    TENANT_PERMISSIONS {
        uuid id PK
        uuid tenant_id FK
        string code
        string description
    }
    TENANT_MEMBERSHIP_ROLES {
        uuid tenant_id PK, FK
        uuid membership_id PK, FK
        uuid role_id PK, FK
        timestamptz assigned_at
        uuid assigned_by_platform_user_id FK
    }
    TENANT_ROLE_PERMISSIONS {
        uuid tenant_id PK, FK
        uuid role_id PK, FK
        uuid permission_id PK, FK
    }
    TENANT_DOMAINS {
        uuid id PK
        uuid tenant_id FK
        string domain
        boolean is_primary
        string verification_status
        timestamptz verified_at
        timestamptz created_at
    }
    DATABASE_CLUSTERS {
        uuid id PK
        string name UK
        string environment
        string provider
        string region
        string endpoint_secret_reference
        string status
        int connection_budget
        timestamptz created_at
        timestamptz updated_at
    }
    TENANT_DATABASE_PLACEMENTS {
        uuid id PK
        uuid tenant_id FK
        uuid database_cluster_id FK
        string database_name
        string runtime_secret_reference
        string migration_secret_reference
        string status
        boolean is_current
        int placement_version
        timestamptz created_at
        timestamptz retired_at
    }
    TENANT_PROVISIONING_JOBS {
        uuid id PK
        uuid tenant_id FK
        string operation
        string status
        string idempotency_key
        int attempt_count
        uuid requested_by_platform_user_id FK
        timestamptz started_at
        timestamptz completed_at
        text last_error
        timestamptz created_at
        timestamptz updated_at
    }
    TENANT_PROVISIONING_STEPS {
        uuid id PK
        uuid provisioning_job_id FK
        string step_key
        string status
        jsonb input_metadata
        jsonb output_metadata
        timestamptz created_at
        timestamptz updated_at
    }
    TENANT_PROVISIONING_STEP_ATTEMPTS {
        uuid id PK
        uuid provisioning_step_id FK
        int attempt_number
        string status
        timestamptz started_at
        timestamptz completed_at
        text error_message
    }
    TENANT_MIGRATION_RUNS {
        uuid id PK
        uuid tenant_id FK
        uuid placement_id FK
        string migration_version
        string checksum
        string status
        uuid initiated_by_platform_user_id FK
        timestamptz created_at
    }
    TENANT_MIGRATION_ATTEMPTS {
        uuid id PK
        uuid migration_run_id FK
        int attempt_number
        string status
        timestamptz started_at
        timestamptz completed_at
        text error_message
    }
    PLATFORM_ROLES {
        uuid id PK
        string code UK
        string name
        string description
    }
    PLATFORM_PERMISSIONS {
        uuid id PK
        string code UK
        string description
    }
    PLATFORM_USER_ROLES {
        uuid platform_user_id PK, FK
        uuid platform_role_id PK, FK
        timestamptz assigned_at
        uuid assigned_by FK
    }
    PLATFORM_ROLE_PERMISSIONS {
        uuid platform_role_id PK, FK
        uuid platform_permission_id PK, FK
    }
    PLATFORM_AUDIT_LOGS {
        uuid id PK
        uuid actor_platform_user_id FK
        uuid tenant_id FK
        string action
        string resource_type
        string resource_id
        string outcome
        inet source_ip
        string correlation_id
        jsonb metadata
        timestamptz created_at
    }
```

## 3. Entity catalogue

### 3.1 Identity and tenant registry

| Table | Responsibility | Key rules |
|---|---|---|
| `platform_users` | Maps a person/service principal to a stable identity-provider identity | Unique `(identity_issuer, identity_subject)`; email is not the immutable identity key |
| `tenants` | Organization master record and lifecycle | Unique normalized `slug`; lifecycle status constrained |
| `tenant_memberships` | Links a platform user to a tenant | Unique `(tenant_id, platform_user_id)`; status controls membership access |
| `tenant_invitations` | Tracks pending and accepted invitations | Store token hash only; expiry and status required |

`platform_users` is an identity mapping, not necessarily a local password-authentication system. If an external identity provider is selected, use its stable issuer and subject identifiers. Do not store provider passwords.

A membership is the authorization relationship between a platform identity and a tenant. Tenant access must be validated against an active membership before tenant database resolution.

### 3.2 Tenant-scoped RBAC

| Table | Responsibility |
|---|---|
| `tenant_roles` | Roles defined within one tenant |
| `tenant_permissions` | Permission catalogue scoped to one tenant |
| `tenant_membership_roles` | Assigns one or more tenant roles to a membership |
| `tenant_role_permissions` | Maps tenant roles to permissions |

**Important integrity rule:** every membership, role, and permission assignment must belong to the same tenant. Include `tenant_id` in both junction tables and enforce composite foreign keys:

- `tenant_memberships UNIQUE (id, tenant_id)`
- `tenant_roles UNIQUE (id, tenant_id)`
- `tenant_permissions UNIQUE (id, tenant_id)`
- `tenant_membership_roles (membership_id, tenant_id)` → `tenant_memberships (id, tenant_id)`
- `tenant_membership_roles (role_id, tenant_id)` → `tenant_roles (id, tenant_id)`
- `tenant_role_permissions (role_id, tenant_id)` → `tenant_roles (id, tenant_id)`
- `tenant_role_permissions (permission_id, tenant_id)` → `tenant_permissions (id, tenant_id)`

This prevents accidental cross-tenant role/permission associations at the database level.

Tenant role codes should be unique within a tenant, not globally. Seed system roles per tenant as part of tenant provisioning. Platform-level roles must not be used as tenant roles.

### 3.3 Tenant domains

`tenant_domains` stores verified hostnames and custom domains.

Rules:
- Store normalized lowercase/IDNA domain values.
- Domain must be globally unique across tenants.
- Verification status must be explicit.
- At most one primary domain per tenant, enforced by a partial unique index.
- Do not route a tenant based solely on an unverified domain.

### 3.4 Database cluster and placement

| Table | Responsibility |
|---|---|
| `database_clusters` | Registry of approved PostgreSQL clusters |
| `tenant_database_placements` | Current and historical database location for each tenant |

`runtime_secret_reference` and `migration_secret_reference` are secret-manager references, never plaintext credentials or complete connection strings.

Placement rules:
- One current placement per tenant.
- Unique `(database_cluster_id, database_name)`.
- Increment `placement_version` when a tenant moves.
- Retain historical placements for audit, migration, and recovery.
- Tenant IDs remain stable when database placement changes.

### 3.5 Provisioning and migration orchestration

| Table | Responsibility |
|---|---|
| `tenant_provisioning_jobs` | Durable tenant lifecycle operation and idempotency |
| `tenant_provisioning_steps` | Named provisioning steps |
| `tenant_provisioning_step_attempts` | Each execution/retry of a step |
| `tenant_migration_runs` | One logical migration/version against a tenant placement |
| `tenant_migration_attempts` | Each execution/retry of a migration |

Suggested provisioning steps include:
1. Validate tenant request.
2. Select PostgreSQL cluster.
3. Create tenant database.
4. Create migration/runtime roles.
5. Store generated credentials in secret manager.
6. Set database owner and connection grants.
7. Create `app` schema and permissions.
8. Apply tenant migrations.
9. Verify runtime connectivity and grants.
10. Mark tenant active.

Provisioning must be idempotent. A retry inspects actual database/role/secret state and resumes safely. Do not blindly repeat destructive operations.

The tenant database's own migration history (for example, Prisma's migration history table) is authoritative for applied migrations. The control-plane migration tables orchestrate and report progress; they do not replace the tenant-local migration history.

### 3.6 Platform RBAC and audit

| Table | Responsibility |
|---|---|
| `platform_roles` | Platform-operator roles |
| `platform_permissions` | Platform-level capabilities |
| `platform_user_roles` | Assigns platform roles to users |
| `platform_role_permissions` | Maps platform roles to permissions |
| `platform_audit_logs` | Records privileged platform actions |

Platform roles are separate from tenant roles. Platform support access to tenant business data should require a separately authorized, audited support workflow; a platform role must not silently imply unrestricted tenant-data access.

Audit events can be platform-wide (`tenant_id IS NULL`) or tenant-contextual. Use a nullable actor for system-originated events and record a service identity in metadata or a dedicated actor field if needed.

## 4. Core constraints and indexes

The following PostgreSQL-specific constraints should be implemented in SQL migrations where Prisma schema syntax cannot fully express them.

```sql
-- One current placement per tenant.
CREATE UNIQUE INDEX uq_tenant_current_placement
ON app.tenant_database_placements (tenant_id)
WHERE is_current = TRUE;

-- A database name is unique within a PostgreSQL cluster.
CREATE UNIQUE INDEX uq_cluster_database_name
ON app.tenant_database_placements (database_cluster_id, database_name);

-- One primary domain per tenant.
CREATE UNIQUE INDEX uq_tenant_primary_domain
ON app.tenant_domains (tenant_id)
WHERE is_primary = TRUE;

-- Global domain uniqueness (normalized value should be stored).
CREATE UNIQUE INDEX uq_tenant_domain_normalized
ON app.tenant_domains (domain);

-- One membership per user per tenant.
CREATE UNIQUE INDEX uq_tenant_membership_user
ON app.tenant_memberships (tenant_id, platform_user_id);

-- One role code per tenant.
CREATE UNIQUE INDEX uq_tenant_role_code
ON app.tenant_roles (tenant_id, code);

-- One permission code per tenant.
CREATE UNIQUE INDEX uq_tenant_permission_code
ON app.tenant_permissions (tenant_id, code);

-- One provisioning step key per job.
CREATE UNIQUE INDEX uq_provisioning_job_step
ON app.tenant_provisioning_steps (provisioning_job_id, step_key);

-- One attempt number per step.
CREATE UNIQUE INDEX uq_provisioning_step_attempt
ON app.tenant_provisioning_step_attempts (provisioning_step_id, attempt_number);

-- One migration version record per placement.
CREATE UNIQUE INDEX uq_placement_migration_version
ON app.tenant_migration_runs (placement_id, migration_version);

-- One attempt number per migration run.
CREATE UNIQUE INDEX uq_migration_attempt_number
ON app.tenant_migration_attempts (migration_run_id, attempt_number);
```

Also:
- Index all foreign-key columns used for joins; PostgreSQL does not automatically index referencing columns.
- Add lookup indexes for tenant status, membership status, invitation status/expiry, provisioning status/created time, placement status, and audit timestamp.
- Use `timestamptz` for timestamps.
- Use `CHECK` constraints or a consistent enum strategy for statuses.
- Normalize email/domain values before uniqueness checks.
- Use UUID primary keys and explicit `ON DELETE` behavior.
- Avoid cascading deletion of audit/provisioning history.
- Consider time-based partitioning for audit logs only when volume justifies it.

## 5. Lifecycle and status recommendations

Suggested tenant states:

`PENDING → PROVISIONING → ACTIVE`

Additional states:
`SUSPENDED`, `PROVISIONING_FAILED`, `MIGRATING`, `DELETING`, `DELETED`.

Suggested membership states:
`INVITED`, `ACTIVE`, `SUSPENDED`, `REVOKED`.

Suggested invitation states:
`PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED`.

Suggested placement states:
`PROVISIONING`, `ACTIVE`, `MIGRATING`, `RETIRED`, `FAILED`.

Suggested job/step/attempt states:
`PENDING`, `RUNNING`, `SUCCEEDED`, `FAILED`, `RETRYING`, `CANCELLED`.

Use consistent status vocabularies and document allowed transitions in application code. A status column alone does not enforce a valid state machine.

## 6. Cross-database integrity boundary

There are no PostgreSQL foreign keys from the control-plane database into tenant databases.

The control plane stores:
- Stable tenant IDs.
- Global user identities.
- Membership and authorization metadata.
- Database cluster and placement metadata.
- Secret references.
- Provisioning and migration orchestration state.

Tenant databases store tenant business data. A tenant-local user profile may store `platform_user_id` as an external UUID reference, but it cannot have a cross-database FK to `platform_users`.

## 7. Security model

- `ai_qa_platform_app` is the normal control-plane runtime identity.
- `ai_qa_platform_migrator` is used only for controlled migrations.
- Provisioning requires a separate privileged capability, isolated from ordinary request handling. Do not grant `CREATEDB` or `CREATEROLE` to the normal runtime role.
- Tenant runtime credentials should not have access to the control-plane database unless explicitly required.
- Browser clients never receive database endpoints, names, usernames, passwords, or secret references.
- Secret references are not secrets themselves, but should still be protected as operational metadata.
- Tenant membership and permission checks occur before tenant database resolution.
- Audit platform role changes, membership changes, tenant suspension, placement changes, provisioning, migration, and support access.

## 8. Deferred scope

The following are intentionally excluded from the first migration set:
- `plans`
- `tenant_subscriptions`
- `features`
- `plan_features`
- `tenant_feature_overrides`
- Usage metering and billing events

Add these when pricing, billing, quotas, and entitlement behavior are defined. Keeping them out of the first migration reduces scope without blocking the tenant-isolation architecture.

## 9. Prisma implementation notes

- Use one Prisma schema and migration history for the control-plane database.
- Configure the PostgreSQL schema as `app` consistently.
- Use Prisma Migrate for schema evolution.
- Add partial unique indexes and composite-FK constraints through reviewed custom SQL migrations where needed.
- Do not let tenant migrations modify control-plane tables.
- Use the migration login for migrations and the runtime login for application queries.
- Keep credentials outside source control.
- Verify ownership and grants after migration using the existing security runbook.

## 10. Implementation checklist

- [ ] Confirm identity provider and identity key semantics.
- [ ] Confirm tenant membership/invitation lifecycle.
- [ ] Confirm tenant RBAC permission catalogue.
- [ ] Approve composite tenant-integrity constraints.
- [ ] Confirm platform-admin permission catalogue.
- [ ] Confirm database cluster metadata and secret-manager reference format.
- [ ] Confirm provisioning state machine and retry semantics.
- [ ] Confirm migration attempt and retention policy.
- [ ] Implement Prisma schema.
- [ ] Generate and review SQL migrations.
- [ ] Apply migrations using `ai_qa_platform_migrator`.
- [ ] Verify runtime grants using `ai_qa_platform_app`.
- [ ] Add integration tests for cross-tenant RBAC integrity and database placement uniqueness.

## 11. Status

This is the updated logical ERD for the initial control-plane implementation. It is not yet an executed database schema. After product and security review, translate it into Prisma models and reviewed SQL migrations.
