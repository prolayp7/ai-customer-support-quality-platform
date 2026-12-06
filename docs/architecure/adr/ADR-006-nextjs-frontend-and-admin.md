# ADR-006: Next.js for the Customer Application and Administration UI

- **Status:** Accepted
- **Date:** 2026-12-06
- **Decision owners:** Platform architecture
- **Related ADRs:** ADR-004, ADR-005, ADR-008

## Context

The platform needs a customer-facing application and administrative interfaces. The team has experience with React and Next.js and wants a shared frontend technology with routing, server rendering where useful, and a maintainable component system.

## Decision

Use **Next.js with TypeScript** for the web application and administration UI.

The Next.js application is responsible for presentation, client interaction, and selected backend-for-frontend (BFF) concerns. NestJS remains the authoritative backend for core business rules, tenant authorization, and persistent business operations. FastAPI remains the AI backend.

## Alternatives considered

### Separate React SPA and backend
Provides a clear frontend/backend split, but requires additional routing/build integration and may duplicate capabilities available in Next.js.

### Vue/Nuxt
A valid alternative, but the team has selected the React/Next.js ecosystem for this project.

### Next.js as the only backend
Can serve many application needs, but would blur the chosen NestJS business-service boundary and Python AI boundary.

## Consequences

### Positive
- One React-based application framework for customer and admin surfaces.
- TypeScript support and a mature ecosystem.
- Server rendering and server-side data access options.
- Shared design-system and component opportunities.

### Negative / trade-offs
- Server/client boundaries and caching behavior require discipline.
- The Next.js server must not become a second source of business rules.
- Frontend deployments must be coordinated with API compatibility.

## Implementation guidance

- Use TypeScript and a shared component/design system.
- Keep authentication and authorization enforcement on trusted backend services; hiding a UI control is not authorization.
- Do not put database credentials or privileged service secrets in browser bundles.
- Use server components for suitable read-oriented rendering and client components for interactive behavior.
- Keep API access behind typed clients/adapters rather than scattering raw fetch logic.
- Define separate customer and platform-admin authorization capabilities.
- Use secure cookie/session patterns and CSRF protections appropriate to the chosen auth flow.

## Validation

- E2E tests cover tenant switching, permissions, critical customer journeys, and admin workflows.
- Build checks detect accidental server-only secrets imported into client code.
- Accessibility, performance, and security checks are part of release quality gates.
