# PostgreSQL Database Roles, Users, and Permissions

- **Project:** AI Customer Support Quality Platform
- **Status:** Proposed implementation standard
- **Last updated:** 2026-12-07
- **Related architecture:** Database-per-tenant; PostgreSQL; NestJS control-plane API; FastAPI AI service

## 1. Purpose

This document defines the initial PostgreSQL role and permission model for the platform's database-per-tenant architecture.

The current local PostgreSQL setup contains:

| Database | Intended purpose |
|---|---|
| `ai_qa_platform_db` | Shared control-plane database |
| `ai_qa_tenant_01` | Dedicated business database for tenant 01 |

Both databases may currently reside in the same PostgreSQL cluster. A separate database is a logical database boundary; it is not, by itself, a separate PostgreSQL server or cluster.

This document describes the intended security configuration. It does not assert that roles or permissions have already been created. Verify the live PostgreSQL configuration before applying changes.

## 2. Security objectives

1. The application must not connect as PostgreSQL superuser (`postgres`).
2. Control-plane runtime credentials must not be reused for tenant databases.
3. Each tenant must have a tenant-scoped runtime database login.
4. Runtime roles must not own databases or schemas and must not have elevated privileges.
5. Schema migrations must use credentials separate from normal application runtime credentials.
6. Tenant database placement and credentials must be resolved only by trusted backend services.
7. Database passwords must not be committed to Git, stored in plaintext in the tenant registry, or exposed to the browser.
8. Permissions must be granted explicitly and reviewed periodically.

## 3. Recommended role model

Use separate migration and runtime identities for each database.

| Database | Migration/owner identity | Runtime identity |
|---|---|---|
| `ai_qa_platform_db` | `ai_qa_platform_migrator` | `ai_qa_platform_app` |
| `ai_qa_tenant_01` | `ai_qa_tenant_01_migrator` | `ai_qa_tenant_01_app` |
| Future tenant 02 | `ai_qa_tenant_02_migrator` | `ai_qa_tenant_02_app` |

### Runtime role

The runtime role is used by the deployed NestJS or FastAPI process that has an approved reason to access that database.

It should receive only the permissions required by that service. For a typical application schema, this may include:
- `CONNECT` on its assigned database.
- `USAGE` on the application schema.
- `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on approved application tables.
- `USAGE` and `SELECT` on required sequences.
- Appropriate default privileges for future tables/sequences created by the migration identity.

Do not grant `CREATE` on the database or schema to the runtime role. Do not grant superuser, `CREATEDB`, `CREATEROLE`, `REPLICATION`, or `BYPASSRLS`.

If a service only needs read access, create a separate read-only role instead of granting write access.

### Migration identity

The migration identity is used only by controlled deployment/migration jobs.

It may own the application database and schema, or be granted the specific DDL privileges required by the chosen migration model. It must not be used by normal HTTP request handlers or background business workers.

Protect migration credentials more strictly than runtime credentials. Use a separate secret and restrict which deployment process can retrieve it.

### PostgreSQL administrator

The PostgreSQL cluster administrator (often the local `postgres` role) is reserved for cluster administration and initial role/database provisioning. Never configure it in NestJS, FastAPI, Next.js, or a worker.

## 4. Provisioning SQL for the current local databases

Run administrative statements from pgAdmin Query Tool connected to the relevant PostgreSQL server as an administrator, or through `psql` as a sufficiently privileged role.

**Before running:** confirm that the role names do not already exist and inspect existing ownership and grants. The statements below are a proposed baseline for a new development setup; do not blindly apply them to a database that already contains application objects.

### 4.1 Create the control-plane roles

```sql
-- Migration identity. Keep its password in a secure secret store.
CREATE ROLE ai_qa_platform_migrator
    LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;

-- Runtime identity.
CREATE ROLE ai_qa_platform_app
    LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;
```

Set passwords interactively rather than embedding them in SQL files:

```text
-- In psql:
\password ai_qa_platform_migrator
\password ai_qa_platform_app
```

In pgAdmin, use the role properties UI to set passwords, or use a secure deployment/secret-management workflow. Do not save actual passwords in this document.

### 4.2 Create the tenant 01 roles

```sql
CREATE ROLE ai_qa_tenant_01_migrator
    LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;

CREATE ROLE ai_qa_tenant_01_app
    LOGIN
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;
```

Set their passwords separately and securely.

### 4.3 Assign database ownership

For a new database with no application schema objects, assign ownership to its migration identity:

```sql
ALTER DATABASE ai_qa_platform_db
    OWNER TO ai_qa_platform_migrator;

ALTER DATABASE ai_qa_tenant_01
    OWNER TO ai_qa_tenant_01_migrator;
```

If the databases already contain objects, changing database ownership does **not** automatically change ownership of every existing schema, table, sequence, function, or type. Inspect and migrate object ownership deliberately.

### 4.4 Restrict database connection privileges

PostgreSQL commonly grants `CONNECT` and `TEMPORARY` on databases to `PUBLIC` by default. For a private application database, revoke broad access and grant only the intended roles.

```sql
REVOKE ALL ON DATABASE ai_qa_platform_db FROM PUBLIC;
GRANT CONNECT ON DATABASE ai_qa_platform_db
    TO ai_qa_platform_migrator, ai_qa_platform_app;

REVOKE ALL ON DATABASE ai_qa_tenant_01 FROM PUBLIC;
GRANT CONNECT ON DATABASE ai_qa_tenant_01
    TO ai_qa_tenant_01_migrator, ai_qa_tenant_01_app;
```

If temporary tables are required, grant `TEMPORARY` explicitly to the relevant role rather than relying on `PUBLIC`.

Check whether other roles have been granted access independently. Revoking from `PUBLIC` does not remove explicit grants to other roles or privileges inherited through role membership.

## 5. Schema and object privileges

The following is an example for a new application schema named `app`. Choose and document the final schema name before creating application tables.

Connect to each database as its migration identity before applying the relevant schema statements.

### 5.1 Control-plane database

```sql
-- Run while connected to ai_qa_platform_db as
-- ai_qa_platform_migrator.

CREATE SCHEMA IF NOT EXISTS app
    AUTHORIZATION ai_qa_platform_migrator;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA app TO ai_qa_platform_app;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON ALL TABLES IN SCHEMA app
    TO ai_qa_platform_app;

GRANT USAGE, SELECT
    ON ALL SEQUENCES IN SCHEMA app
    TO ai_qa_platform_app;

-- Apply default privileges for future objects created by this
-- migration identity in the app schema.
ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_platform_migrator
    IN SCHEMA app
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES
    TO ai_qa_platform_app;

ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_platform_migrator
    IN SCHEMA app
    GRANT USAGE, SELECT ON SEQUENCES
    TO ai_qa_platform_app;
```

### 5.2 Tenant 01 database

Connect to `ai_qa_tenant_01` as `ai_qa_tenant_01_migrator`:

```sql
CREATE SCHEMA IF NOT EXISTS app
    AUTHORIZATION ai_qa_tenant_01_migrator;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA app TO ai_qa_tenant_01_app;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON ALL TABLES IN SCHEMA app
    TO ai_qa_tenant_01_app;

GRANT USAGE, SELECT
    ON ALL SEQUENCES IN SCHEMA app
    TO ai_qa_tenant_01_app;

ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_tenant_01_migrator
    IN SCHEMA app
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES
    TO ai_qa_tenant_01_app;

ALTER DEFAULT PRIVILEGES
    FOR ROLE ai_qa_tenant_01_migrator
    IN SCHEMA app
    GRANT USAGE, SELECT ON SEQUENCES
    TO ai_qa_tenant_01_app;
```

**Important:** Default privileges apply to objects created by the specified role. If migrations create objects after `SET ROLE` or under another owner, configure default privileges for the actual object-creating role. Functions, procedures, types, and other object classes may need their own explicit grants. Review generated migration SQL and test the effective privileges.

For a stricter production model, grant table-level permissions to the runtime service identity only for the tables it actually needs. The broad DML grants above are a starting point, not a substitute for least-privilege review.

## 6. Tenant database isolation rules

For the current setup:

- `ai_qa_platform_app` should connect only to `ai_qa_platform_db`.
- `ai_qa_tenant_01_app` should connect only to `ai_qa_tenant_01`.
- A tenant 01 runtime credential must not be able to connect to tenant 02 or tenant 03 databases.
- Do not grant tenant runtime roles membership in platform roles or other tenant roles.
- Do not put a universal unrestricted database credential in the application configuration.
- Do not allow clients to provide database names, hosts, usernames, passwords, or connection strings.
- Resolve tenant database placement from trusted control-plane metadata only after validating the user's tenant membership.

Database-per-tenant is the primary tenant-to-tenant data boundary. RLS is optional for additional row restrictions within one tenant database; see ADR-003.

## 7. Application configuration

Use separate environment variables or secret references for the control-plane connection and tenant database connection resolution.

Illustrative local development configuration:

```dotenv
# Control-plane connection. Use a local secret in an ignored .env file.
CONTROL_DATABASE_URL=postgresql://ai_qa_platform_app:<secret>@localhost:5432/ai_qa_platform_db

# Do not hardcode a tenant database URL in production application code.
# Tenant URLs are resolved server-side using tenant registry metadata
# and secret-manager references.
```

Do not:
- Commit `.env` files containing credentials.
- Put database credentials in Next.js `NEXT_PUBLIC_*` variables.
- Return database connection details from APIs.
- Log full connection strings or passwords.
- Store plaintext tenant database passwords in the control-plane registry.

Add local environment files to `.gitignore` and provide a `.env.example` containing placeholders only.

## 8. Verification checklist

After role creation and grants, verify the effective configuration.

### List roles

```sql
SELECT
    rolname,
    rolsuper,
    rolcreatedb,
    rolcreaterole,
    rolreplication,
    rolbypassrls
FROM pg_roles
WHERE rolname LIKE 'ai_qa_%'
ORDER BY rolname;
```

Expected: application and migration roles are not superusers and do not have `CREATEDB`, `CREATEROLE`, `REPLICATION`, or `BYPASSRLS`.

### Inspect database owners and connection privileges

```sql
SELECT
    d.datname,
    pg_get_userbyid(d.datdba) AS owner,
    d.datacl
FROM pg_database AS d
WHERE d.datname IN (
    'ai_qa_platform_db',
    'ai_qa_tenant_01'
)
ORDER BY d.datname;
```

### Test runtime access

Connect using `ai_qa_tenant_01_app` and verify it can connect to `ai_qa_tenant_01`.

Then attempt to connect to `ai_qa_platform_db` and confirm it is denied unless a deliberate grant exists.

Repeat in the opposite direction for the platform runtime role.

A connection test is stronger evidence than inspecting only the role list. Test using the actual credentials and connection path used by the application.

### Verify schema permissions

As each runtime role, verify:
- It can access the approved application schema.
- It can perform only the approved DML operations.
- It cannot create schemas or tables.
- It cannot alter or drop migration-owned objects.
- It cannot connect to another tenant database.

## 9. Operational controls

Before production:
- Store secrets in a secret manager and define rotation procedures.
- Restrict network access to PostgreSQL; do not expose port 5432 publicly without a deliberate, hardened design.
- Use TLS for remote database connections.
- Back up the control-plane database and tenant databases, and test restoration.
- Audit privileged role changes and database placement changes.
- Monitor failed logins, connection counts, pool wait time, and unusual access.
- Keep migration credentials out of normal application runtime.
- Document emergency/break-glass access and review it periodically.

## 10. Decisions still to finalize

This document establishes the initial role model, but the following must be confirmed before production:

1. Whether NestJS alone accesses the control-plane database or whether a dedicated control-plane service is introduced.
2. Whether FastAPI accesses tenant databases directly or obtains business data through NestJS contracts.
3. The final schema name (`app` is used in examples).
4. Whether runtime permissions are broad DML per service or narrowed per table.
5. The production secret manager and credential rotation mechanism.
6. Whether tenant databases use separate PostgreSQL roles per service (for example, API, AI worker, read-only reporting) rather than one runtime role per tenant.

## 11. Related project documentation

- `docs/architecture/adr/ADR-001-postgresql-primary-database.md`
- `docs/architecture/adr/ADR-002-database-per-tenant-multi-tenancy.md`
- `docs/architecture/adr/ADR-003-postgresql-row-level-security.md`
- `docs/architecture/adr/ADR-007-prisma-and-python-data-access.md`
- `docs/architecture/adr/ADR-008-authentication-and-authorization.md`
