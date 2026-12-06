# ADR-005: REST as the Default Synchronous API Style

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-004, ADR-006, ADR-008, ADR-014

## Context

The platform has a web application, administration UI, NestJS core backend, and FastAPI AI backend. Most interactions are resource-oriented business operations and commands. The API should be easy to document, secure, version, test, and consume from multiple clients.

## Decision

Use **REST over HTTPS with JSON** as the default synchronous API style.

Use OpenAPI as the contract/documentation format. Define consistent conventions for pagination, filtering, sorting, validation errors, authentication, idempotency, and API versioning.

Use asynchronous jobs and status/result resources for long-running work rather than holding an HTTP request open for document processing or lengthy AI evaluation.

GraphQL may be introduced for a specific client-driven aggregation use case if measured REST complexity justifies it. It is not the default for the initial platform.

## Alternatives considered

### GraphQL
Flexible client-driven querying, but adds schema/resolver complexity, authorization complexity at field level, query-cost controls, and caching considerations.

### gRPC
Strong typed service-to-service contracts and efficient transport, but less convenient as the default browser-facing API and introduces additional tooling.

### REST
Broad tooling support, clear resource semantics, and straightforward HTTP infrastructure.

## Consequences

### Positive
- Familiar developer experience and strong tooling.
- OpenAPI documentation and generated clients.
- Straightforward integration with browsers and third-party systems.
- Clear separation between short synchronous requests and long-running jobs.

### Negative / trade-offs
- Multiple endpoints may be needed for complex screens.
- Over-fetching/under-fetching may occur and should be addressed with purpose-built endpoints or aggregation where justified.
- API consistency requires governance.

## Implementation guidance

- Use `/api/v1` versioning for externally consumed APIs unless a different versioning policy is documented.
- Use cursor pagination for large or frequently changing collections where appropriate.
- Validate request DTOs and enforce authorization at the backend.
- Use idempotency keys for retryable create/command operations where duplicate execution would be harmful.
- Standardize error response shape and correlation/request IDs.
- Publish OpenAPI specifications in CI.
- Do not expose internal service endpoints directly to public clients.
- Use streaming only for a clear use case, such as token streaming, and define cancellation and timeout behavior.

## Validation

- OpenAPI contract checks run in CI.
- API integration tests cover pagination, authorization, validation, idempotency, and error formats.
- Load tests cover representative read/write endpoints and long-running job submission/status polling.
