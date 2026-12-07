# Control-plane seeding

This seeder is designed for the Prisma 7 control-plane schema in PostgreSQL schema `app`.

## What it seeds

- The platform permission catalogue.
- Four platform roles and their permission mappings:
  - `platform_super_admin`
  - `platform_operations`
  - `platform_support_agent`
  - `platform_security_auditor`
- One bootstrap platform administrator, identified by the external identity provider's immutable issuer + subject pair.
- Assignment of `platform_super_admin` to that bootstrap administrator.

It deliberately does **not** create tenants, tenant roles, tenant permissions, database clusters, database placements, connection credentials, or fake identity-provider records. Tenant RBAC is seeded by the tenant provisioning workflow. Cluster records require real environment-specific secret references and should be registered through controlled infrastructure configuration.

## 1. Install the TypeScript runner

From `apps/api`:

```bash
npm install -D tsx
```

## 2. Configure Prisma 7 seeding

In `prisma.config.ts`, ensure the migrations section contains:

```ts
migrations: {
  path: "prisma/migrations",
  seed: "tsx prisma/seed.ts",
},
```

## 3. Configure bootstrap administrator environment variables

Set these in the protected environment used to run the seed. Do not commit real values to `.env.example` or source control.

```env
DATABASE_URL="postgresql://MIGRATOR_USER:PASSWORD@HOST:5432/ai_qa_platform_db?schema=app"
PLATFORM_ADMIN_IDENTITY_ISSUER="https://YOUR-IDP-ISSUER"
PLATFORM_ADMIN_IDENTITY_SUBJECT="YOUR-IDP-IMMUTABLE-SUBJECT"
PLATFORM_ADMIN_EMAIL="admin@example.com"
PLATFORM_ADMIN_DISPLAY_NAME="Platform Administrator"
```

`PLATFORM_ADMIN_IDENTITY_SUBJECT` must be the stable subject identifier supplied by the chosen identity provider. Do not use an email address as the subject unless the provider explicitly guarantees it is immutable.

## 4. Run the seeder

From `apps/api`:

```bash
npx prisma db seed
```

The seed uses the connection configured by `DATABASE_URL`. Run it as a controlled bootstrap operation with a database identity permitted to insert/update the relevant control-plane records. Do not put the migrator connection string into the normal application runtime environment.

## 5. Verify in pgAdmin

```sql
SET search_path TO app;

SELECT code, description
FROM app.platform_permissions
ORDER BY code;

SELECT code, name
FROM app.platform_roles
ORDER BY code;

SELECT
    u.email,
    r.code AS role_code,
    pur.assigned_at
FROM app.platform_user_roles pur
JOIN app.platform_users u ON u.id = pur.platform_user_id
JOIN app.platform_roles r ON r.id = pur.platform_role_id
ORDER BY u.email, r.code;

SELECT
    r.code AS role_code,
    p.code AS permission_code
FROM app.platform_role_permissions rp
JOIN app.platform_roles r ON r.id = rp.platform_role_id
JOIN app.platform_permissions p ON p.id = rp.platform_permission_id
ORDER BY r.code, p.code;
```

## Idempotency and operational notes

- Running the seeder again does not duplicate permissions, roles, users, or role assignments.
- Existing permission descriptions and seeded role metadata are reconciled to the definitions in `seed.ts`.
- Permission mappings for the four seeded roles are replaced with the canonical mappings on each run. Do not manually customize those four roles' mappings unless you also change the seed definitions.
- The bootstrap administrator is matched by `(identity_issuer, identity_subject)`, not by email.
- This seeder does not create passwords or bypass the identity provider.
- Review the permission catalogue and role matrix with the product/security requirements before production use.
