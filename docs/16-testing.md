# Testing

## 1. Current state

Backend tests run on **PostgreSQL** inside the API container (`docker compose exec drpython_backend uv run manage.py test apps`; Django creates and drops `test_drpython`). Running them on the host without `DATABASE_URL` uses SQLite, which ignores `max_length` and can hide bugs.

| Suite | Location | Tests | Covers |
|---|---|---|---|
| Cross-app | `backend/apps/tests.py` | 16 | Custom PK formats, lead conversion, client project isolation, invoice mark-unpaid + Stripe sync, public payment session (anonymous, invalid header, authenticated, with Stripe mocked), admin billing stats |
| Users | `backend/apps/users/tests.py` | 16 | 2FA secret is saved at full length (Postgres regression), server password rules on register and change password (weak, common, like the username), and the rate limits on login, Google sign-in, register, username check, leads and comment posts (429 after the limit, spoofed `X-Forwarded-For` doesn't reset it, separate clients counted separately). Each test clears the cache first |
| CMS | `backend/apps/cms/tests.py` | 4 | Portfolio and blog detail by slug or id, likes, comments |
| Services | `backend/apps/services/tests.py` | 5 | Public list and detail, order, favorites |
| Chat | `backend/apps/chat/tests.py` | 0 | — |
| Frontend | — | 0 | Lint only (`npm run lint`) |

## 2. Running tests

```bash
# Backend (local)
cd backend
uv run manage.py test apps

# Backend (Docker)
docker compose exec drpython_backend uv run manage.py test apps

# One test case
uv run manage.py test apps.tests.ClientProjectIsolationAPITestCase

# Frontend
cd frontend
npm run test       # Vitest (via scripts/vitest.mjs)
npm run lint
npm run build      # catches import and route errors
```

Stripe is mocked with `unittest.mock.patch` (see `PublicPaymentSessionCreateAPITestCase`). Tests must never call real Stripe or Google.

## 3. Strategy

| Level | Tool | What to test | Priority targets |
|---|---|---|---|
| Unit / model | Django `TestCase` | ID generation, invoice totals, signals (`paid_amount`, `lifetime_value`), progress calculation | billing signals, `InvoiceItem.save` |
| API | DRF `APITestCase` | Permissions (anonymous, client, seller, staff) per endpoint, ownership isolation, status transitions | `/seller/*` isolation, `/admin/*` rejects non-staff, proposal respond, Stripe webhook signature and idempotency |
| WebSocket | `channels.testing.WebsocketCommunicator` (pytest-asyncio) | Auth reject without a token, message persistence, guest `4001`, broadcast to the group | `ChatConsumer`, `GuestChatConsumer` |
| Frontend unit | Vitest + React Testing Library | `lib/api.js` refresh-retry, formatters, billing utils, shadcn-based forms | `lib/api.js` `request()` via `api.*`, `lib/utils/*` |
| E2E | Playwright | Register → dashboard. Order service → Stripe test checkout. Admin creates invoice → client pays. Chat between two browsers | Top 4 flows in [19-user-flows.md](19-user-flows.md) |
| Accessibility | `@axe-core/playwright`, Lighthouse | WCAG AA on key pages, especially after the shadcn migration | `/`, `/services/[id]`, `/dashboard/billing`, `/admin/billing` |

**Decided:** Vitest + React Testing Library is the frontend unit stack (`npm run test`). **Installed** (`vitest.config.mjs`, `vitest.setup.js`, tests next to the code as `*.test.js(x)`). First suites: `lib/service-utils.test.js`, `lib/api.services.test.js`, `components/marketplace/OrderDialog.test.jsx`, `components/marketplace/ServicePricingCard.test.jsx`, `components/ShareModal.test.jsx`, `lib/portfolio-utils.test.js`, `components/content/Markdown.test.jsx`, `lib/blog-utils.test.js`, `components/contact/ContactForm.test.jsx`, `components/start-project/StartProjectForm.test.jsx`, `components/blog/CommentForm.test.jsx`, `components/auth/LoginForm.test.jsx`, `components/auth/RegisterForm.test.jsx`, `lib/admin-guard.test.js` (the `/admin` guard: staff, non-staff, rejected token, API down, malformed cookie). `vitest.setup.js` stubs `ResizeObserver`, `matchMedia`, pointer capture and `scrollIntoView` for Radix primitives in jsdom (Radix `Select` needs the last two to open in a test). Every endpoint needs the **role-permission matrix**: anonymous, client A, client B (isolation), seller, staff. Playwright E2E comes later. Playwright is used now through the MCP for `ui-review` screenshots. Lighthouse isn't a project dependency. To audit a page, build, run `npx next start -p 3100` in `frontend/`, then `npx -y lighthouse@12 http://localhost:3100/<path> --only-categories=accessibility` (add `--preset=desktop` for desktop). Audit the production build, because the dev overlay changes the result. Stop the server before rebuilding: on Windows, stopping `npx` can leave the `next start` process holding the port and serving a broken page. How-to: `.claude/skills/write-tests/SKILL.md`.

**Rules**
- Every bug fix comes with a test that fails before the fix.
- Every new endpoint gets one permission test for each role.
- Coverage target: 80% for `apps/billing` and `apps/users`, 60% overall.

## 4. CI (proposed GitHub Actions)

```yaml
name: ci
on: [push, pull_request]
jobs:
  backend:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: backend } }
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v6
      - run: uv sync --frozen
      - run: uv run manage.py makemigrations --check --dry-run
      - run: uv run manage.py test apps
  frontend:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: frontend } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm, cache-dependency-path: frontend/package-lock.json }
      - run: npm ci --legacy-peer-deps
      - run: npm run lint
      - run: npm run build
        env: { NEXT_PUBLIC_API_BASE_URL: http://localhost:8000 }
```
`makemigrations --check` would have caught the current missing `services` migration.
