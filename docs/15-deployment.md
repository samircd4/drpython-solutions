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
# REDIS_CACHE_URL=redis://redis:6379/2   # default; the shared cache
# UVICORN_WORKERS=1                       # raise to 2 once you need it
POSTGRES_PASSWORD=<32+ random chars>   # used by the db container and by Django
SESSION_COOKIE_SECURE=True
CSRF_COOKIE_SECURE=True
SECURE_HSTS_SECONDS=31536000
SECURE_SSL_REDIRECT=False   # keep False: Nginx redirects HTTP to HTTPS (see below)
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
GOOGLE_CLIENT_ID=...
NEXT_PUBLIC_GOOGLE_CLIENT_ID=...
```

Leave `SECURE_SSL_REDIRECT` off. Certbot's Nginx config already redirects HTTP to HTTPS for browsers. With it on, Django would also redirect the Next.js server's internal `http://drpython-api:8000` calls (no `X-Forwarded-Proto`), the `/admin` guard would fail closed, and nobody could open the admin.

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
    client_max_body_size 60M;                 # file uploads: chat videos up to 50 MB + form overhead

    # Chat attachments are private: only signed /chat/files/ links reach them (R9).
    location /media/chat_attachments/ { return 404; }
    # Only with CHAT_MEDIA_ACCEL=True: Django checks the link, then Nginx serves the file
    # (with Range support). The Nginx user must be able to read the media folder.
    # location /protected-media/ { internal; alias /path/to/backend/media/; }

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
# First time on a new server? Use §10 instead.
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
| ✅ Remove `--reload` from the API CMD | File watching wastes CPU in production | Done 2026-12-03: the Dockerfile adds `--reload` only when `DJANGO_DEBUG` is true, otherwise runs `--workers ${UVICORN_WORKERS:-1}`. **Rebuild the image** (`docker compose up -d --build`) for it to apply |
| Don't bind-mount source in production | Immutable releases | Add a `docker-compose.prod.yml` override without the `./backend:/app` volume. Mount only `media/` and the DB as named volumes |
| ✅ Shared cache for rate limits | Throttle counters, chat rate limits and presence used Django's default per-process cache, so with `--workers 2` each worker counted separately | Done 2026-12-03: `CACHES` uses `RedisCache` at `REDIS_CACHE_URL` (Redis db 2) when `DEBUG=False` |
| ✅ Don't publish Redis or ports 8000/3000 | Attack surface. Docker's port rules bypass `ufw`, so a bare `"6379:6379"` is open to the internet even with the firewall on | Done 2026-12-02: `docker-compose.yml` binds all three to `127.0.0.1` |
| Restart policies | Already `restart: always` | — |
| Static and media through Nginx | Takes load off Django | `location /media/ { alias …/backend/media/; }` for public media, keeping `location /media/chat_attachments/ { return 404; }`. Chat files can go through Nginx too: set `CHAT_MEDIA_ACCEL=True` and add the `internal` `/protected-media/` location, once the Nginx user can read the media folder (it can't under `/root`) |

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
# hourly, demo mode only — restore the demo baseline (a no-op unless ENABLE_HOURLY_DEMO_RESET=true; §11)
0 * * * * cd /root/agency && docker compose exec -T drpython_backend uv run manage.py seed_demo_data --reset --scheduled >> /var/log/drpython-demo-reset.log 2>&1
```

## 10. First-time install on a new server

For a fresh VPS with no old data (production is being rebuilt this way, so §7 is not needed). Plan about 30 minutes. Needs the DNS A records for `drpythonsolutions.com`, `www` and `api` pointing at the server first.

```bash
# 0. Prerequisites: Docker Engine + Compose plugin, Nginx, Certbot, git. Firewall: SSH and web only
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable

# 1. Code
sudo mkdir -p /srv && sudo chown "$USER" /srv
git clone https://github.com/samircd4/drpython-solutions.git /srv/drpython-solutons
cd /srv/drpython-solutons

# 2. .env: start from the example, fill in every value from §2, keep it private
cp .env.example .env && chmod 600 .env
python3 -c "import secrets; print(secrets.token_urlsafe(64))"   # paste as DJANGO_SECRET_KEY
openssl rand -base64 32 | tr -d '/+='                            # paste as POSTGRES_PASSWORD
nano .env

# 3. Build and start. The API runs `migrate` on start; wait for it to finish
docker compose up -d --build
until docker compose exec -T drpython_backend uv run manage.py migrate --check >/dev/null 2>&1; do sleep 5; done

# 4. Static files, settings check, your admin account
docker compose exec drpython_backend uv run manage.py collectstatic --noinput
docker compose exec drpython_backend uv run manage.py check --deploy   # expect only drf_spectacular W002 warnings
docker compose exec drpython_backend uv run manage.py createsuperuser
# Don't run seed_services here: it creates demo listings with made-up reviews. Add real services in the admin editor (docs/services/).

# 5. Nginx + TLS: put the §3 config in place (without the `listen 443` lines; Certbot adds them)
sudo nano /etc/nginx/sites-available/drpython
sudo ln -s /etc/nginx/sites-available/drpython /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d drpythonsolutions.com -d www.drpythonsolutions.com -d api.drpythonsolutions.com
```

Then:
- **Never run `seed` or `seed_services` on production.** `seed_services` creates demo listings with made-up reviews and ratings; add real services with [services/adding-a-service.md](services/adding-a-service.md).
- **Never run `seed` on production.** It creates `admin` and other accounts with known passwords. It now refuses to run when `DJANGO_DEBUG=False`.
- `.env` must have `POSTGRES_PASSWORD` **before** step 3: Postgres only reads it when it first creates the `pgdata` volume. To change it later, use `ALTER USER` in `psql`, or (only while the database is still empty) `docker compose down -v` and start again.
- Cron jobs from §9, and `backup.sh` from [17-operations.md §4](17-operations.md#4-backups--restore). Do a test restore once.
- The Stripe webhook from §8.
- Run the post-deploy checks in §4.

## 11. Demo mode (pre-launch)

Until launch the live site runs as a showcase: 41 demo accounts (`demo-admin`, `demo-client`, `demo-seller` and 38 more), about 85 services, 60+ case studies and posts, about 110 projects with milestones, files, invoices, chats and reviews, and 1-click demo sign-in on `/login`. Everything comes from `manage.py seed_demo_data` (`apps/users/management/commands/`). Demo accounts carry `is_demo=True`; the reset and purge touch only them and what they own, and stop if a real account uses a demo username or email.

What visitors can't do (`apps/users/demo.py`, `DemoGuardMiddleware`): the demo admin is read-only (every write is refused with 403, and it can't write in chats); no demo account can pay an invoice, change its password, email or profile, turn on 2FA or revoke sessions. Demo accounts have no password: the only way in is `POST /auth/demo-login/`.

**Turn it on** (server, from `/root/agency`):

1. In `.env`: `ENABLE_DEMO_DATA=True`, `ENABLE_DEMO_LOGIN=True`, `ENABLE_HOURLY_DEMO_RESET=True`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true`.
2. `docker compose up -d --build -V` (the frontend flag is build-time), then `docker compose exec -T drpython_backend uv run manage.py migrate`.
3. `docker compose exec -T drpython_backend uv run manage.py seed_demo_data --reset` (about a minute the first time: it draws the covers and downloads avatars into `backend/media/demo/`; later resets take about 20 s).
4. Add the hourly line from §9 with `crontab -e`.

**Launch: turn demo mode off**

1. In `.env` set all four flags to false, then `docker compose up -d --build -V`. The buttons disappear, `/auth/demo-login/` answers 404 and the cron run does nothing.
2. Remove the demo data: `docker compose exec -T drpython_backend uv run manage.py seed_demo_data --purge` needs `ENABLE_DEMO_DATA=True`, so run it before step 1 (or with that flag still on), then `rm -rf backend/media/demo`.
3. Delete the hourly cron line.
4. Code (optional, later): search for `TODO: Remove before production launch`.

