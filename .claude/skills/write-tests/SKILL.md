---
name: write-tests
description: Write and run tests for this project — Django APITestCase role-permission matrix (anonymous, client A/B, seller, staff), Stripe/Google mocks, and frontend Vitest + React Testing Library tests for hooks, lib/api.js, and forms. Use when adding/changing endpoints, fixing bugs (regression test first), or when asked to test something.
---

# Writing tests

Strategy: [docs/16-testing.md](../../../docs/16-testing.md).

## Backend (Django `APITestCase`)

**Where:** `backend/apps/<app>/tests.py`. Cross-app flows go in `backend/apps/tests.py`.

**Every endpoint needs:**
| Case | Expect |
|---|---|
| Anonymous | 401 (or 200 for public endpoints) |
| Client A, own object | 200/201 |
| Client B, A's object | 404 or empty list (isolation) |
| Seller not assigned | 403/404 |
| Seller assigned (seller endpoints) | 200 |
| Staff | 200/201 on `/admin/...`. Non-staff get 403 |
| Invalid payload | 400 with field errors |

Skeleton: `.claude/skills/fullstack-feature/templates.md`.

**Rules**
- Use `self.client.force_authenticate(user)`. Don't go through the login flow unless you're testing auth itself.
- **Mock Stripe and Google always**: `@patch("stripe.checkout.Session.create")`, `@patch("stripe.Webhook.construct_event")`, `@patch("google.oauth2.id_token.verify_oauth2_token")`. See the existing `PublicPaymentSessionCreateAPITestCase` in `backend/apps/tests.py`.
- Bug fix → write the failing test first, then fix.
- Money assertions use cents.

**Run**
```bash
docker compose exec drpython_backend uv run manage.py test apps                 # all
docker compose exec drpython_backend uv run manage.py test apps.billing         # one app
docker compose exec drpython_backend uv run manage.py test apps.tests.ClientProjectIsolationAPITestCase
```

## Frontend (Vitest + React Testing Library)

**Setup (one time)**
```bash
cd frontend
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom --legacy-peer-deps
```
- `vitest.config.mjs`: `plugins: [react()]`, `test: { environment: "jsdom", setupFiles: ["./vitest.setup.js"], globals: true }`, `resolve.alias: { "@": path.resolve(__dirname) }`.
- `vitest.setup.js`: `import "@testing-library/jest-dom/vitest";`
- `package.json` scripts: `"test": "vitest run"`, `"test:watch": "vitest"`.

**Where:** next to the code as `*.test.js(x)`, for example `lib/api.test.js` and `hooks/useThings.test.jsx`.

**What to test**
- `lib/api.js`: mock `global.fetch` and test through an `api.*` method. An expired-token 401 (`code: "token_not_valid"`) triggers one refresh and a retry, concurrent 401s share one refresh, a "credentials not provided" 401 clears the tokens, and errors carry `.status` and `.data`.
- Query hooks: render with a fresh `QueryClient` wrapper (`retry: false`) and mock the `api` methods: `vi.mock("@/lib/api", () => ({ api: { getClientThings: vi.fn() } }))`.
- Forms: zod validation messages, mapping DRF 400s to fields, disabled submit while pending (use `userEvent`).
- Pure utils: `lib/utils/*` (formatters, billing and project utils).

Don't snapshot-test shadcn primitives. Test behavior.

**Run**
```bash
cd frontend && npm run test
```

## Report
Paste the real pass/fail summary. If something fails, say so and don't claim done.
