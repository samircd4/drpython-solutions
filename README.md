# 🐍 DrPython Solutions — Agency Platform

A full-stack software agency platform. Visitors browse a service marketplace, order with Stripe or brief a custom project. Clients track live projects, pay invoices and chat in real time. Sellers deliver work, and admins run everything from one command center.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Python 3.13, Django 6, Django REST Framework, Django Channels, uvicorn (ASGI), uv |
| Auth | SimpleJWT + TOTP 2FA + Google sign-in, server-side session tracking |
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS v4, framer-motion, lucide-react |
| UI components | shadcn/ui across the public site and the admin, seller and client dashboards (rollout in progress, see [ADR-0006](docs/adr/0006-adopt-shadcn-ui.md)) |
| Real-time | Channels + Redis (production) / in-memory (development) |
| Payments | Stripe Checkout + webhooks |
| Database | PostgreSQL 16 (Docker), SQLite fallback for host-only runs |
| API docs | drf-spectacular: Swagger `/docs/`, ReDoc `/redoc/` |
| Deployment | Docker Compose + Nginx + Let's Encrypt on a VPS |

## Quickstart

```bash
cp .env.example .env            # fill in values — see docs/14-configuration.md
docker compose up -d --build
docker compose exec drpython_backend uv run manage.py createsuperuser
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API docs (Swagger) | http://localhost:8000/docs/ |
| Django admin | http://localhost:8000/django-admin/ |

Without Docker:
```bash
cd backend  && uv sync && uv run manage.py migrate && uv run manage.py runserver
cd frontend && npm install --legacy-peer-deps && npm run dev
```

Full guide and troubleshooting: [docs/13-setup.md](docs/13-setup.md).

## Documentation

Start at **[docs/README.md](docs/README.md)**.

| Plan | Build | Run |
|---|---|---|
| [PRD](docs/01-prd.md) | [Features](docs/05-features.md) | [Setup](docs/13-setup.md) |
| [TRD](docs/02-trd.md) | [Design system](docs/06-design.md) | [Configuration](docs/14-configuration.md) |
| [Architecture](docs/03-architecture.md) | [Frontend](docs/07-frontend.md) | [Deployment](docs/15-deployment.md) |
| [Data model](docs/04-data-model.md) | [Backend](docs/08-backend.md) | [Testing](docs/16-testing.md) |
| [ADRs](docs/adr/0001-record-architecture-decisions.md) | [API reference](docs/09-api.md) | [Operations](docs/17-operations.md) |
| [Glossary](docs/glossary.md) | [Auth & security](docs/10-auth-security.md) | [Contributing](docs/18-contributing.md) |
| [Changelog](docs/CHANGELOG.md) | [Payments](docs/11-payments.md) · [Chat](docs/12-realtime-chat.md) | [User flows](docs/19-user-flows.md) |

## Production

| Service | URL |
|---|---|
| Frontend | https://drpythonsolutions.com |
| API | https://api.drpythonsolutions.com |

## Project rules

- Backend: `uv add <pkg>` and `uv run manage.py …`. Never use pip or bare `python manage.py`.
- Frontend: `npm install --legacy-peer-deps`. Read `frontend/node_modules/next/dist/docs/` before using Next.js APIs (v16 has breaking changes).
- UI: build with shadcn/ui primitives and the design tokens.

See [AGENTS.md](AGENTS.md) and [docs/18-contributing.md](docs/18-contributing.md).

---

*Built with love and Python by the DrPython Solutions team.*
