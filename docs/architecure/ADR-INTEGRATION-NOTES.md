# ADR Integration Notes

These ADRs are an initial architecture baseline for the AI Customer Support Quality Platform.

## Before implementation

1. Review every ADR marked **Proposed** and ratify, amend, or reject it.
2. Confirm identity provider, queue/broker, object-storage provider, and telemetry deployment choices.
3. Convert the Accepted decisions into HLD diagrams, LLD details, database schema rules, and CI checks.
4. Add a security threat model for tenant context propagation, RLS, privileged support access, document handling, and AI data retention.

## Important implementation warning: RLS and connection pooling

For every tenant-scoped transaction, set the tenant context transaction-locally and run all protected queries within that same transaction/connection. Do not use session-level tenant settings with pooled connections. The application database role must not have `BYPASSRLS`; table ownership and `FORCE ROW LEVEL SECURITY` must be considered explicitly.

## Important architecture boundary

NestJS owns core business rules and authorization. FastAPI owns AI processing and orchestration. Avoid dual-writes to the same business tables. Where AI processing needs business data, use an authorized internal API or a documented, narrowly scoped data-access contract.

## Scale disclaimer

The stated organization, user, document, and customer counts are planning targets. They are not a capacity guarantee. Validate with representative data distributions, realistic concurrency, long-running tests, and failure/recovery tests.
