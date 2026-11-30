# ADR-0009: PostgreSQL as the database

- **Status:** Accepted. Migration is the first build task
- **Date:** 2026-11-30

## Context
`settings.py` hardcodes SQLite (`backend/db.sqlite3`), which is mounted into the API container. SQLite allows one writer at a time, doesn't work well with several uvicorn workers, and needs file-level backups. Its loose typing can hide bugs that PostgreSQL would catch.

## Decision
Move to **PostgreSQL 16** (a `postgres:16-alpine` Compose service with a named volume):
- `DATABASES` is read from `DATABASE_URL` through `dj-database-url`, falling back to SQLite for quick local runs.
- Driver: `psycopg[binary]`, added with `uv add`.
- Existing data moves over with `dumpdata` / `loaddata` (steps in `.claude/skills/db-migrations/SKILL.md`).
- Backups use `pg_dump` (docs/17).

## Consequences
- ✅ Concurrent writes, real constraints and types, room for full-text search, standard backups.
- ⚠️ One more container to run and back up.
- ⚠️ New migrations must be Postgres-safe (defaults for non-null columns, indexes).

## Alternatives considered
- **Stay on SQLite**: simplest, but a risk for production concurrency and data safety.
- **Managed Postgres (Neon, Supabase, RDS)**: less to operate, but costs money. Can be adopted later by changing `DATABASE_URL`.
