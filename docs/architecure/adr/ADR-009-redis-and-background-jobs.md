# ADR-009: Redis and Background Job Processing in a Database-per-Tenant Platform

- **Status:** Proposed
- **Date:** 2026-12-06 (updated)
- **Related:** ADR-002, ADR-004, ADR-008, ADR-010, ADR-011, ADR-012

## Context
Document ingestion, transcription, AI evaluation, imports/exports, webhooks, and reports run asynchronously. Workers must connect to the correct tenant DB, even after a queue delay or tenant lifecycle change.

## Decision
Use Redis for caching, rate limiting, short-lived coordination, and queue infrastructure where appropriate. Select the durable queue/broker after a NestJS/Python interoperability proof of concept.

Persist job state according to ownership:
- Platform/provisioning jobs in control plane.
- Tenant business jobs/results in that tenant's database.
- Queue messages contain identifiers and routing context, not large files, credentials, or arbitrary DB URLs.

Every tenant job carries validated tenant ID, actor/system identity, task type/version, correlation ID, and idempotency metadata. Workers re-resolve tenant placement from trusted control-plane metadata before processing.

## Implementation guidance
- Define versioned payloads, retry, timeout, cancellation, dead-letter, and idempotency policies.
- Keep payloads small; pass object-storage references.
- Verify tenant lifecycle state before execution.
- Establish a tenant-scoped DB session inside each worker task.
- Apply per-tenant concurrency/rate limits.
- Handle suspended, deleting, migrating, or restoring tenants explicitly.
- Test duplicate delivery and external side-effect idempotency.
- Drain or safely requeue work during shutdown.

## Open questions
- Shared queue/broker for NestJS and Python?
- Which jobs require durable delivery?
- How are jobs paused/rerouted during tenant DB maintenance?
- Per-tenant concurrency and retention limits?

## Validation
Test worker crashes, retries, duplicate delivery, poison messages, tenant DB outage, and cross-tenant routing. Load-test backlog recovery and tenant fairness.
