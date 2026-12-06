# ADR-004: NestJS for Core Business APIs and FastAPI for AI Workloads

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-005, ADR-007, ADR-008, ADR-009, ADR-011, ADR-012

## Context

The platform combines conventional SaaS business functionality with AI workloads. Core operations include users, organizations, access control, customers, integrations, billing-related workflows, configuration, and reporting. AI capabilities include document processing, model calls, evaluation pipelines, and multi-step AI workflows.

Using one language/runtime for every workload is possible, but the team has chosen TypeScript for the main application backend and Python for AI development.

## Decision

Use two backend applications with clear ownership:

- **NestJS** owns core business APIs, identity integration, tenant membership, authorization decisions, business rules, and transactional workflows.
- **FastAPI** owns AI-specific APIs and Python-native AI processing, including model orchestration, retrieval/evaluation pipelines, and AI workers.

Next.js is the frontend/BFF surface where appropriate, but it does not replace NestJS as the authoritative core business backend.

This is a service-boundary decision, not a mandate to create many microservices immediately.

## Alternatives considered

### NestJS for all backend and AI logic
Simplifies deployment and language consistency, but reduces access to the Python AI ecosystem and may make AI dependency/runtime management harder.

### FastAPI for all backend logic
Provides one Python backend, but does not align as well with the team's chosen TypeScript application architecture and shared frontend/backend type ecosystem.

### Many independent microservices immediately
Can isolate teams and scaling needs, but adds distributed-systems, deployment, tracing, networking, and data-consistency costs before the boundaries are proven.

## Consequences

### Positive
- Each runtime is used where it is strongest.
- AI dependencies can be isolated from core business dependencies.
- Core business APIs remain independent of model-provider changes.
- AI workloads can scale separately from request/response business APIs.

### Negative / trade-offs
- Two runtimes require separate build, test, deployment, security patching, and observability practices.
- Network calls introduce latency and partial-failure modes.
- Contracts and tenant identity must be propagated safely between services.

## Ownership rules

- NestJS is the system of record for core business entities and authorization decisions.
- FastAPI must not independently invent or elevate a user's tenant permissions.
- FastAPI receives a validated, scoped request context from a trusted service-to-service path.
- Avoid having both services write the same business tables without an explicit ownership contract.
- Prefer API/event contracts over direct cross-service table coupling.
- Keep AI provider credentials and model-specific configuration out of the browser.

## Validation

- Contract tests cover NestJS-to-FastAPI calls.
- Failure tests cover timeouts, retries, duplicate requests, and AI service unavailability.
- Tenant identity and authorization are verified end to end.
- Core business workflows remain usable when AI services are unavailable, where the feature permits graceful degradation.
