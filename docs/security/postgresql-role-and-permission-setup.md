# PostgreSQL Role and Permission Setup

- **Project:** AI Customer Support Quality Platform
- **Document type:** Security implementation guide and setup record
- **Status:** Initial local setup in progress
- **Last updated:** 2026-12-07
- **Architecture:** PostgreSQL database-per-tenant
- **Related ADRs:** ADR-001, ADR-002, ADR-003, ADR-007, ADR-008

## 1. Purpose

This document records how PostgreSQL roles, database ownership, schema permissions, and default privileges are configured for the platform's database-per-tenant architecture.

It serves two purposes:

1. A repeatable manual setup procedure for the current local development environment.
2. A specification for the tenant-provisioning automation that will be implemented later.

**Important:** The SQL below is a setup procedure. The status section at the end distinguishes operations verified in pgAdmin from operations that are still pending. Do not assume a command has been executed merely because it appears in this document.

## 2. Current database layout

The current local PostgreSQL cluster contains:

| Database | Purpose |
|---|---|
| `ai_qa_platform_db` | Shared control-plane database |
| `ai_qa_tenant_01` | Dedicated database for tenant 01 |

Both databases currently reside in the same PostgreSQL cluster. Database-per-tenant means one PostgreSQL database per tenant; it does not require one PostgreSQL server or cluster per tenant.

Future tenants will receive their own databases, for example `ai_qa_tenant_02` and `ai_qa_tenant_03`.

## 3. Role naming convention

Create separate migration and runtime login roles for every database.

| Database | Migration role | Runtime role |
|---|---|---|
| `ai_qa_platform_db` | `ai_qa_platform_migrator` | `ai_qa_platform_app` |
| `ai_qa_tenant_01` | `ai_qa_tenant_01_migrator` | `ai_qa_tenant_01_app` |
| `ai_qa_tenant_02` | `ai_qa_tenant_02_migrator` | `ai_qa_tenant_02_app` |

### 3.1 Migration role

Used only by controlled schema migration/deployment processes. It owns the relevant application database/schema objects or receives the DDL privileges required by the chosen migration strategy.

It must not be used by normal HTTP request handlers or ordinary background business workers.

### 3.2 Runtime role

Used by application services for approved runtime operations. It should have only the privileges required by that service.

The baseline in this document grants DML (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) on the `app` schema. Before production, consider separate service-specific roles and narrower table-level grants where appropriate.

### 3.3 PostgreSQL administrator

The cluster administrator (often `postgres` in local development) is used for initial role/database administration. Never configure the superuser in Next.js, NestJS, FastAPI, or application workers.

## 4. Role security attributes

Create roles once per PostgreSQL cluster. PostgreSQL roles are cluster-wide, not database-local.

Run the following while connected to a maintenance database such as `postgres`, using an administrator:

```sql
CREATE ROLE ai_qa_platform_migrator
    WITH LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;

CREATE ROLE ai_qa_platform_app
    WITH LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;

CREATE ROLE ai_qa_tenant_01_migrator
    WITH LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;

CREATE ROLE ai_qa_tenant_01_app
    WITH LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;
```

If a role already exists, do not run `CREATE ROLE` again. Inspect it and, if appropriate, reconcile its attributes:

```sql
ALTER ROLE ai_qa_platform_migrator
    WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;

ALTER ROLE ai_qa_platform_app
    WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;

ALTER ROLE ai_qa_tenant_01_migrator
    WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;

ALTER ROLE ai_qa_tenant_01_app
    WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;
```

Set passwords separately using pgAdmin's Login/Group Roles properties (Definition tab) or a secure interactive mechanism such as `\password` in `psql`. Do not put real passwords in this document, source control, SQL history, or screenshots.

## 5. Control-plane database setup

Target database: `ai_qa_platform_db`

### 5.1 Assign database owner

Run as a PostgreSQL administrator, connected to any database in the same cluster:

```sql
ALTER DATABASE ai_qa_platform_db
    OWNER TO ai_qa_platform_migrator;
```

Changing database ownership does not automatically transfer ownership of pre-existing schemas, tables, sequences, functions, or other objects. Inspect existing objects before changing ownership in a database that already contains application data.

### 5.2 Configure database connection privileges

```sql
REVOKE ALL ON DATABASE ai_qa_platform_db FROM PUBLIC;

GRANT CONNECT ON DATABASE ai_qa_platform_db
    TO ai_qa_platform_migrator;

GRANT CONNECT ON DATABASE ai_qa_platform_db
    TO ai_qa_platform_app;
```

Revoking from `PUBLIC` does not remove privileges granted explicitly to other roles or inherited through role membership. Review the effective ACLs and remove any unintended grants separately.

### 5.3 Create the application schema

Connect Query Tool to `ai_qa_platform_db` as the migration role or an administrator acting on its behalf:

```sql
CREATE SCHEMA IF NOT EXISTS app
    AUTHORIZATION ai_qa_platform_migrator;
```

If `app` already exists, verify its owner. `CREATE SCHEMA IF NOT EXISTS` does not change the owner of an existing schema.

### 5.4 Configure runtime schema and object privileges

Run while connected to `ai_qa_platform_db`:

```sql
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA app
    TO ai_qa_platform_app;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON ALL TABLES IN SCHEMA app
    TO ai_qa_platform_app;

GRANT USAGE, SELECT
    ON ALL SEQUENCES IN SCHEMA app
    TO ai_qa_platform_app;
```

The table and sequence grants apply to objects that already exist at the time the statements are run.

### 5.5 Configure default privileges for future objects

Run as `ai_qa_platform_migrator` (or an administrator using `SET ROLE ai_qa_platform_migrator`) while connected to `ai_qa_platform_db`:

```sql
ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_platform_migrator
    IN SCHEMA app
    GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLES TO ai_qa_platform_app;

ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_platform_migrator
    IN SCHEMA app
    GRANT USAGE, SELECT
    ON SEQUENCES TO ai_qa_platform_app;
```

Default privileges apply only to future objects created by the specified role. Ensure migrations actually create objects as `ai_qa_platform_migrator`. If a different role creates objects, configure default privileges for that role too.

## 6. Tenant 01 database setup

Target database: `ai_qa_tenant_01`

Use tenant-specific roles. Never reuse the control-plane runtime role for tenant business data.

### 6.1 Assign database owner

Run as a PostgreSQL administrator:

```sql
ALTER DATABASE ai_qa_tenant_01
    OWNER TO ai_qa_tenant_01_migrator;
```

### 6.2 Configure database connection privileges

```sql
REVOKE ALL ON DATABASE ai_qa_tenant_01 FROM PUBLIC;

GRANT CONNECT ON DATABASE ai_qa_tenant_01
    TO ai_qa_tenant_01_migrator;

GRANT CONNECT ON DATABASE ai_qa_tenant_01
    TO ai_qa_tenant_01_app;
```

### 6.3 Create the application schema

Connect Query Tool to `ai_qa_tenant_01`:

```sql
CREATE SCHEMA IF NOT EXISTS app
    AUTHORIZATION ai_qa_tenant_01_migrator;
```

Verify ownership if the schema already exists.

### 6.4 Configure runtime schema and object privileges

```sql
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA app
    TO ai_qa_tenant_01_app;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON ALL TABLES IN SCHEMA app
    TO ai_qa_tenant_01_app;

GRANT USAGE, SELECT
    ON ALL SEQUENCES IN SCHEMA app
    TO ai_qa_tenant_01_app;
```

### 6.5 Configure default privileges

Run as `ai_qa_tenant_01_migrator` (or an administrator using `SET ROLE ai_qa_tenant_01_migrator`) while connected to `ai_qa_tenant_01`:

```sql
ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_tenant_01_migrator
    IN SCHEMA app
    GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLES TO ai_qa_tenant_01_app;

ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_tenant_01_migrator
    IN SCHEMA app
    GRANT USAGE, SELECT
    ON SEQUENCES TO ai_qa_tenant_01_app;
```

## 7. pgAdmin execution workflow

1. Create roles from the server's `postgres` maintenance database using Query Tool.
2. Set each role's password in Login/Group Roles → Properties → Definition.
3. Assign database ownership and database `CONNECT` privileges from an administrative connection.
4. Open Query Tool against the target database.
5. Create/verify the `app` schema and apply schema/object grants.
6. Apply default privileges as the migration role (or with `SET ROLE`).
7. Run the verification queries in the next section.
8. Record the actual completion status in the implementation checklist.

The database selector shown in pgAdmin's Query Tool matters: schema, table, sequence, and default-privilege statements apply to the database to which that Query Tool is connected.

## 8. Verification queries

### 8.1 Verify role attributes

Run against any database in the cluster:

```sql
SELECT
    rolname,
    rolcanlogin,
    rolsuper,
    rolcreatedb,
    rolcreaterole,
    rolreplication,
    rolbypassrls
FROM pg_roles
WHERE rolname IN (
    'ai_qa_platform_migrator',
    'ai_qa_platform_app',
    'ai_qa_tenant_01_migrator',
    'ai_qa_tenant_01_app'
)
ORDER BY rolname;
```

Expected for all four roles:
- `rolcanlogin = true`
- `rolsuper = false`
- `rolcreatedb = false`
- `rolcreaterole = false`
- `rolreplication = false`
- `rolbypassrls = false`

### 8.2 Verify database owner and ACL

```sql
SELECT
    datname,
    pg_get_userbyid(datdba) AS database_owner,
    datacl
FROM pg_database
WHERE datname IN ('ai_qa_platform_db', 'ai_qa_tenant_01')
ORDER BY datname;
```

### 8.3 Verify schema owner and runtime privileges

Run separately while connected to each target database, changing the role names as appropriate:

```sql
SELECT
    n.nspname AS schema_name,
    pg_get_userbyid(n.nspowner) AS schema_owner,
    has_schema_privilege('ai_qa_platform_app', n.oid, 'USAGE')
        AS app_usage,
    has_schema_privilege('ai_qa_platform_app', n.oid, 'CREATE')
        AS app_create
FROM pg_namespace AS n
WHERE n.nspname = 'app';
```

For the control-plane database, expected:
- `schema_owner = ai_qa_platform_migrator`
- `app_usage = true`
- `app_create = false`

For tenant 01, replace `ai_qa_platform_app` with `ai_qa_tenant_01_app` and expect owner `ai_qa_tenant_01_migrator`.

### 8.4 Verify effective cross-database access

Use actual login credentials to test connections:
- `ai_qa_platform_app` should connect to `ai_qa_platform_db`, but not tenant databases unless explicitly authorized.
- `ai_qa_tenant_01_app` should connect to `ai_qa_tenant_01`, but not the control-plane or another tenant database unless explicitly authorized.

A role privilege inspection alone is not a substitute for testing actual connections. PostgreSQL superusers and database owners have special capabilities, so use the intended runtime login for these tests.

## 9. Security rules for application code

- NestJS must never connect as PostgreSQL superuser.
- Use the control-plane runtime credential only for control-plane operations.
- Resolve tenant identity from authenticated user context and validated membership.
- Resolve tenant database placement from trusted server-side control-plane metadata.
- Never accept a database name, host, username, password, or connection string from a browser/client request.
- Do not expose database credentials in API responses or `NEXT_PUBLIC_*` environment variables.
- Store production credentials in a secret manager; store only secret references in the tenant registry.
- Keep migration credentials separate from runtime credentials.
- Do not grant runtime roles `CREATEDB`, `CREATEROLE`, `SUPERUSER`, `BYPASSRLS`, or schema `CREATE`.
- Audit privileged role, database-placement, and credential changes.
- Restrict PostgreSQL network access and use TLS for remote connections.

Database-per-tenant is the primary tenant-to-tenant isolation boundary. RLS is optional for additional row-level restrictions within an individual tenant database; see ADR-003.

## 10. Future provisioning automation requirements

The manual procedure above should later be automated by the NestJS tenant-provisioning workflow.

The automation should:
1. Validate and create a tenant registry record.
2. Select an approved PostgreSQL cluster.
3. Generate a unique database name.
4. Create the tenant database.
5. Create tenant-scoped migration and runtime roles.
6. Generate credentials and store them in a secret manager.
7. Assign database ownership and grant only required `CONNECT` privileges.
8. Create the `app` schema owned by the migration role.
9. Apply runtime schema/table/sequence grants and default privileges.
10. Run versioned tenant migrations.
11. Verify database connectivity, ownership, and permissions.
12. Mark the tenant active only after successful verification.
13. Record each step, retry safely, and handle partial failures.

Provisioning must be idempotent. A retry must inspect actual state and resume safely rather than blindly creating duplicate roles or databases.

Do not implement provisioning by concatenating untrusted tenant input into SQL identifiers. Validate and safely quote generated database and role identifiers using PostgreSQL-aware identifier handling.

## 11. Current implementation status

This status reflects the pgAdmin screenshots and execution results shared during the setup conversation. Re-check the live PostgreSQL instance before treating any item as complete.

| Task | Control plane | Tenant 01 |
|---|---|---|
| Database exists | Verified | Verified |
| Migration role exists | Verified | Verified |
| Runtime role exists | Verified | Verified |
| Role security attributes | Verified | Verified |
| Database owner assigned | Reported as executed in setup sequence; re-verify | Pending confirmation |
| PUBLIC database privileges revoked | Reported as executed in setup sequence; re-verify | Pending confirmation |
| Runtime/migrator CONNECT grants | Reported as executed in setup sequence; re-verify | Pending confirmation |
| `app` schema exists and owner verified | Verified by schema query | Pending confirmation |
| Runtime schema USAGE true / CREATE false | Verified | Pending confirmation |
| Existing table/sequence grants | Executed; no application tables existed yet | Pending confirmation |
| Default table/sequence privileges | Executed successfully | Pending confirmation |
| Actual runtime login connection test | Pending | Pending |
| Cross-database access denial test | Pending | Pending |

The control-plane schema verification returned:
- schema: `app`
- owner: `ai_qa_platform_migrator`
- runtime `USAGE`: `true`
- runtime `CREATE`: `false`

The control-plane default-privilege statements returned successfully in pgAdmin.

Tenant 01 role verification showed both roles with login enabled and all listed elevated attributes disabled. The remaining Tenant 01 ownership and permission steps must be verified after execution.

## 12. Related documentation

- `docs/architecture/adr/ADR-001-postgresql-primary-database.md`
- `docs/architecture/adr/ADR-002-database-per-tenant-multi-tenancy.md`
- `docs/architecture/adr/ADR-003-postgresql-row-level-security.md`
- `docs/architecture/adr/ADR-007-prisma-and-python-data-access.md`
- `docs/architecture/adr/ADR-008-authentication-and-authorization.md`
- `docs/security/postgresql-database-roles-and-permissions.md`
