# ADR Integration Notes — Database-per-Tenant

## Required architecture updates
1. Add a control-plane database and tenant registry.
2. Define tenant database provisioning and lifecycle states.
3. Implement trusted tenant membership validation and database routing.
4. Build bounded tenant-aware connection pooling with idle eviction.
5. Track schema version and migration status per tenant database.
6. Define tenant-specific backup, restore, export, move, and deletion workflows.
7. Update HLD, LLD, ERDs, deployment diagrams, and threat model.

## Request path
Authenticate user → validate tenant membership → resolve tenant DB placement from control plane → obtain tenant-scoped connection → execute authorized operation → write audit metadata.

The browser must never provide a database URL, hostname, database name, credential, or arbitrary routing instruction.

## RLS clarification
RLS is no longer the primary tenant isolation mechanism. It is optional for intra-tenant row restrictions such as team, department, project, or sensitive-record visibility.

## Connection management
Do not create an unbounded pool for every tenant. Use bounded pools, idle eviction, reuse, and monitoring. Validate ORM/driver compatibility before adopting PgBouncer or transaction pooling.

## Service boundary
NestJS owns core business rules and authorization. FastAPI owns AI processing and orchestration. If FastAPI accesses tenant databases directly, it must use trusted tenant resolution and scoped service identity. Avoid dual-writes to the same business tables.

## Scale disclaimer
The planned organization/user/document/customer counts are targets, not guarantees. Test provisioning throughput, migration duration, connection limits, noisy-neighbor behavior, and recovery.
