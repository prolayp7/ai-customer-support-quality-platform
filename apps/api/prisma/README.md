# Local NestJS Authentication — Control Plane Database Update

This package extends the existing AI QA Platform control-plane Prisma schema for authentication implemented inside NestJS with Passport.js and JWT.

## Files

- `schema.prisma` — complete updated control-plane schema, including the existing ERD models.
- `migrations/20261207120000_add_local_platform_auth/migration.sql` — additive SQL migration for the three authentication tables.
- `seed-auth-notes.md` — bootstrap identity and password guidance.

## New models

1. `PlatformUserCredential`: one-to-one with `PlatformUser`; stores only an Argon2id password hash and account lockout/password lifecycle fields.
2. `PlatformUserSession`: stores a hash of each opaque refresh token, token-family identifier, expiry, revocation, IP and user-agent metadata. Never store a raw refresh token.
3. `PlatformAuthEvent`: records successful/failed login, logout, refresh, password change/reset, lockout and related security events.

## Important design decisions

- `PlatformUser.identityIssuer` identifies this application's own identity namespace. Use one stable issuer per environment, such as `http://localhost:3000` locally and `https://api.example.com` in production. It must match the JWT `iss` claim.
- `PlatformUser.identitySubject` is a stable, opaque identifier for the user. Generate it once (UUID is suitable) and never change it when the user's email changes.
- Do not use email as the JWT subject. Use the immutable `PlatformUser.id` or the stable identity subject consistently.
- Passwords must be hashed with Argon2id in the NestJS service. Never store plaintext passwords.
- Refresh tokens should be cryptographically random opaque values. Store only a one-way hash; rotate on every refresh. If an already-rotated token is reused, revoke the entire token family and require re-authentication.
- Access JWTs should be short-lived. Validate at least `iss`, `sub`, `aud` (if configured), `exp`, and signing algorithm.
- Do not put password hashes, refresh tokens, or secrets in JWT claims or auth-event metadata.
- Apply rate limiting to login and refresh endpoints. Use generic login failure responses to avoid account enumeration.
- `PlatformAuthEvent` is append-oriented. Restrict ordinary runtime DB permissions from updating/deleting audit events where practical.

## NestJS authentication endpoints

The API exposes `POST /api/v1/authentication/login`,
`POST /api/v1/authentication/refresh`, `POST /api/v1/authentication/logout`,
and `GET /api/v1/authentication/me`. Access tokens are short-lived HS256 JWTs;
refresh tokens are opaque, stored only as SHA-256 hashes, and rotated on use.
Reusing a rotated refresh token revokes its active token family.

Set `JWT_ACCESS_SECRET` to at least 32 random bytes. Generate a value with
`openssl rand -base64 48`; do not commit it. The
`PLATFORM_ADMIN_IDENTITY_ISSUER` value must match the issuer used when seeding
platform users. Public sign-up and password recovery are intentionally not
provided; use the protected administrator bootstrap and tenant invitation
flows already present in the application.
Credentials are locked for 15 minutes after five failed attempts. Apply
network-level rate limiting at the API gateway or reverse proxy before
exposing these endpoints publicly.

## Apply migration

First ensure the existing migration history is healthy and the database is backed up. Copy the updated schema into `apps/api/prisma/schema.prisma`, and copy the new migration directory into `apps/api/prisma/migrations/`.

Then validate:

```bash
npx prisma format
npx prisma validate
```

Because this migration is supplied as reviewed SQL, apply it using the Prisma migration workflow after ensuring the migration directory is in place:

```bash
npx prisma migrate deploy
npx prisma generate
```

Do not run `prisma migrate dev` against production. Do not apply this SQL manually and then also run `migrate deploy`; that would make Prisma's migration history inconsistent.

If your local `prisma/migrations` already contains the initial control-plane migration, keep it. Add this new migration directory alongside it; do not replace your existing migration history.

## Verify

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'app'
  AND table_name IN (
    'platform_user_credentials',
    'platform_user_sessions',
    'platform_auth_events'
  )
ORDER BY table_name;
```
