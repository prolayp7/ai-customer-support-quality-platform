# ADR-009: Redis and Background Job Processing

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-004, ADR-008, ADR-010, ADR-011, ADR-012

## Context

The platform will perform work that should not run inside a normal HTTP request: document ingestion, transcription, AI evaluation, bulk imports/exports, webhook handling, scheduled tasks, and report generation. These tasks need retries, timeouts, progress/status tracking, and tenant-aware execution.

Redis may also be useful for caching, rate limiting, and ephemeral coordination. A cache should not be treated as the durable system of record.

## Decision

Proposed baseline:

- Use Redis for cache, rate limiting, short-lived coordination, and job infrastructure where appropriate.
- Use a durable job queue for long-running and retryable tasks.
- Keep job payloads small; store large files in object storage and pass object references.
- Persist job lifecycle and business status in PostgreSQL where users need durable history.
- Every job must carry a validated tenant ID, actor/system identity, correlation ID, and idempotency strategy where relevant.
- Select the concrete queue technology after a small NestJS/Python interoperability proof of concept.

Potential implementation candidates include BullMQ for NestJS-centric queues and Celery/RQ or a shared broker-based approach for Python workers. Do not commit to two independent queue systems without a clear operational reason.

## Alternatives considered

### Synchronous HTTP processing
Simple for short tasks, but unsuitable for long-running work, retries, and large batches.

### Redis-only fire-and-forget
Easy to start, but risks losing business-critical work if durability and acknowledgement semantics are not correctly configured.

### Dedicated message broker
Can provide durable messaging and routing, but adds infrastructure and operational complexity.

## Consequences

### Positive
- API latency is decoupled from expensive processing.
- Workers can scale independently.
- Retry and failure handling become explicit.
- Job state can be exposed to the UI.

### Negative / trade-offs
- Eventual consistency becomes part of the user experience.
- Duplicate delivery and retries require idempotent handlers.
- Queue operations, dead-letter handling, and worker monitoring must be maintained.

## Implementation guidance

- Define task types, payload schemas, versioning, retry policies, timeouts, and dead-letter behavior.
- Use idempotency keys or deduplication for non-repeatable side effects.
- Never put document contents, secrets, or large binary payloads directly in queue messages.
- Establish tenant context inside each worker transaction; do not rely on context from the producer process.
- Separate high-cost AI queues from latency-sensitive operational jobs when workload evidence supports it.
- Apply per-tenant concurrency and rate limits to prevent noisy-neighbor behavior.
- Record job status, attempts, timestamps, and terminal error classification.
- Ensure shutdown drains or safely requeues in-flight work.

## Open questions before acceptance

- Which queue/broker will be shared across NestJS and Python?
- Which tasks require strict durability and which can be recomputed?
- What are the per-tenant concurrency and rate limits?
- What is the required retention period for job history?

## Validation

- Test worker crash, retry, duplicate delivery, timeout, and poison-message scenarios.
- Verify tenant isolation in workers.
- Load-test queue throughput and backlog recovery.
