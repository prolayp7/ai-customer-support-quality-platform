# ADR-012: OpenTelemetry for Application Observability

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture and operations
- **Related ADRs:** ADR-004, ADR-009, ADR-011, ADR-013

## Context

The platform spans Next.js, NestJS, FastAPI, workers, PostgreSQL, Redis, and external providers. Debugging production issues requires correlating requests and jobs across service boundaries and understanding latency, errors, and resource utilization.

## Decision

Adopt **OpenTelemetry (OTel)** as the instrumentation standard for distributed traces, metrics, and logs correlation.

Use an OpenTelemetry Collector or compatible collection pipeline to route telemetry to selected backends. The specific storage/visualization stack (for example, Prometheus and Grafana for metrics, plus a trace backend) is a separate deployment decision.

## Alternatives considered

### Vendor-specific instrumentation only
Can be convenient but increases vendor coupling and makes cross-service consistency harder.

### Logs only
Insufficient for understanding distributed latency and service-to-service dependencies.

### OpenTelemetry
Provides vendor-neutral instrumentation conventions and broad ecosystem support.

## Consequences

### Positive
- Correlation across Next.js, NestJS, FastAPI, and workers.
- Portable instrumentation.
- Better visibility into latency, errors, and dependencies.

### Negative / trade-offs
- Requires collector, sampling, storage, and retention configuration.
- High-cardinality attributes can increase cost.
- Telemetry can leak sensitive data if not filtered.

## Implementation guidance

- Propagate W3C trace context across HTTP and messaging boundaries.
- Use consistent service names, environment attributes, and resource identity.
- Instrument inbound/outbound HTTP, database calls, queue processing, and external dependencies.
- Correlate logs with trace and request IDs.
- Do not use tenant IDs, user IDs, emails, phone numbers, prompts, transcripts, or document contents as metric labels.
- Apply redaction and allow-listing before exporting telemetry.
- Define sampling policies; retain sufficient error and high-latency traces.
- Set service-level indicators for API latency, error rate, queue age, and worker failure rate.

## Validation

- A trace can be followed from a web/API request through NestJS, FastAPI, and a worker where applicable.
- Trace context survives queue handoffs.
- Sensitive-data tests verify telemetry redaction.
- Dashboards and alerts are exercised during staging load tests.
