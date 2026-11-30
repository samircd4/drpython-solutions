# ADR-0002: Django + Django REST Framework backend

- **Status:** Accepted (as-built)
- **Date:** 2026-11-30

## Context
The agency is Python-first. The platform needs relational data (clients, projects, invoices), an admin fallback, auth, file uploads and a REST API for a separate frontend. `frontend/NEXT_STEPS.md` chose a dedicated Django service over Next.js API routes.

## Decision
Use Django 6 with DRF, split into domain apps (`users`, `services`, `projects`, `billing`, `chat`, `cms`, `leads`), with drf-spectacular for OpenAPI and uv for dependencies. The app is served through ASGI (uvicorn) so HTTP and WebSockets share one process.

## Consequences
- ✅ Batteries included: ORM, migrations, admin, auth, signals. The team already knows Python.
- ✅ The OpenAPI schema comes free at `/docs/`.
- ⚠️ Two deployables (frontend + API) and cross-origin concerns (CORS, cookies).
- ⚠️ Moving from SQLite to PostgreSQL is still needed for production scale.

## Alternatives considered
- **FastAPI**: faster async, but no admin, ORM or auth included.
- **Next.js API routes + Prisma**: one codebase, but weaker for the Python-heavy domain work.
