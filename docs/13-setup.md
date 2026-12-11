# Setup

## 1. Prerequisites

| Tool | Version | Used for |
|---|---|---|
| Docker Desktop / Engine + Compose v2 | recent | Option A (whole stack) |
| uv | latest | Backend (installs Python 3.13 for you) |
| Node.js | 20 LTS | Frontend |
| Git | any | — |
| Stripe CLI | optional | Local webhooks |

## 2. Environment file

```bash
cp .env.example .env
```
Fill in the values (see [14-configuration.md](14-configuration.md)). For local work:
```env
DJANGO_DEBUG=True
DJANGO_SECRET_KEY=dev-only-change-me
POSTGRES_PASSWORD=<any value, e.g. from: openssl rand -base64 24>
FRONTEND_BASE_URL=http://localhost:3000
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PAYMENT_METHOD_TYPES=card
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
NEXT_PUBLIC_GOOGLE_CLIENT_ID=...apps.googleusercontent.com
```
> If `NEXT_PUBLIC_API_BASE_URL` is missing at build time, the frontend falls back to the **production** API.

## 3. Option A — Docker Compose (whole stack)

```bash
docker compose up -d --build
docker compose ps
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API index (needs an admin session) | http://localhost:8000/ |
| Swagger | http://localhost:8000/docs/ |
| Django admin | http://localhost:8000/django-admin/ |
| Redis | localhost:6379 |

Common commands:
```bash
docker compose exec drpython_backend uv run manage.py createsuperuser
docker compose exec drpython_backend uv run manage.py makemigrations
docker compose exec drpython_backend uv run manage.py migrate
docker compose exec drpython_backend uv run manage.py seed_services
docker compose exec drpython_backend uv run manage.py seed
docker compose exec drpython_backend uv run manage.py seed_demo_data --reset   # demo marketplace: 41 accounts, services, projects, reviews
docker compose logs -f drpython_backend
docker compose up -d --build drpython_frontend   # after changing NEXT_PUBLIC_* vars
docker compose down
```

How it behaves:
- `./backend` is mounted into the API container, so code edits reload uvicorn and `media/` holds your local files. The database is PostgreSQL in the `db` container (data in the `pgdata` volume; `docker compose down -v` deletes it).
- `.env` needs `POSTGRES_PASSWORD` (any value locally). Without it the `db` container can't initialise and the API keeps restarting. Pick it before the first `docker compose up`: Postgres only reads it when it creates the volume.
- After a dependency change (`uv add`), rebuild with `docker compose up -d --build -V drpython_backend`. `-V` replaces the anonymous `/app/.venv` volume, which otherwise keeps the old packages.
- Git Bash on Windows rewrites `/app/...` paths in `docker compose exec` arguments. Prefix with `MSYS_NO_PATHCONV=1` (e.g. for `loaddata /app/data.json`).
- The frontend container runs a **production build**. UI edits need a rebuild. For hot reload, run the frontend locally (Option B) or use `frontend/Dockerfile.dev`.
- `backend/.dockerignore` and `frontend/.dockerignore` keep the host's `.venv` and `node_modules` out of the images. Windows-built modules break inside Linux containers.
- The backend image uses `python:3.13-slim` with `UV_PYTHON_DOWNLOADS=never`, because `pyproject.toml` requires Python ≥ 3.13. With 3.12, uv downloads a newer Python and the `rpds-py` build fails.

### Connect a database client (pgAdmin 4, psql, DBeaver)
`docker-compose.yml` publishes no database port. Locally, create a git-ignored `docker-compose.override.yml` in the project root (Compose merges it automatically):
```yaml
services:
  db:
    ports:
      - "127.0.0.1:5432:5432"   # this computer only
```
Then `docker compose up -d db` and register a server in pgAdmin: **Host** `localhost`, **Port** `5432`, **Maintenance database** `drpython`, **Username** `drpython` (or your `POSTGRES_DB` / `POSTGRES_USER`), **Password** your `POSTGRES_PASSWORD`. App tables are in the `public` schema (`users_customuser`, `projects_project`, …). If port 5432 is taken by a Postgres installed on your PC, use `"127.0.0.1:5433:5432"` and port 5433. Never add the override on the server: in production, open a SQL shell with `docker compose exec db psql -U drpython drpython` instead.

## 4. Option B — run locally without Docker

**Backend**
```bash
cd backend
uv sync
uv run manage.py migrate
uv run manage.py createsuperuser
uv run manage.py seed_services     # optional demo data
uv run manage.py seed              # optional CMS demo data
uv run manage.py seed_demo_data --reset   # optional demo marketplace (see docs/15-deployment.md §11)
uv run uvicorn config.asgi:application --reload --port 8000
# (or: uv run manage.py runserver — Channels makes it ASGI-capable)
```
With `DJANGO_DEBUG=True` the in-memory channel layer is used, so Redis isn't needed.

**Frontend**
```bash
cd frontend
npm install --legacy-peer-deps
npm run dev     # http://localhost:3000
```

## 5. shadcn/ui setup

shadcn/ui is the UI standard ([ADR-0006](adr/0006-adopt-shadcn-ui.md)). **It is installed** (`components.json`, theme in `app/globals.css`, `.npmrc` with `legacy-peer-deps=true`). The steps below are kept as the reference for how it was set up. `components.json` was written by hand rather than through `init`.

> Check the current CLI prompts at <https://ui.shadcn.com/docs/installation/next> before you run it. The steps below target Tailwind v4, React 19 and Next 16.

**5.1 Let npm handle peer conflicts.** The CLI runs `npm install` itself. The repo needs `--legacy-peer-deps`, so make it the project default:
```bash
cd frontend
echo "legacy-peer-deps=true" >> .npmrc
```

**5.2 Initialize**
```bash
npx shadcn@latest init
```
Answer the prompts so that you get this `frontend/components.json`:
```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": true,
  "tsx": false,
  "tailwind": {
    "config": "",
    "css": "app/globals.css",
    "baseColor": "slate",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "ui": "@/components/ui",
    "utils": "@/lib/utils",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
```

**5.3 Dependencies** (the CLI adds them, or add them yourself):
```bash
npm install class-variance-authority clsx tailwind-merge tw-animate-css --legacy-peer-deps
# lucide-react is already installed; Radix packages come in per component
```

**5.4 The `cn()` helper.** `lib/utils/` is already a folder, so put the helper in a file and re-export it:
```js
// lib/utils/cn.js
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs) { return twMerge(clsx(inputs)); }

// lib/utils/index.js
export { cn } from "./cn";
```
If the CLI created `lib/utils.js`, delete it. A file and a folder with the same name confuse the resolver.

**5.5 Theme.** Merge the CLI's CSS-variable block into `app/globals.css` using the brand values in [06-design.md §4.1](06-design.md#41-brand-tokens--shadcn-variables). Keep the existing `@theme` brand tokens, and remove the old hard-coded `--color-background` and `--color-foreground` lines. Add `className="dark"` to `<html>` in `app/layout.jsx`.

**Lint tooling.** `eslint-config-next` needs `typescript` as a peer, and without it `npm run lint` crashes. It is installed as a devDependency pinned to `~5.9` (newer majors break `typescript-eslint`). The app code stays JavaScript.

**5.6 Add the first components and check them**
```bash
npx shadcn@latest add button card input dialog dropdown-menu sonner
npm run build && npm run lint
```
Render a `<Button>` on any page. It should be teal (`--primary`) on the navy background.

## 6. First-run checklist

- [ ] `http://localhost:3000` loads the landing page
- [ ] `http://localhost:8000/docs/` shows Swagger
- [ ] Log in at `/admin/login` with your superuser and get redirected to `/admin`
- [ ] Register a client at `/admin/register` and land on `/dashboard`
- [ ] Open the chat widget in a private window and see the guest session in `/admin/communications`
- [ ] (Optional) Run the Stripe CLI webhook forwarding from [11-payments.md](11-payments.md#5-local-testing) and pay a test invoice

## 7. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `uv sync` fails building `rpds-py` and the logs mention `cpython-3.15` | The base image's Python is older than `requires-python`. Use `python:3.13-slim` + `UV_PYTHON_DOWNLOADS=never` |
| Frontend calls `api.drpythonsolutions.com` locally | `NEXT_PUBLIC_API_BASE_URL` wasn't set at **build** time. Fix `.env` and rebuild the frontend |
| `npm install` ERESOLVE peer errors | Use `--legacy-peer-deps` (or the `.npmrc` setting) |
| Native module errors (lightningcss, swc) in the container | Host `node_modules` were copied in. Check `frontend/.dockerignore` |
| Warning "models in app(s) 'services' have changes…" | Run `makemigrations`, then `migrate` |
| WebSocket closes immediately | Missing or expired `?token=`, a guest connection without `session_id`, or the origin isn't allowed |
| Chat works in one tab but not between containers or workers | `DJANGO_DEBUG=True` means in-memory layer. Use Redis (`DJANGO_DEBUG=False`, `REDIS_URL`) |
| `/` on the API returns 401 or 403 | The API index needs an admin session. Use `/docs/` instead |
| Images don't load in development | Check `images.remotePatterns` in `next.config.mjs` and that `/media/` is reachable |
