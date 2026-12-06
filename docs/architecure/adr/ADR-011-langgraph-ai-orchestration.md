# ADR-011: LangGraph for Stateful AI Workflow Orchestration

- **Status:** Proposed
- **Date:** 2026-12-06
- **Decision owners:** AI platform architecture
- **Related ADRs:** ADR-004, ADR-009, ADR-010, ADR-013

## Context

The platform's AI capabilities may involve multi-step workflows such as document ingestion, transcription, retrieval, quality evaluation, rubric-based scoring, evidence extraction, human review, and report generation.

These workflows may need state, branching, retries, checkpoints, human approval, and resumability. A simple sequence of model calls may be sufficient for early features, but more complex workflows need explicit orchestration.

## Decision

Use **LangGraph as the proposed orchestration framework** for stateful, multi-step AI workflows in the Python AI service.

Use ordinary Python functions and direct model/API calls for simple operations. Do not force every AI feature into a graph. Keep business authorization and tenant membership owned by NestJS.

## Alternatives considered

### Direct Python orchestration
Simple and lightweight for linear workflows, but can become difficult to manage when branching, retries, checkpoints, and human-in-the-loop steps accumulate.

### LangChain chains/agents
Provides useful integrations and abstractions, but LangGraph is preferred for explicit stateful workflow control where that capability is required.

### Custom workflow engine
Offers control but creates a substantial maintenance burden.

## Consequences

### Positive
- Explicit workflow state and transitions.
- Supports branching and human-in-the-loop patterns.
- Helps separate workflow orchestration from individual model/provider adapters.

### Negative / trade-offs
- Adds framework concepts and runtime complexity.
- Requires careful checkpoint, state, and version management.
- Does not itself solve tenant authorization, data governance, or model quality.

## Implementation guidance

- Keep graph nodes small, testable, and observable.
- Define typed state schemas and version workflow state.
- Propagate tenant ID, actor/system identity, correlation ID, and data classification.
- Enforce tenant authorization before loading documents or customer data.
- Use bounded retries, timeouts, cancellation, and explicit failure states.
- Treat model output as untrusted input; validate structured outputs against schemas.
- Keep provider-specific calls behind adapters.
- Record model name/version, prompt version, retrieval configuration, evaluation rubric version, and relevant token/cost metadata.
- Do not put secrets or unnecessary personal data in graph state or traces.
- Persist checkpoints only where resumability justifies the storage and privacy cost.

## Validation

- Unit-test nodes independently.
- Integration-test complete workflows with deterministic model/provider mocks.
- Test retries, cancellation, checkpoint recovery, and tenant boundaries.
- Evaluate output quality against versioned datasets and rubrics before changing prompts/models in production.
