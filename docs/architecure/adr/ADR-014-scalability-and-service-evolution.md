# ADR-014: Modular Monolith First, Extraction-Ready Services, and Tenant DB Placement

- **Status:** Proposed
- **Date:** 2026-12-06 (updated)
- **Related:** ADR-002, ADR-004, ADR-005, ADR-009, ADR-012

## Context
The platform has ambitious growth targets, but these do not automatically justify many microservices. Database-per-tenant independently creates a database fleet that must be provisioned, migrated, pooled, monitored, backed up, and restored.

## Decision
Use a modular monolith for core NestJS business capabilities, alongside the separately deployed FastAPI AI service (ADR-004). Use database-per-tenant (ADR-002). Keep database placement behind a tenant-aware routing/connection abstraction so a tenant can move between PostgreSQL clusters without changing domain code.

Extract more services only when measured scaling, reliability, security, deployment, or team-ownership needs justify the cost.

## Implementation guidance
- Organize NestJS by business capability/domain with explicit module APIs.
- Assign table and domain-event ownership.
- Keep control-plane DB access separate from tenant DB access.
- Implement a tenant DB resolver and bounded connection manager; do not scatter connection-string logic.
- Avoid unbounded pool-per-tenant designs.
- Track DB placement, schema version, health, and lifecycle state.
- Define provisioning, migration, backup, restore, move, and decommission workflows.
- Measure active connections, pool wait, query latency, queue lag, p95/p99, and tenant resource use before decomposing services.

## Triggers
Move a tenant to a dedicated PostgreSQL cluster when compliance, residency, isolation, maintenance, or noisy-neighbor requirements justify it. Extract an application service when it needs materially different scaling, release cadence, failure isolation, security boundary, or independent team ownership.

## Validation
Load-test tenant routing and pool behavior. Prove one tenant DB outage does not unnecessarily affect others. Rehearse moving a tenant between clusters without changing domain code.
