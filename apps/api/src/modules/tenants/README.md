# Tenant Management Module

The module exposes platform-administrator tenant operations over the control-plane Prisma database. It stores tenant metadata and provisioning state in the `app` schema; it does not store tenant business or AI data.

## Structure

- `tenants.controller.ts` — versioned HTTP routes and request metadata.
- `services/tenants.service.ts` — tenant updates and administrator-driven lifecycle transitions.
- `services/tenant-provisioning.service.ts` — creation and retry orchestration.
- `services/tenant-query.service.ts` — listing, provisioning, placement, and health reads.
- `repositories/tenants.repository.ts` — Prisma queries and transactional writes.
- `services/active-database-cluster-placement.strategy.ts` — environment and capacity-aware cluster selection.
- `guards/platform-super-admin.guard.ts` — checks the role supplied by the existing JWT strategy.
- `dto/`, `enums/`, and `interfaces/` — request validation and module contracts.

## Authorization

All routes require a valid access token and the `platform_super_admin` role. Authentication is provided by the existing `JwtAuthGuard` and `JwtStrategy`; the tenant module adds a role guard because the application did not previously have a Super Admin authorization guard. Other platform roles are denied.

## API

The application global prefix is `/api/v1`.

| Method  | Path                              | Behavior                                                                                                                        |
| ------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `POST`  | `/tenants`                        | Creates the tenant and queues initial provisioning; returns `202 Accepted`.                                                     |
| `GET`   | `/tenants`                        | Lists tenants with `page`, `limit`, `search`, `status`, `createdFrom`, `createdTo`, `sortBy`, and `sortOrder`.                  |
| `GET`   | `/tenants/:id`                    | Returns tenant metadata, domains, current placement summary, and latest job summary.                                            |
| `PATCH` | `/tenants/:id`                    | Updates name, timezone, or locale. Slugs are immutable after creation.                                                          |
| `PATCH` | `/tenants/:id/status`             | Suspends, reactivates, or marks an active/suspended tenant for deprovisioning.                                                  |
| `GET`   | `/tenants/:id/provisioning`       | Returns recent job and step states without raw internal errors.                                                                 |
| `POST`  | `/tenants/:id/provisioning/retry` | Schedules a retry for failed and pending steps of the latest failed job; returns `202 Accepted`.                                |
| `GET`   | `/tenants/:id/database`           | Returns current placement metadata and, before registration, the selected target cluster. Secret references are never returned. |
| `GET`   | `/tenants/:id/health`             | Returns the latest 100 health-check summaries.                                                                                  |

Tenant lists are paginated in the database and return `data` plus `meta` with page, limit, total, and totalPages. Tenant IDs are validated as UUIDs.

## Lifecycle and provisioning

Creation atomically persists the tenant, optional primary domain, a `PENDING` provisioning job, ten `PENDING` provisioning steps, a `tenant.provisioning.requested` outbox event, and a creation audit record. The tenant state becomes `PROVISIONING`, not `ACTIVE`. The initial steps are:

1. `CREATE_DATABASE`
2. `CREATE_DATABASE_ROLES`
3. `INITIALIZE_BUSINESS_SCHEMA`
4. `INITIALIZE_AI_SCHEMA`
5. `RUN_BUSINESS_MIGRATIONS`
6. `RUN_AI_MIGRATIONS`
7. `INITIALIZE_STORAGE`
8. `VALIDATE_DATABASE`
9. `REGISTER_DATABASE_PLACEMENT`
10. `ACTIVATE_TENANT`

No database, role, storage bucket, or credentials are provisioned by this module. A future worker must execute and verify the steps before setting the tenant to `ACTIVE`. Retries use a deterministic idempotency key based on the failed job and copy only failed or still-pending steps; successful steps are not rerun by this API.

Creation and retry use Prisma interactive transactions. Any failure while writing the tenant workflow, audit log, or outbox event aborts the transaction. Outbox events have a UUID event ID and a `tenant-provisioning:<job-id>` idempotency key; payloads contain identifiers and operation metadata only.

## Database placement

The placement strategy selects an `ACTIVE` cluster whose environment matches `PLATFORM_ENVIRONMENT` (falling back to `NODE_ENV`, then `development`). It locks active cluster rows while reserving capacity to avoid concurrent admission races. Current placements and in-flight job reservations are counted against `connectionBudget`; the `CREATE_DATABASE` step records only the selected cluster ID as internal metadata. No connection string or secret reference is accepted from a request or included in API responses.

The existing schema does not define a per-tenant connection allocation. Until such a policy exists, one tenant placement consumes one unit of the cluster's configured budget. Set `connectionBudget` as the maximum number of tenant placement slots this policy should admit.

## Status transitions

The status endpoint supports:

- `ACTIVE` → `SUSPENDED` or `DEPROVISIONING`
- `SUSPENDED` → `ACTIVE` or `DEPROVISIONING`

Each successful administrative transition is audited. Provisioning-only transitions are not exposed through this endpoint: retries move `FAILED` to `PROVISIONING`, and a future worker is responsible for `PROVISIONING` to `ACTIVE` or `FAILED`. Suspension does not delete tenant data or placement records. Marking a tenant `DEPROVISIONING` changes only its control-plane status; infrastructure cleanup is not implemented.

## Models

The module uses the existing `Tenant`, `TenantDomain`, `DatabaseCluster`, `TenantDatabasePlacement`, `TenantProvisioningJob`, `TenantProvisioningStep`, `PlatformAuditLog`, `PlatformOutboxEvent`, and `TenantHealthCheck` models. It does not add or modify Prisma models.

## Errors

- Invalid DTOs and UUIDs return `400`.
- Duplicate slug/domain and invalid lifecycle/retry operations return `409`.
- Unknown tenants return `404`.
- No eligible cluster returns `503`.
- Other database errors are not returned with SQL, connection details, or stack traces.

## Tests

Run focused module tests from `apps/api`:

```bash
npm test -- test/unit/tenants
npm run test:e2e -- test/e2e/tenants.e2e-spec.ts
```

The tenant authorization E2E suite uses the real JWT strategy and role guard with mocked control-plane dependencies; ordinary unit tests do not require a tenant PostgreSQL database.

## Extension points

- Implement a provisioning worker that consumes outbox events and updates job, step, placement, health, and tenant lifecycle state.
- Replace `TenantPlacementStrategy` with a placement policy that considers measured connection consumption and regional capacity.
- Add deprovisioning and migration workers without moving tenant data into the control-plane database.
