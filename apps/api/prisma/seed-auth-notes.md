# Bootstrap administrator identity

For local development, choose one fixed issuer for the NestJS API:

```env
PLATFORM_ADMIN_IDENTITY_ISSUER="http://localhost:3000"
PLATFORM_ADMIN_IDENTITY_SUBJECT="GENERATE-ONE-STABLE-UUID"
PLATFORM_ADMIN_EMAIL="admin@example.com"
PLATFORM_ADMIN_DISPLAY_NAME="Platform Administrator"
```

Generate the subject once with:

```bash
uuidgen
```

Keep that UUID permanently for this administrator. Do not regenerate it each time the seeder runs.

For production, use the canonical HTTPS issuer, for example:

```env
PLATFORM_ADMIN_IDENTITY_ISSUER="https://api.example.com"
```

The exact value must match the JWT `iss` claim. If the application is deployed behind a reverse proxy, use the externally visible canonical issuer, not an internal container URL.

## Initial password

Do not put a plaintext password in the Prisma schema or SQL migration. The initial password should be set through a one-time, protected bootstrap flow that hashes it with Argon2id and creates the `PlatformUserCredential` row. The bootstrap flow should be disabled after the first administrator credential is created. Do not log the password or its hash.

The current original `seed.ts` only creates the platform user and role assignment; it does not yet create a password credential. Update the seeder/bootstrap workflow before expecting password login to work.
