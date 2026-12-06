# Control-Plane Database ERD

- **Database:** `ai_qa_platform_db`
- **Schema:** `app`
- **Architecture:** Shared control plane + dedicated PostgreSQL database per tenant
- **Status:** Proposed logical ERD — review before generating migrations
- **Last updated:** 2026-12-07
- **Related:** `docs/architecture/HLD.md`, `LLD.md`, `SYSTEM-ARCHITECTURE.md`

## 1. Purpose and ownership

The control-plane database stores platform-wide metadata required to identify organizations, authenticate platform identities, validate tenant membership, locate tenant databases, provision tenant environments, and administer platform-level entitlements.

It must not become the storage location for tenant business records such as customers, calls, transcripts, documents, or AI evaluation results.

**Database:** `ai_qa_platform_db`  
**Schema:** `app`  
**Schema owner/migration role:** `ai_qa_platform_migrator`  
**Runtime role:** `ai_qa_platform_app`

The control plane is shared by the platform. Protect it as a high-value security boundary.

## 2. ERD

```mermaid
erDiagram
    PLATFORM_USERS ||--o{ TENANT_MEMBERSHIPS : has
    TENANTS ||--o{ TENANT_MEMBERSHIPS : includes
    TENANT_MEMBERSHIPS ||--o{ TENANT_MEMBERSHIP_ROLES : assigned
    TENANT_ROLES ||--o{ TENANT_MEMBERSHIP_ROLES : grants
    TENANT_ROLES ||--o{ TENANT_ROLE_PERMISSIONS : contains
    TENANT_PERMISSIONS ||--o{ TENANT_ROLE_PERMISSIONS : assigned
    TENANTS ||--o{ TENANT_DOMAINS : owns
    TENANTS ||--o{ TENANT_DATABASE_PLACEMENTS : assigned
    DATABASE_CLUSTERS ||--o{ TENANT_DATABASE_PLACEMENTS : hosts
    TENANTS ||--o{ TENANT_PROVISIONING_JOBS : provisions
    TENANT_PROVISIONING_JOBS ||--o{ TENANT_PROVISIONING_STEPS : contains
    TENANTS ||--o{ TENANT_MIGRATION_RUNS : migrates
    TENANT_DATABASE_PLACEMENTS ||--o{ TENANT_MIGRATION_RUNS : targets
    PLANS ||--o{ TENANT_SUBSCRIPTIONS : selected_by
    TENANTS ||--o{ TENANT_SUBSCRIPTIONS : subscribes
    PLANS ||--o{ PLAN_FEATURES : includes
    FEATURES ||--o{ PLAN_FEATURES : available_in
    TENANTS ||--o{ TENANT_FEATURE_OVERRIDES : receives
    FEATURES ||--o{ TENANT_FEATURE_OVERRIDES : overridden_for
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
        timestamptz invited_at
        timestamptz joined_at
        timestamptz created_at
        timestamptz updated_at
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
        string code UK
        string description
    }

    TENANT_ROLE_PERMISSIONS {
        uuid tenant_role_id PK, FK
        uuid tenant_permission_id PK, FK
    }

    TENANT_MEMBERSHIP_ROLES {
        uuid tenant_membership_id PK, FK
        uuid tenant_role_id PK, FK
        timestamptz assigned_at
        uuid assigned_by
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
        string idempotency_key UK
        int attempt_count
        string requested_by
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
        int attempt_count
        jsonb input_metadata
        jsonb output_metadata
        text error_message
        timestamptz started_at
        timestamptz completed_at
    }

    TENANT_MIGRATION_RUNS {
        uuid id PK
        uuid tenant_id FK
        uuid placement_id FK
        string migration_version
        string checksum
        string status
        string initiated_by
        timestamptz started_at
        timestamptz completed_at
        text error_message
    }

    PLANS {
        uuid id PK
        string code UK
        string name
        string status
        int billing_interval_months
        timestamptz created_at
    }

    TENANT_SUBSCRIPTIONS {
        uuid id PK
        uuid tenant_id FK
        uuid plan_id FK
        string status
        timestamptz starts_at
        timestamptz ends_at
        string external_billing_reference
        timestamptz created_at
    }

    FEATURES {
        uuid id PK
        string code UK
        string name
        string description
        boolean is_active
    }

    PLAN_FEATURES {
        uuid plan_id PK, FK
        uuid feature_id PK, FK
        jsonb configuration
    }

    TENANT_FEATURE_OVERRIDES {
        uuid id PK
        uuid tenant_id FK
        uuid feature_id FK
        boolean enabled
        jsonb configuration
        timestamptz expires_at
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
        uuid assigned_by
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

## 3. Entity definitions and design notes

### 3.1 Identity and tenant registry

| Table | Responsibility | Important constraints |
|---|---|---|
| `platform_users` | Platform identity record mapped to an external identity provider or central identity system | Unique `(identity_issuer, identity_subject)`; normalized email index; do not store provider passwords |
| `tenants` | Organization master record and lifecycle | Unique `slug`; status constrained to an enumerated lifecycle |
| `tenant_memberships` | Associates a platform identity with an organization | Unique `(tenant_id, platform_user_id)`; membership status and invitation/join timestamps |
| `tenant_roles`, `tenant_permissions` | Tenant-level RBAC catalogue | Permission codes are stable; roles are scoped to one tenant |
| `tenant_membership_roles`, `tenant_role_permissions` | Assign roles to memberships and permissions to roles | Composite primary keys prevent duplicate assignments |
| `tenant_domains` | Verified tenant hostnames/custom domains | Unique normalized domain; one primary domain per tenant using a partial unique index |

**Identity note:** `platform_users` is an identity mapping, not a commitment to build password authentication. If an external IdP is selected, store its stable issuer/subject identifiers. Email is not a safe immutable identity key.

### 3.2 Tenant RBAC

Tenant roles are scoped to a tenant and are assigned to a tenant membership, not directly to a global user. This allows the same person to have different permissions in different organizations.

- `tenant_roles`: tenant-specific roles such as `tenant_admin`, `supervisor`, `qa_analyst`, and `agent`.
- `tenant_permissions`: stable permission catalogue such as `customer.read`, `interaction.evaluate`, and `rubric.manage`.
- `tenant_role_permissions`: many-to-many role/permission mapping.
- `tenant_membership_roles`: many-to-many membership/role mapping.

Enforce unique `(tenant_id, code)` on `tenant_roles`, unique `code` on `tenant_permissions`, and composite primary keys on both junction tables. A platform administrator role is separate and must not imply tenant business-data access.

### 3.3 Tenant database placement

| Table | Responsibility | Important constraints |
|---|---|---|
| `database_clusters` | Registry of approved PostgreSQL clusters/environments | Unique logical name; endpoint stored as a secret/config reference, not exposed through APIs |
| `tenant_database_placements` | Current and historical location of each tenant database | One current placement per tenant; unique database name within a cluster; placement version increments on move |

`runtime_secret_reference` and `migration_secret_reference` are references/keys in a secret manager. They are not passwords or complete connection strings.

A tenant has one current database placement in this initial model. Historical placements are retained for audit/migration/restore operations. Use a partial unique index such as:

```sql
CREATE UNIQUE INDEX uq_tenant_current_placement
ON app.tenant_database_placements (tenant_id)
WHERE is_current = TRUE;
```

Also enforce unique `(database_cluster_id, database_name)`.

### 3.4 Provisioning and migrations

| Table | Responsibility |
|---|---|
| `tenant_provisioning_jobs` | Durable lifecycle operation, idempotency, retries, and final outcome |
| `tenant_provisioning_steps` | Individual steps such as create database, create roles, set grants, migrate, verify |
| `tenant_migration_runs` | Central operational summary of migration execution against a placement |

The tenant database's own migration history remains authoritative for which migrations actually exist in that database. `tenant_migration_runs` is a control-plane orchestration/audit record, not a replacement for Prisma's migration history table.

Recommended unique constraints:
- `tenant_provisioning_jobs.idempotency_key` unique within the intended operation scope; if keys are tenant-scoped, use `(tenant_id, idempotency_key)`.
- `tenant_provisioning_steps`: unique `(provisioning_job_id, step_key)`.
- `tenant_migration_runs`: unique `(placement_id, migration_version)` for successful application, with retry attempts represented separately or in an execution-attempt table.

### 3.5 Subscription and feature entitlement

Subscription and plan tables are included because the HLD/LLD identify plans, subscriptions, and feature entitlements as potential platform capabilities. If billing is not part of the first release, these tables can be deferred rather than implemented prematurely.

- `plans`: product plan definitions.
- `features`: platform feature catalog.
- `plan_features`: feature configuration included in a plan.
- `tenant_subscriptions`: tenant's subscription history.
- `tenant_feature_overrides`: controlled per-tenant entitlement exceptions.

Do not use a feature flag as a substitute for authorization.

### 3.6 Platform administration and audit

Platform roles are distinct from tenant roles. A platform operator's ability to support a tenant must not automatically grant unrestricted access to that tenant's business data.

- `platform_roles` and `platform_permissions` define platform-level administrative capabilities.
- `platform_user_roles` and `platform_role_permissions` implement platform RBAC.
- `platform_audit_logs` records sensitive platform actions and tenant-context administrative operations.

A future tenant-local RBAC model belongs in each tenant database, not in the platform role tables.

## 4. Relationship and cardinality rules

1. One tenant has many memberships; each membership belongs to exactly one tenant and one platform user.
1a. A membership can have multiple tenant roles; each tenant role can be assigned to many memberships.
1b. A tenant role can contain multiple permissions; a permission can be included in multiple roles.
2. One tenant can have multiple verified domains, with at most one primary domain.
3. One tenant can have multiple historical database placements but only one current placement.
4. One database cluster can host many tenant database placements.
5. One tenant can have many provisioning jobs and migration runs.
6. One provisioning job has ordered/retryable step records.
7. One plan can be used by many subscriptions; one tenant can have subscription history.
8. Platform users can have multiple platform roles; platform roles can contain multiple permissions.
9. Audit records may have a tenant context, but platform-wide events can have `tenant_id = NULL`.

## 5. Indexing and integrity recommendations

- Use UUID primary keys for cross-service identifiers and stable references.
- Add `created_at`/`updated_at` consistently; use `timestamptz`.
- Normalize domains and email addresses before uniqueness checks.
- Index all foreign-key columns used for joins (PostgreSQL does not automatically index referencing columns).
- Add indexes for common lookup paths: `tenants.slug`, `tenant_memberships(platform_user_id, status)`, `tenant_memberships(tenant_id, status)`, `tenant_database_placements(tenant_id, is_current)`, provisioning status/created time.
- Use partial unique indexes for one current placement and one primary domain.
- Use check constraints or PostgreSQL enums for lifecycle/status fields; choose one consistent migration convention.
- Avoid storing plaintext passwords, API keys, or connection strings in JSON metadata.
- Keep provisioning step `input_metadata`/`output_metadata` free of secrets.

## 6. Cross-database relationship rule

There are no PostgreSQL foreign keys from the control-plane database into tenant databases. PostgreSQL foreign keys cannot enforce relationships across independent databases.

The control plane stores stable tenant IDs, placement metadata, and secret references. Tenant-local business rows do not need a tenant foreign key merely to establish isolation because the database itself is the tenant boundary.

## 7. Security and access pattern

- `ai_qa_platform_app` is the normal control-plane runtime role.
- `ai_qa_platform_migrator` is used only by controlled migrations.
- Tenant runtime roles cannot connect to the control-plane database unless explicitly granted.
- Tenant database connection resolution is server-side only.
- The browser never receives cluster endpoints, database names, usernames, passwords, or secret references.
- Provisioning uses a separate, tightly controlled administrative capability; do not give the normal runtime role `CREATEDB` or `CREATEROLE`.

## 8. Open decisions before implementation

1. Identity provider and whether user records are locally provisioned or JIT-created.
2. Whether tenant invitations are email-based and whether invitations need a separate `tenant_invitations` table.
3. Exact platform-admin roles and permission catalogue.
4. Whether billing/subscriptions are in the first release.
5. Whether feature entitlements need plan-level quotas and usage metering.
6. Whether tenant database placement supports one database per tenant only, or future multiple databases per tenant (for example, regional shards).
7. Whether provisioning attempts need a separate attempt-history table.
8. Retention and partitioning strategy for platform audit logs.

## 9. Implementation status

This is a proposed logical ERD. It has not been applied as SQL migrations. Validate it against product requirements, then create the Prisma control-plane schema and migrations.

The current local database role/permission setup is documented in `docs/security/postgresql-role-and-permission-setup.md`.
