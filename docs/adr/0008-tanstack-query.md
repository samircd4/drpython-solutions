# ADR-0008: TanStack Query for frontend server state

- **Status:** Accepted. Implementation pending (foundation phase)
- **Date:** 2026-11-30

## Context
Dashboards load data with custom hooks (`useProjectsData`, `useBillingData`, `useDashboard`, `useAdminDashboard`, …) built from `useEffect` and `useState`. Each one handles its own loading, error, refetch and staleness. Data shared between tabs is fetched again, and mutations refresh the screen by hand.

## Decision
Use **TanStack Query** (`@tanstack/react-query`) for all client-side server state:
- Transport stays the `api` object in `lib/api.js` (`request()` with token refresh).
- Query keys come only from a factory in `lib/query-keys.js`, and the audience is the first segment (`public`, `client`, `seller`, `admin`).
- Each domain's hooks live in `frontend/hooks/`. Mutations invalidate the narrowest keys they affect.
- WebSocket events update the cache directly.
- Public server components keep fetching on the server for SEO.

Conventions: `.claude/skills/data-fetching/SKILL.md`.

## Consequences
- ✅ Caching, deduplication, background refetch, retries and devtools.
- ✅ Less code in each hook. Loading and error states are consistent.
- ⚠️ A new dependency and a provider in `app/layout.jsx`.
- ⚠️ Existing hooks are migrated one at a time, so two patterns exist during the transition.

## Alternatives considered
- **SWR**: lighter, but weaker mutation and invalidation tools.
- **Keep custom hooks**: no new dependency, but the duplicated logic stays.
