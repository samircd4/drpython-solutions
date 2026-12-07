# Technical Requirements Document (TRD)

This document turns the [PRD](01-prd.md) into technical requirements. Requirement IDs (FR-x, NFR-x) can be referenced in issues and PRs.

## 1. Technology stack (as built)

| Layer | Technology | Version (from lockfiles) |
|---|---|---|
| Backend language | Python | ≥ 3.13 (`backend/pyproject.toml`) |
| Web framework | Django | ≥ 6.0.5 |
| REST API | Django REST Framework, django-filter | DRF ≥ 3.17 |
| Auth | djangorestframework-simplejwt, pyotp (TOTP), qrcode, google-auth | |
| Real-time | Django Channels 4 + channels-redis (Redis pub/sub layer) | |
| ASGI server | uvicorn[standard] | ≥ 0.49 |
| API docs | drf-spectacular (Swagger at `/docs/`, ReDoc at `/redoc/`) | ≥ 0.29 |
| Payments | stripe (Python SDK), Stripe Checkout | ≥ 12 |
| Database | **PostgreSQL 16** ([ADR-0009](adr/0009-postgresql.md)), SQLite fallback for host-only runs | `dj-database-url`, `psycopg[binary]` 3 |
| Backend structure | Thin views + per-app `services.py` ([ADR-0011](adr/0011-services-layer.md)) | |
| Package manager (backend) | uv | |
| Frontend framework | Next.js App Router | 16.2.4 |
| UI runtime | React | 19 |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`), `@tailwindcss/typography` | 4.x |
| Component library | **shadcn/ui** (target standard, see [ADR-0006](adr/0006-adopt-shadcn-ui.md)) | latest CLI |
| Motion | framer-motion | 12 |
| Server state | **TanStack Query** (target, [ADR-0008](adr/0008-tanstack-query.md)) | 5.x |
| Forms | **react-hook-form + zod** via shadcn `Form` (target, [ADR-0010](adr/0010-react-hook-form-zod.md)) | |
| Frontend tests | **Vitest + React Testing Library** (target) | |
| Icons | lucide-react | |
| Charts and maps | recharts, react-simple-maps, leaflet | |
| Markdown | react-markdown (frontend), markdown (backend) | |
| Containers | Docker, Docker Compose, Redis 7 | |

## 2. Functional requirements

| ID | Requirement | Implemented in |
|---|---|---|
| FR-1 | Users register, log in with username and password, and get a JWT access token (60 min) and refresh token (7 days) | `apps/users` |
| FR-2 | If 2FA is on, login needs a valid TOTP code. Otherwise it returns `requires_otp: true` with HTTP 401 | `CustomTokenObtainPairView` |
| FR-3 | Google sign-in accepts a Google ID token and returns platform JWTs | `GoogleAuthView` |
| FR-4 | Users can list and revoke active refresh-token sessions | `/auth/sessions/` |
| FR-5 | A user can hold buyer, seller or both roles and switch the active role | `/auth/switch-role/`, `/auth/become-seller/` |
| FR-6 | Public service catalogue with categories, tiers, FAQs, roadmap, reviews, favorites | `apps/services` |
| FR-7 | Ordering a service creates a client (or reuses one), a project, 4 default milestones, an invoice and a Stripe Checkout session. Orders of $100 or more charge a 50% deposit | `PublicPaymentSessionCreateView` |
| FR-8 | Projects move through stages Analysis → Architecture → Dev → QA → Complete, with milestones, files, notes and an activity log | `apps/projects` |
| FR-9 | Proposals (draft → sent → accepted or rejected) and invoices (draft → sent → paid or void) with line items, print view and Stripe checkout | `apps/billing` |
| FR-10 | The Stripe webhook marks payments succeeded or failed and invoices paid. A signal recalculates `Project.paid_amount` and `ClientProfile.lifetime_value` | `StripeWebhookView`, `billing/signals.py` |
| FR-11 | Real-time chat between client and admin, with presence, typing and read receipts. Anonymous guest chat with admin watch | `apps/chat` |
| FR-12 | Leads are captured publicly and can be converted into a client project | `apps/leads` |
| FR-13 | CMS for portfolio items, blog posts (likes, threaded comments) and tech tags | `apps/cms` |
| FR-14 | Clients review completed projects. Admins moderate reviews | `ProjectReview`, `/admin/reviews/` |
| FR-15 | OpenAPI schema and interactive docs | `/api/schema/`, `/docs/`, `/redoc/` |

## 3. Non-functional requirements

| ID | Category | Requirement | Status |
|---|---|---|---|
| NFR-1 | Performance | Public pages: LCP < 2.5 s on 4G; API p95 < 300 ms for list endpoints | To measure |
| NFR-2 | Performance | Chat messages delivered to the other party in < 1 s | Met via Channels |
| NFR-3 | Availability | 99.5% monthly uptime for the frontend and API | Needs monitoring |
| NFR-4 | Scalability | More than one API process must share WebSocket state → Redis channel layer when `DEBUG=False` | Met |
| NFR-5 | Security | All write endpoints are authenticated (DRF default `IsAuthenticated`). Public endpoints opt in explicitly | Met |
| NFR-6 | Security | Secrets come only from the environment. No secrets in the repo | Partly met (see `CREDENTIALS.md` note in [10](10-auth-security.md)) |
| NFR-7 | Security | Stripe webhooks are verified with `STRIPE_WEBHOOK_SECRET` | Met |
| NFR-8 | Security | HTTPS, HSTS and secure cookies in production (env-driven flags) | Config-dependent |
| NFR-9 | Accessibility | WCAG 2.1 AA: keyboard navigation, focus states, contrast ≥ 4.5:1. Delivered through Radix-based shadcn/ui primitives | shadcn migration done. Lighthouse accessibility 100 on `/`, `/services/[id]` and `/start-project` (2026-12-07). No full WCAG audit yet |
| NFR-10 | SEO | SSR or static rendering for marketing pages, JSON-LD (`components/JsonLd.jsx`), clean slugs, `/sitemap.xml` with real `lastmod`, generated `/robots.txt` (private areas disallowed and noindexed, staging blocked) | Met |
| NFR-11 | Maintainability | UI built from a shared component library (`components/ui/` = shadcn primitives) and semantic design tokens | In progress |
| NFR-12 | Observability | Structured logs, error tracking, health endpoint | Gap |
| NFR-13 | Data | Daily database backups, media backups, restore tested quarterly | Gap |
| NFR-14 | Portability | Whole stack runs with `docker compose up -d --build` | Met |

## 4. UI requirements (shadcn/ui)

- **UI-0**: shadcn/ui covers **all four UI surfaces**: the public marketing site, the admin dashboard, the seller dashboard and the client dashboard. They share one set of primitives in `components/ui/`. Only the accent changes, through a theme wrapper per area (`.theme-public`, `.theme-admin`, `.theme-seller`, `.theme-client`).
- **UI-1**: All new interactive primitives (button, input, select, dialog, dropdown, tabs, table, tooltip, toast, form) come from shadcn/ui in `frontend/components/ui/`. No new hand-rolled versions.
- **UI-2**: The project is **JavaScript, not TypeScript**. `components.json` sets `"tsx": false`, so the CLI generates `.jsx` files.
- **UI-3**: Theming uses shadcn's CSS variables (`--background`, `--primary`, …), mapped to the brand palette in `app/globals.css` with Tailwind v4 `@theme inline`. The app is dark-first.
- **UI-4**: Class merging goes through `cn()` (clsx + tailwind-merge).
- **UI-5**: Animations keep using framer-motion. shadcn's enter and exit animations use `tw-animate-css`.
- **UI-6**: Installing dependencies follows the repo rule: `npm install --legacy-peer-deps`.
- **UI-7**: The shadcn migration is a **full redesign**: screens are rebuilt, not just re-skinned. They keep the dark navy + teal brand and new-york style. The public site is expressive (motion, glass, glow). The dashboards are calm and dense.
- **UI-8**: Server data goes through TanStack Query over the `api` object in `lib/api.js`. Forms use react-hook-form + zod.

Details: [06-design.md](06-design.md), [07-frontend.md](07-frontend.md#6-shadcnui-conventions).

## 5. Constraints

- The backend runs **only** through `uv` (`uv run manage.py …`, `uv add <pkg>`). Do not use pip or bare `python manage.py runserver` (see `AGENTS.md`).
- The frontend installs with `npm install --legacy-peer-deps`.
- Next.js 16 has breaking changes compared with older versions. For example, `middleware.js` is now `proxy.js`. Check `frontend/node_modules/next/dist/docs/` before using a Next API.
- `NEXT_PUBLIC_*` variables are baked in at **build** time. Changing them requires a frontend rebuild.
- The backend has **no `/api/` URL prefix**. Resources live at the domain root (`/auth/…`, `/public/…`, `/admin/…`, `/client/…`, `/seller/…`).

## 6. Gaps

See [PRD §8](01-prd.md#8-gaps--roadmap) for the ranked list. The technical ones are:

- `SIMPLE_JWT.ROTATE_REFRESH_TOKENS = False`. Consider rotating refresh tokens with blacklisting.
- `next.config.mjs` rewrites `/api/:path*` to `${API_BASE}/api/:path*`, but the backend has no `/api/` prefix, so the rewrite is dead. Remove it or fix it.
- Server-rendered fetches in `lib/public-fetch.js` (`generateMetadata`, sitemap) use `NEXT_PUBLIC_API_BASE_URL`. Inside Docker, a `localhost` value doesn't reach the API container. They can't simply switch to `API_INTERNAL_URL`, because the API builds some media URLs from the request host (`build_absolute_uri`), which would leak `drpython-api:8000` into pages.
- No health-check endpoint and no CI.
