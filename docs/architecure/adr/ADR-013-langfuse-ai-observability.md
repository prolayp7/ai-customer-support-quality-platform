# ADR-013: Langfuse for LLM Tracing and Evaluation Observability

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** AI platform architecture
- **Related ADRs:** ADR-011, ADR-012

## Context

The platform's AI quality depends on prompts, model versions, retrieval configuration, evaluation rubrics, and workflow logic. Debugging an incorrect score or poor generated result requires visibility into model calls and the ability to compare versions against evaluation datasets.

General application telemetry does not provide all the AI-specific concepts needed for this work.

## Decision

Use **Langfuse as the proposed AI observability and evaluation platform** for LLM traces, prompt/version tracking, datasets, and evaluation workflows.

OpenTelemetry remains the general application observability standard (ADR-012). The two systems serve complementary purposes and should be correlated where supported.

## Alternatives considered

### Application logs and custom tables
Can capture events, but recreating prompt management, trace exploration, datasets, and evaluation tooling is costly.

### General-purpose tracing only
Useful for service performance, but may not provide AI-specific prompt and evaluation workflows.

### Langfuse
Provides AI-oriented tracing and evaluation capabilities, but introduces another system that must be secured and operated.

## Consequences

### Positive
- Better visibility into model calls and AI workflow behavior.
- Supports prompt/version comparison and evaluation datasets.
- Helps diagnose quality regressions and model/provider changes.

### Negative / trade-offs
- AI traces may contain sensitive content if not carefully configured.
- Adds operational and potential licensing/hosting considerations.
- Trace data is not the authoritative business record.

## Implementation guidance

- Decide whether Langfuse is self-hosted or managed based on data residency, security, and cost requirements.
- Redact or omit sensitive document, transcript, customer, and personal data by default.
- Use opaque tenant references only when needed for controlled analysis; do not expose tenant data across tenant boundaries in dashboards.
- Apply access controls and retention policies.
- Capture prompt version, model/provider, workflow version, latency, token usage, cost estimates, and evaluation metadata where safe.
- Keep final business evaluations and audit-relevant results in the platform's PostgreSQL data model, not solely in Langfuse.
- Correlate AI traces with OTel trace IDs where practical.

## Open questions before acceptance

- Self-hosted or managed deployment?
- Which trace fields are permitted under the platform's data classification policy?
- What retention and deletion rules apply to traces?
- How will tenant-scoped access to traces be enforced?

## Validation

- Sensitive-data redaction is tested.
- AI traces can be correlated with application traces.
- Prompt/model changes can be evaluated against a versioned dataset.
- Business records remain available if the observability platform is unavailable.
