# ADR-014: Modular Monolith First, with Extraction-Ready Service Boundaries

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-002, ADR-004, ADR-005, ADR-009, ADR-012

## Context

The platform has a meaningful scale target, but the initial product and team size do not automatically justify a large microservice estate. Premature distribution increases deployment, networking, observability, data consistency, and operational costs.

At the same time, the architecture should not make future scaling or service extraction unnecessarily difficult.

## Decision

Adopt a **modular-monolith-first approach for the core NestJS business backend**, alongside a separately deployed FastAPI AI service as already decided in ADR-004.

Organize core business capabilities into explicit modules with clear ownership and contracts. Extract a module into an independent service only when a measurable scaling, reliability, security, deployment, or team-ownership need justifies the cost.

## Alternatives considered

### Monolith with no internal boundaries
Fast to start but tends to create tight coupling and makes later extraction difficult.

### Full microservices from day one
Offers independent deployment and scaling, but creates distributed-systems overhead before service boundaries and operational needs are proven.

### Modular monolith plus selected independent services
Keeps core business operations simpler while preserving boundaries and allowing independently scaling workloads such as AI processing.

## Consequences

### Positive
- Lower initial operational complexity than a large microservice architecture.
- Clear module boundaries support maintainability.
- AI workloads can scale independently.
- Future extraction can be based on evidence rather than speculation.

### Negative / trade-offs
- Module boundaries require ongoing discipline.
- Shared database access can create coupling if modules write each other's tables.
- Extracting a module later still requires API/event contracts and data ownership changes.

## Implementation guidance

- Organize NestJS by business capability/domain, not only by technical layer.
- Keep module APIs explicit; avoid reaching into another module's internal repositories.
- Assign ownership of tables and domain events.
- Avoid cross-module transactions where possible; where unavoidable, document the invariant.
- Use asynchronous events/jobs for work that does not require an immediate transaction.
- Externalize configuration and secrets.
- Containerize services and make them stateless where practical.
- Add health checks, readiness checks, graceful shutdown, structured logs, and telemetry from the beginning.
- Measure CPU, memory, DB connections, queue lag, p95/p99 latency, error rates, and tenant-level resource usage before extracting services.
- Define service extraction criteria and an operational readiness checklist.

## Extraction triggers

Consider extracting a module when one or more of these are consistently true:
- It needs materially different scaling characteristics.
- Its release cadence or ownership differs from the core application.
- Failures must be isolated to protect critical business operations.
- It requires a distinct security or compliance boundary.
- Its resource consumption harms other workloads despite optimization.
- A team can own its API, deployment, on-call, and data lifecycle independently.

## Validation

- Module dependency rules are checked in CI where practical.
- Load tests identify bottlenecks before service decomposition.
- Failure tests confirm AI service or worker outages do not unnecessarily take down core business APIs.
- A service extraction proof of concept demonstrates that contracts and ownership boundaries are usable.
