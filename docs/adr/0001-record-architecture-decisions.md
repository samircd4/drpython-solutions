# ADR-0001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-11-30

## Context
Key technical choices (frameworks, auth, real-time, payments, UI) were made without a written record. New contributors and AI agents can't tell which choices are deliberate and which are accidental.

## Decision
We record significant decisions as short Architecture Decision Records in `docs/adr/`, numbered `NNNN-title.md`, with the sections: Status, Date, Context, Decision, Consequences, Alternatives considered. When a decision is replaced, the old ADR is marked "Superseded by ADR-XXXX". It is never deleted.

## Consequences
- Decisions can be reviewed in PRs like code.
- The ADRs 0002–0007 below record the choices already in place (as-built).

## Index
| ADR | Title | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-django-drf-backend.md) | Django + DRF backend | Accepted |
| [0003](0003-nextjs-app-router-frontend.md) | Next.js App Router frontend | Accepted |
| [0004](0004-channels-redis-realtime.md) | Django Channels + Redis for real-time | Accepted |
| [0005](0005-jwt-authentication.md) | SimpleJWT authentication with server-side session tracking | Accepted |
| [0006](0006-adopt-shadcn-ui.md) | Adopt shadcn/ui as the UI component standard | Accepted |
| [0007](0007-stripe-checkout.md) | Stripe Checkout for payments | Accepted |
| [0008](0008-tanstack-query.md) | TanStack Query for frontend server state | Accepted (pending) |
| [0009](0009-postgresql.md) | PostgreSQL as the database | Accepted (first build task) |
| [0010](0010-react-hook-form-zod.md) | react-hook-form + zod for forms | Accepted (pending) |
| [0011](0011-services-layer.md) | Business logic in a per-app `services.py` layer | Accepted |
| [0012](0012-public-design-system-v1.md) | Lock public design system v1 (paper + deep teal) | Accepted |
| [0013](0013-in-app-notifications.md) | In-app notifications fired from status changes, polled by the dashboard | Accepted |
| [0014](0014-client-seller-conversations.md) | Client↔seller conversations next to the support thread | Accepted |
