# Operations Runbook

## 1. Service inventory

| Container | Port | Health check | Logs |
|---|---|---|---|
| `agency_frontend` | 3000 | `curl -I localhost:3000` → 200 | `docker compose logs -f drpython_frontend` |
| `agency_api` | 8000 | `curl -I localhost:8000/docs/` → 200 | `docker compose logs -f drpython_backend` |
| `agency_redis` | 6379 | `docker compose exec redis redis-cli ping` → `PONG` | `docker compose logs -f redis` |

> Gap: there is no dedicated `/healthz` endpoint. Add a lightweight view that checks the DB and Redis, and point uptime monitoring and the Docker `healthcheck` at it.

## 2. Everyday commands

```bash
docker compose ps
docker stats --no-stream
docker compose restart drpython_backend
docker compose exec drpython_backend uv run manage.py shell
docker compose exec drpython_backend uv run manage.py showmigrations
docker compose exec drpython_backend uv run manage.py check --deploy
```

## 3. Incident playbooks

| Symptom | Check | Fix |
|---|---|---|
| Site down (502 from Nginx) | `docker compose ps`, `sudo nginx -t` | `docker compose up -d`. Look in the container logs for the crash cause |
| API 500s | `docker compose logs --tail 200 drpython_backend` | Fix and redeploy, or roll back ([15-deployment.md §6](15-deployment.md#6-rollback)) |
| Login broken for everyone | Did `DJANGO_SECRET_KEY` change? Is the clock skewed? | Restore the key, or accept that users must log in again |
| Chat not live / messages only after refresh | Redis `ping`. Nginx `/ws/` upgrade headers. Browser WS status | Restart redis. Fix the proxy config |
| Payments not marked paid | Stripe Dashboard → Webhooks → delivery attempts. API logs for signature errors | Fix `STRIPE_WEBHOOK_SECRET`, resend the event from the dashboard, or have the client use **sync-stripe** |
| Disk full | `df -h`, `du -sh backend/media` | `docker system prune`, rotate logs, move media to object storage |
| Frontend talking to the wrong API | Network tab request host | Fix `NEXT_PUBLIC_API_BASE_URL` and **rebuild** the frontend |
| Spam in guest chat or comments | Admin inbox, blog comments | Delete in admin, run `prune_guest_chats`. Comment posts are throttled to 10/hour per IP; guest chat over WebSocket isn't yet |

Severity: **SEV1** for a site or payments outage (respond right away), **SEV2** for a major feature broken (same day), **SEV3** for a minor issue (next release). After a SEV1 or SEV2, write a short blameless postmortem: timeline, root cause, actions.

## 4. Backups & restore

**What to back up:** the PostgreSQL database (a `pg_dump` of the `db` container), `backend/media/`, and `.env` (encrypted, stored off-site). Keep the last SQLite file from before the move (`~/backups/db-pre-postgres-*.sqlite3`) until Postgres has run for a while.

```bash
#!/usr/bin/env bash
# backup.sh — daily
set -euo pipefail
TS=$(date +%F)
DEST=/backups/drpython/$TS
mkdir -p "$DEST"
cd /path/to/drpython-solutons
docker compose exec -T db pg_dump -U drpython --clean --if-exists drpython | gzip > "$DEST/db.sql.gz"   # consistent online dump
tar czf "$DEST/media.tgz" -C /path/to/drpython-solutons/backend media
find /backups/drpython -maxdepth 1 -mtime +14 -exec rm -rf {} +
# then sync /backups to off-site storage (S3, B2, rsync)
```
Use your `POSTGRES_USER` / `POSTGRES_DB` if you changed them from the default `drpython`. `--clean --if-exists` makes the dump drop and recreate tables, so it restores over an existing database.

**Restore**
```bash
docker compose stop drpython_backend
gunzip -c /backups/drpython/<date>/db.sql.gz | docker compose exec -T db psql -U drpython -d drpython -v ON_ERROR_STOP=1
tar xzf /backups/drpython/<date>/media.tgz -C backend
docker compose start drpython_backend
```
Test a restore into a scratch environment once a quarter.

## 5. Monitoring (recommended)

| Need | Option |
|---|---|
| Uptime | UptimeRobot or Better Stack on `/` and the API health URL, every 1 min |
| Errors | Sentry (`sentry-sdk[django]` through `uv add`, `@sentry/nextjs`) |
| Logs | `docker compose logs` now. Later ship them to Loki or Better Stack |
| Payments | Stripe Dashboard alerts for failed webhooks |
| Resources | `docker stats`, node-exporter + Grafana if needed |

## 6. Routine maintenance

| Frequency | Task |
|---|---|
| Daily | Backups (cron), `prune_guest_chats` |
| Weekly | Check failed webhook deliveries and error tracker |
| Monthly | `uv lock --upgrade` and `npm outdated` in a branch, then run tests. Check disk usage |
| Quarterly | Restore test. Rotate secrets if needed. Review `docs/` for drift |
