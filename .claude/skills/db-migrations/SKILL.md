---
name: db-migrations
description: Create, review, and apply Django migrations safely in this project (uv, Docker, SQLite now → PostgreSQL), including data migrations and the SQLite-to-PostgreSQL move. Use for any models.py change, "makemigrations", "migrate", schema/data changes, or database switching.
---

# Database migrations

Commands always go through uv, inside the API container:
```bash
docker compose exec drpython_backend uv run manage.py makemigrations <app>
docker compose exec drpython_backend uv run manage.py migrate
docker compose exec drpython_backend uv run manage.py showmigrations <app>
docker compose exec drpython_backend uv run manage.py sqlmigrate <app> <number>   # review the SQL
docker compose exec drpython_backend uv run manage.py makemigrations --check --dry-run   # CI gate: must print "No changes detected"
```

## Rules
1. **One concern per migration.** Keep schema migrations and data migrations (`RunPython` with a reverse function) separate.
2. **Never edit an applied migration.** Write a new one.
3. **Postgres-safe:** a new non-null column needs a `default` or a three-step add (nullable → backfill → not null). Don't rely on SQLite's loose typing (string lengths, booleans). Add indexes for new foreign keys and filters you use often.
4. **Custom IDs:** models using `generate_custom_id` must not get a DB-level default for `id`.
5. **Money:** cents fields are `PositiveIntegerField`. Never `FloatField`.
6. **Before a destructive migration** (drop or rename a column or table, change a type): take a backup first ([docs/17 §4](../../../docs/17-operations.md#4-backups--restore)), and say so in the PR.
7. Review the generated file. Rename auto names to something meaningful if they're unclear (`0007_project_add_budget.py`).
8. Commit the migration together with the model change. Then `docs-sync` → docs/04.

## SQLite → PostgreSQL (one-time, first build task)
1. `uv add "psycopg[binary]" dj-database-url`.
2. `settings.py`: `DATABASES = {"default": dj_database_url.config(default=f"sqlite:///{BASE_DIR/'db.sqlite3'}", conn_max_age=600)}`.
3. `docker-compose.yml`: add a `postgres:16-alpine` service (named volume, `POSTGRES_*` env), have the API depend on it, and set `DATABASE_URL=postgres://…@db:5432/…` in `.env` and `.env.example`.
4. Move the data:
   ```bash
   # with DATABASE_URL unset (SQLite)
   docker compose exec drpython_backend uv run manage.py dumpdata --natural-foreign --natural-primary \
     -e contenttypes -e auth.permission -e admin.logentry -e sessions --indent 2 -o /app/data.json
   # set DATABASE_URL to Postgres, restart the API
   docker compose exec drpython_backend uv run manage.py migrate
   docker compose exec drpython_backend uv run manage.py loaddata /app/data.json
   ```
5. Check the row counts per table, log in, and open the admin pages. Keep `db.sqlite3` as a backup and don't delete it.
6. Update docs 03, 08, 14, 15 and 17 and the CHANGELOG. Mark ADR-0009 as implemented.
