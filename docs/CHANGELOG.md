# Changelog

All notable changes to this project are recorded here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- `docs/` documentation set: PRD, TRD, architecture, data model, features, design system, frontend, backend, API, security, payments, chat, setup, configuration, deployment, testing, operations, contributing, user flows, glossary and ADRs.
- shadcn/ui chosen as the UI component standard (ADR-0006). The setup and migration plan are documented, but it isn't installed yet.
- `backend/.dockerignore` and `frontend/.dockerignore`.
- Root `CLAUDE.md` (working rules, Definition of Done, skill map) and 11 project skills in `.claude/skills/`: shadcn-redesign, ui-review, fullstack-feature, data-fetching, forms, write-tests, security-check, db-migrations, deploy-release, git-workflow, docs-sync.
- ADR-0008 TanStack Query, ADR-0009 PostgreSQL, ADR-0010 react-hook-form + zod, ADR-0011 services layer.
- Decided build order: git init → PostgreSQL → frontend foundation → fix R1/R2 → redesign phases.

### Security
- `backend/config/settings.py`: removed the hardcoded `SECRET_KEY` fallback. A missing `DJANGO_SECRET_KEY` now raises `ImproperlyConfigured` unless `DJANGO_DEBUG=True`.
- `.env.example`: replaced real values (Django key, Stripe test secret, Google client ID) with placeholders.
- Monorepo started from a fresh single commit. The old backend history (with secrets, DB snapshots and client files) stays in the private archive repos.

### Changed (repo)
- Backend and frontend combined into one public repo, `samircd4/drpython-solutions`, on branch `master`. A root `.gitignore` excludes `.env`, `CREDENTIALS.md`, `backend/db.sqlite3`, `backend/media/`, `node_modules`, `.venv` and `.next`.

### Fixed
- Docs referred to a non-existent `apiFetch` helper. The real client is the `api` object in `frontend/lib/api.js` (wrapping the internal `request()`).

### Changed
- `backend/Dockerfile`: base image `python:3.12-slim` → `python:3.13-slim`, and `UV_PYTHON_DOWNLOADS=never` + `UV_PYTHON=python3.13`, to match `requires-python >= 3.13`.
- Root `README.md` cut down to an overview and quickstart. The detailed content moved into `docs/`.

### Known issues
- Guest checkout creates users with a hardcoded password (see `docs/10-auth-security.md`, R1).
- The `services` app has model changes without a migration.

## [1.0.0] — platform v1 (baseline)

- Public marketing site, service marketplace, portfolio, blog.
- Client dashboard (projects, billing, communications, vault, settings) and seller dashboard.
- Admin dashboard (projects, services, billing, clients, leads, communications, reviews, CMS).
- JWT auth, TOTP 2FA, Google sign-in, session management.
- Stripe Checkout + webhooks. Real-time chat over Django Channels.
- Docker Compose stack (frontend, API, Redis).
