# ADR-0009: PostgreSQL as the database

- **Status:** Implemented (2026-12-02). Production cutover: [15-deployment.md §7](../15-deployment.md#7-one-time-move-production-from-sqlite-to-postgresql)
- **Date:** 2026-11-30

## Context
`settings.py` hardcodes SQLite (`backend/db.sqlite3`), which is mounted into the API container. SQLite allows one writer at a time, doesn't work well with several uvicorn workers, and needs file-level backups. Its loose typing can hide bugs that PostgreSQL would catch.

## Decision
Move to **PostgreSQL 16** (a `postgres:16-alpine` Compose service with a named volume):
- `DATABASES` comes from `POSTGRES_HOST` + `POSTGRES_*` (Compose sets the host to `db`), or from `DATABASE_URL` through `dj-database-url` when set, falling back to SQLite for quick local runs.
- Driver: `psycopg[binary]`, added with `uv add`.
- Existing data moves over with `dumpdata` / `loaddata` (steps in `.claude/skills/db-migrations/SKILL.md`).
- Backups use `pg_dump` (docs/17).

## Notes from the move
- The local data moved with `dumpdata`/`loaddata` (212 objects); row counts matched for every model.
- Postgres caught a real bug SQLite had hidden: `CustomUser.otp_secret` was `max_length=16`, but `pyotp.random_base32()` makes 32 characters, so enabling 2FA would have failed. Widened to 64 (`users.0004_widen_otp_secret`).
- `DB_CONN_MAX_AGE` defaults to 0 because the API runs under ASGI.
- The `db` service has no published port; the password is only in `.env`. Compose only passes the plain variable through: a fallback message inside the variable and a connection URL with the password in it both tripped GitGuardian's generic-password detector.

## Consequences
- ✅ Concurrent writes, real constraints and types, room for full-text search, standard backups.
- ⚠️ One more container to run and back up.
- ⚠️ New migrations must be Postgres-safe (defaults for non-null columns, indexes).

## Alternatives considered
- **Stay on SQLite**: simplest, but a risk for production concurrency and data safety.
- **Managed Postgres (Neon, Supabase, RDS)**: less to operate, but costs money. Can be adopted later by changing `DATABASE_URL`.
