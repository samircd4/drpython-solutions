# Deployment

## 1. Production topology

```mermaid
flowchart LR
    U[Users] -->|443| N[Nginx on the VPS<br/>TLS via Let's Encrypt]
    N -->|drpythonsolutions.com → :3000| FE[agency_frontend]
    N -->|api.drpythonsolutions.com → :8000<br/>incl. /ws/ upgrade| API[agency_api]
    API --> R[(agency_redis)]
    API --> DB[(agency_db<br/>PostgreSQL 16, volume pgdata)]
    API --> M[/backend/media/]
    S[Stripe] -->|webhook| N
```

| Domain | Target |
|---|---|
| `https://drpythonsolutions.com` (+ `www`) | Next.js container :3000 |
| `https://api.drpythonsolutions.com` | Django/uvicorn container :8000 |

Host: a Linux VPS running Docker Compose, Nginx and Certbot (from `usefull_command.md`). `frontend/nixpacks.toml` also allows a Nixpacks-based PaaS deploy of the frontend on its own (`node .next/standalone/server.js`).

## 2. Production environment

Set these in the VPS `.env` (see [14-configuration.md](14-configuration.md)):
```env
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=<64 random chars>
BACKEND_BASE_URL=https://api.drpythonsolutions.com
FRONTEND_BASE_URL=https://drpythonsolutions.com
NEXT_PUBLIC_API_BASE_URL=https://api.drpythonsolutions.com
REDIS_URL=redis://redis:6379/1
POSTGRES_PASSWORD=<32+ random chars>   # used by the db container and by Django
SESSION_COOKIE_SECURE=True
CSRF_COOKIE_SECURE=True
SECURE_HSTS_SECONDS=31536000
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
GOOGLE_CLIENT_ID=...
NEXT_PUBLIC_GOOGLE_CLIENT_ID=...
```

## 3. Nginx reference config

```nginx
# /etc/nginx/sites-available/drpython
map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    server_name drpythonsolutions.com www.drpythonsolutions.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    listen 443 ssl; # managed by Certbot
}

server {
    server_name api.drpythonsolutions.com;
    client_max_body_size 50M;                 # file uploads

    location /ws/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_read_timeout 3600s;
    }
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    listen 443 ssl; # managed by Certbot
}
```
TLS: `sudo certbot --nginx -d drpythonsolutions.com -d www.drpythonsolutions.com -d api.drpythonsolutions.com`. Renewal runs automatically. Test it with `sudo certbot renew --dry-run`.

## 4. Release procedure

```bash
ssh <vps>
cd /path/to/drpython-solutons
git pull origin master
docker compose up -d --build -V   # -V renews /app/.venv so new Python packages are used
docker compose exec drpython_backend uv run manage.py migrate
docker compose exec drpython_backend uv run manage.py collectstatic --noinput
sudo nginx -t && sudo systemctl reload nginx
```

**Pre-deploy checklist**
- [ ] CI is green (lint, tests, `npm run build`)
- [ ] Migrations are committed and reviewed. Back up the DB first if any migration is destructive
- [ ] New env vars are added to the VPS `.env` **and** to `.env.example`
- [ ] `NEXT_PUBLIC_*` changes → frontend rebuilt
- [ ] Stripe webhook events are unchanged, or the dashboard endpoint is updated

**Post-deploy verification**
- [ ] `curl -I https://drpythonsolutions.com` → 200
- [ ] `curl -I https://api.drpythonsolutions.com/docs/` → 200
- [ ] Log in as admin. The dashboard stats load
- [ ] Signed out, `curl -sI https://drpythonsolutions.com/admin` → 307 to `/admin/login?from=%2Fadmin` (the `/admin` guard reaches the API over the Docker network)
- [ ] Chat widget connects (WebSocket 101 in DevTools)
- [ ] `docker compose logs --tail 100 drpython_backend` shows no errors

## 5. Production hardening (to do before scaling)

| Item | Why | How |
|---|---|---|
| Remove `--reload` from the API CMD | File watching wastes CPU in production | Separate production CMD or a compose override: `uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --workers 2` |
| Don't bind-mount source in production | Immutable releases | Add a `docker-compose.prod.yml` override without the `./backend:/app` volume. Mount only `media/` and the DB as named volumes |
| Shared cache for rate limits | Throttle counters use Django's default per-process cache, so with `--workers 2` each worker counts separately (limits double) | Add `CACHES` with `django.core.cache.backends.redis.RedisCache` on the existing Redis |
| Don't publish Redis or ports 8000/3000 | Attack surface | Bind to `127.0.0.1:` in compose, or use the internal network only |
| Restart policies | Already `restart: always` | — |
| Static and media through Nginx | Takes load off Django | `location /media/ { alias …/backend/media/; }` (only for public media; see risk R9) |

## 6. Rollback

```bash
git log --oneline -5
git checkout <previous-good-sha>
docker compose up -d --build
# only if a migration must be reversed:
docker compose exec drpython_backend uv run manage.py migrate <app> <previous_migration>
```
Restore the DB from the latest backup if data was damaged ([17-operations.md](17-operations.md#4-backups--restore)).

## 7. One-time: move production from SQLite to PostgreSQL

Needed once, for the first release that contains the `db` service ([ADR-0009](adr/0009-postgresql.md)). Plan for 10–15 minutes during which the site is down or empty. Don't skip the dump: after step 4 the API runs on an empty Postgres until step 5 loads the data.

```bash
cd /path/to/drpython-solutons
# 0. Safe copy of the SQLite file (keep it until Postgres has run for a while)
mkdir -p ~/backups && cp -p backend/db.sqlite3 ~/backups/db-pre-postgres-$(date +%F).sqlite3

# 1. Stop the website so nothing new is written after the dump
docker compose stop drpython_frontend

# 2. Dump with the CURRENT (SQLite) code, before pulling, and save the row counts
COUNT='from django.apps import apps; [print(m._meta.label, m.objects.count()) for m in apps.get_models() if m._meta.app_label in ("users","billing","chat","cms","leads","projects","services")]'
docker compose exec -T drpython_backend uv run manage.py shell -c "$COUNT" > ~/backups/counts-sqlite.txt
docker compose exec -T drpython_backend uv run manage.py dumpdata --natural-foreign --natural-primary   -e contenttypes -e auth.permission -e admin.logentry -e sessions --indent 2 -o /app/data.json

# 3. New code + the database password (printf adds the newline .env may lack)
git pull origin master
grep -q '^POSTGRES_PASSWORD=.' .env || printf '\nPOSTGRES_PASSWORD=%s\n' "$(openssl rand -base64 32 | tr -d '/+=')" >> .env

# 4. Start Postgres and the API (the API container runs `migrate` on start).
#    Wait until those migrations are finished before loading data.
docker compose up -d --build -V db drpython_backend
until docker compose exec -T drpython_backend uv run manage.py migrate --check >/dev/null 2>&1; do sleep 5; done

# 5. Load the data
docker compose exec -T drpython_backend uv run manage.py loaddata /app/data.json

# 6. Compare the counts (no output = identical), then bring the website back
docker compose exec -T drpython_backend uv run manage.py shell -c "$COUNT" > ~/backups/counts-postgres.txt
diff ~/backups/counts-sqlite.txt ~/backups/counts-postgres.txt && echo "COUNTS MATCH"
docker compose up -d --build drpython_frontend
```

Only run the last line if step 6 prints `COUNTS MATCH`. If it doesn't, keep the website stopped and roll back (below). Then log in as admin and open leads, projects and billing. Keep `backend/data.json` and the SQLite copy off the server's public paths; delete `data.json` once you're happy, since it holds user data.

**If something goes wrong:** `git checkout <previous-sha>` and `docker compose up -d --build -V drpython_backend drpython_frontend`. The old code reads `backend/db.sqlite3`, which steps 1–5 never change, and ignores `POSTGRES_PASSWORD`. Stop the leftover database with `docker compose stop db` if it's still running.

## 8. Stripe in production

Register the webhook endpoint `https://api.drpythonsolutions.com/billing/stripe/webhook/` with `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`. See [11-payments.md](11-payments.md#6-production-setup).

## 9. Scheduled jobs (cron on the VPS)

```cron
# daily 03:00 — prune old guest chats
0 3 * * * cd /path/to/drpython-solutons && docker compose exec -T drpython_backend uv run manage.py prune_guest_chats --days 30
# daily 02:30 — DB + media backup (see 17-operations.md)
30 2 * * * /path/to/backup.sh
```
