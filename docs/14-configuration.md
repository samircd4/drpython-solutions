# Configuration

Both services read the root `.env` file (`env_file: .env` in `docker-compose.yml`). The template is `.env.example`. **Never commit `.env`.** All values below are placeholders.

## 1. Backend (Django)

| Variable | Required | Default | Local example | Production example | Purpose |
|---|---|---|---|---|---|
| `DJANGO_SECRET_KEY` | **Yes (prod)** | — | `dev-only-change-me` | 50+ random chars | Cryptographic signing (sessions, JWT) |
| `DJANGO_DEBUG` | No | `True` | `True` | `False` | Debug mode. Also picks CORS mode and the channel layer |
| `BACKEND_BASE_URL` | No | prod API URL | `http://localhost:8000` | `https://api.drpythonsolutions.com` | Absolute media URLs |
| `SUPPORT_TIMEZONE` | No | `UTC` | `Asia/Dhaka` | the team's IANA zone | Shown to clients and sellers in chat as the team's local time (`/client/communications/team-stats/`). An invalid name falls back to `UTC` |
| `FRONTEND_BASE_URL` | Yes | `http://localhost:3000` | `http://localhost:3000` | `https://drpythonsolutions.com` | CORS allow-list, Stripe redirect URLs |
| `POSTGRES_PASSWORD` | **Yes** (Compose) | — | any value | 32+ random chars | Password of the `db` container's user. The `db` container uses it to create the user, and Django uses it to connect. Only read by Postgres when the `pgdata` volume is first created |
| `POSTGRES_USER` / `POSTGRES_DB` | No | `drpython` / `drpython` | — | — | Database user and name for the `db` container |
| `POSTGRES_HOST` / `POSTGRES_PORT` | No | unset / `5432` | set by Compose (`db`) | set by Compose (`db`) | When `POSTGRES_HOST` is set, Django uses PostgreSQL with the `POSTGRES_*` values. Unset (and no `DATABASE_URL`) → SQLite |
| `DATABASE_URL` | No | unset | — | — | Optional override, e.g. a managed Postgres: a `postgres://` URL with user, password, host, port and database name. Wins over `POSTGRES_*` |
| `DB_CONN_MAX_AGE` | No | `0` | `0` | `0` | Seconds to keep DB connections open. Keep 0 under ASGI |
| `REDIS_URL` | When `DEBUG=False` | `redis://redis:6379/1` | — | `redis://redis:6379/1` | Channels layer |
| `REDIS_CACHE_URL` | No | `redis://redis:6379/2` | — | `redis://redis:6379/2` | Django cache when `DEBUG=False`: throttle counters, chat rate limits and chat presence, shared by every worker. Development uses the per-process memory cache |
| `UVICORN_WORKERS` | No | `1` | — | `1`–`2` | uvicorn processes when `DEBUG=False` (the Dockerfile adds `--reload` only in debug). More than one needs Redis, which `DEBUG=False` already uses |
| `SECURE_SSL_REDIRECT` | No | `False` | `False` | `False`* | Redirect HTTP to HTTPS. Nginx does this in production |
| `SESSION_COOKIE_SECURE` | No | `False` | `False` | `True` | Secure session cookie |
| `CSRF_COOKIE_SECURE` | No | `False` | `False` | `True` | Secure CSRF cookie |
| `SECURE_HSTS_SECONDS` | No | `0` | `0` | `31536000` | HSTS max-age |
| `STRIPE_SECRET_KEY` | For payments | — | `sk_test_...` | `sk_live_...` | Stripe API |
| `STRIPE_WEBHOOK_SECRET` | For payments | `""` | `whsec_...` (Stripe CLI) | `whsec_...` (Dashboard) | Webhook signature check |
| `STRIPE_PAYMENT_METHOD_TYPES` | No | `card` | `card` | `card,link` | Comma-separated Checkout methods |
| `GOOGLE_CLIENT_ID` | For Google login | `""` | `…apps.googleusercontent.com` | same | Verifies Google ID tokens |
| `CHAT_MEDIA_ACCEL` | No | `False` | `False` | `False`, or `True` once Nginx has the `internal` `/protected-media/` location and can read the media folder | `True`: a signed chat-file link is answered with `X-Accel-Redirect` and Nginx serves the file. `False`: Django streams it (with Range support) |
| `CHAT_MEDIA_ACCEL_PREFIX` | No | `/protected-media/` | — | `/protected-media/` | The `internal` Nginx location that `X-Accel-Redirect` points at |
| `ENABLE_DEMO_DATA` | No | `False` | not needed (`DEBUG` is on) | `True` while the site runs as a demo; **`False` at launch** | Lets `manage.py seed_demo_data` run with `DEBUG` off. See [15-deployment.md §11](15-deployment.md#11-demo-mode-pre-launch) |
| `ENABLE_DEMO_LOGIN` | No | `False` | `True` to try the buttons | `True` while demo; **`False` at launch** | Turns on `POST /auth/demo-login/` (the 1-click buttons). Off: the endpoint answers 404 |
| `ENABLE_HOURLY_DEMO_RESET` | No | `False` | `False` | `True` while demo; **`False` at launch** | Lets the hourly cron (`seed_demo_data --reset --scheduled`) act. Off: the cron run does nothing |
| `DRF_NUM_PROXIES` | No | `1` | `1` (or `0` with nothing in front) | `1` (nginx). `2` if a CDN such as Cloudflare also sits in front | How many proxies append to `X-Forwarded-For`. Throttles count the client IP the last proxy saw, so spoofed headers can't dodge them |

\* Keep it `False` behind Nginx. The Next.js server calls the API over plain HTTP inside Docker (`API_INTERNAL_URL`) with no `X-Forwarded-Proto`, so Django would redirect those calls and the `/admin` guard would lock everyone out.

**Planned:** `ALLOWED_HOSTS` from env (it's currently `["*"]` with `DEBUG`).

## 2. Frontend (Next.js)

| Variable | Required | Build or run time | Local | Production | Purpose |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | **Yes** | **Build** (baked into the JS) | `http://localhost:8000` | `https://api.drpythonsolutions.com` | REST and WebSocket base. Falls back to production if missing |
| `NEXT_PUBLIC_SITE_URL` | Off production | Build | `http://localhost:3000` | unset (= `https://drpythonsolutions.com`) | Public origin for canonicals, JSON-LD, `/sitemap.xml` and `/robots.txt` (`lib/site.js`). Any value other than the production origin makes `robots.txt` block all crawlers, so **staging must set it** |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | For Google login | Build | same as backend `GOOGLE_CLIENT_ID` | same | Google Identity Services button |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | No | Build | `true` to try the buttons | `true` while demo; **`false` at launch** | Shows the "Quick Demo Access" card on `/login` (`components/auth/DemoLogin.jsx`). `true` (any case), `1` and `yes` turn it on; anything else is off. Needs the backend's `ENABLE_DEMO_LOGIN` too |
| `NODE_ENV` | No | Run | `development` | `production` | Set by Compose (default `production`) |
| `API_INTERNAL_URL` | In Docker | Run (server only, never sent to the browser) | unset (`next dev` on the host uses `NEXT_PUBLIC_API_BASE_URL`) | `http://drpython-api:8000` (set in `docker-compose.yml`) | API base for server-side calls from the Next.js server. Used by the `/admin/*` guard in `proxy.js` |

Changing a `NEXT_PUBLIC_*` value needs a rebuild: `docker compose up -d --build drpython_frontend`.

## 3. Compose-level

`docker-compose.yml` substitutes `${NEXT_PUBLIC_API_BASE_URL}`, `${NEXT_PUBLIC_GOOGLE_CLIENT_ID}` and `${NEXT_PUBLIC_SITE_URL}` (empty when unset) as build args. Compose reads them from the shell or from `.env` in the project directory. It also sets `API_INTERNAL_URL=http://drpython-api:8000` for the frontend container; `drpython-api` is a network alias of the API service (the service name has an underscore, which Django rejects as a host), and production `ALLOWED_HOSTS` includes it.

## 4. Hardcoded settings worth knowing

| Setting | Value | Where |
|---|---|---|
| JWT access / refresh lifetime | 60 min / 7 days | `SIMPLE_JWT` |
| Database | `DATABASE_URL` (PostgreSQL in Docker), SQLite fallback | `DATABASES` |
| Time zone | UTC | `TIME_ZONE` |
| Media / static roots | `backend/media`, `backend/staticfiles` | settings |
| Allowed image hosts | Unsplash, localhost:8000, api.drpythonsolutions.com | `frontend/next.config.mjs` |
| Server-action origins | `drpythonsolutions.com`, `*.drpythonsolutions.com` | `frontend/next.config.mjs` |

## 5. Secret hygiene

- Generate the secret key with `uv run python -c "import secrets; print(secrets.token_urlsafe(64))"`.
- Use different Stripe and Google credentials for development and production.
- Keep production secrets in the host's secret store or a root-only `.env` (`chmod 600`).
- If a secret leaks, rotate it right away (Stripe Dashboard → roll key, generate a new Django key and invalidate sessions).
