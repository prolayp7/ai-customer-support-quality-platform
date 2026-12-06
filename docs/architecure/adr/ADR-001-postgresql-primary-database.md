# ADR-001: PostgreSQL as the Primary Relational Database Platform

- **Status:** Accepted
- **Date:** 2026-12-06
- **Related:** ADR-002, ADR-003, ADR-007, ADR-014

## Context
The platform stores relational business data: users, customers, interactions, evaluations, scorecards, workflows, integration metadata, and audit events. It needs transactions, constraints, indexing, and operational maturity.

## Decision
Use PostgreSQL as the primary relational database platform. Under ADR-002, PostgreSQL hosts a separate database for each tenant and a distinct control-plane database. Multiple tenant databases may initially reside on shared PostgreSQL clusters; selected tenants may later move to dedicated clusters.

Use relational tables for structured data and JSONB selectively for bounded, genuinely variable attributes.

## Alternatives
- MySQL: capable, but PostgreSQL is selected for its feature set, extensibility, JSONB, indexing, and optional RLS.
- MongoDB as primary store: not selected because core entities have relational constraints and transactional relationships.
- Multiple engines from day one: unnecessary operational complexity.

## Consequences
- Strong relational constraints and transaction support.
- Tenant-specific backup/restore and migration scope.
- Database fleet provisioning, monitoring, migration, and connection management must be automated.
- Cross-tenant analytics may require a separate warehouse or aggregation pipeline.

## Implementation
- Version migrations for control-plane and tenant database schemas.
- Define explicit keys, foreign keys, unique/check constraints.
- Use bounded connection pools and monitor connection saturation.
- Define backup, PITR, restore testing, and tenant-specific recovery.
- Validate capacity using representative tenant counts, data distribution, and concurrency.
