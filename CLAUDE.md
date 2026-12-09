@AGENTS.md

# DrPython Solutions — working rules

Full docs: `docs/README.md`. Code beats docs. If they disagree, fix the doc in the same task.

## Non-negotiables
- Backend: `uv add`, `uv run manage.py …` (in Docker: `docker compose exec drpython_backend uv run manage.py …`). Never use `pip install` or bare `python manage.py runserver`.
- Frontend: `npm install --legacy-peer-deps`. Next.js 16: read `frontend/node_modules/next/dist/docs/` before using a Next API (middleware is `proxy.js`).
- API paths have **no `/api/` prefix** (`/auth/…`, `/public/…`, `/client/…`, `/seller/…`, `/admin/…`).
- Money is **integer cents** in billing. Prices and amounts are always computed server-side.
- IDs: `PRJ-`, `SVC-`, `CLT-`, `SLR-`, `PF-`, `BLG-`, `LDR-`, `INV-` via `apps/utils.generate_custom_id`.
- Frontend is **JavaScript** (`.jsx`). No TypeScript.
- UI: **shadcn/ui (new-york) only**, in all 4 areas (public, admin, seller, client), themed by brand tokens. No other component libraries and no hand-rolled dialogs, menus or inputs.
- Server state: **TanStack Query** over the `api` object in `lib/api.js` (add a named `api.*` method per endpoint; never raw `fetch`). Forms: **react-hook-form + zod** with shadcn `Form`.
- Backend logic lives in `apps/<app>/services.py`. Views stay thin, with explicit `permission_classes` and owner-filtered querysets.
- Never read, print or commit `.env` or `CREDENTIALS.md`.

## Skill map (`.claude/skills/`)
| Task | Skill |
|---|---|
| Redesign or migrate any page or component to shadcn | `shadcn-redesign` → finish with `ui-review` |
| New feature or endpoint end to end | `fullstack-feature` |
| Fetching or mutating server data in the frontend | `data-fetching` |
| Any form | `forms` |
| Writing tests | `write-tests` |
| Any backend change | `security-check` (always) |
| Model or schema change | `db-migrations` |
| Release to production | `deploy-release` |
| Add or rewrite a real service listing | `add-service` |
| Branches and commits | `git-workflow` |
| After any behavior, API, env or UI change | `docs-sync` (always) |

## Definition of done
1. The relevant skill's steps are complete.
2. Backend touched → `security-check` passes.
3. Checks pass (run the ones that apply and report real output):
   - `docker compose exec drpython_backend uv run manage.py test apps`
   - `docker compose exec drpython_backend uv run manage.py makemigrations --check --dry-run`
   - `cd frontend && npm run lint && npm run test && npm run build`
4. UI touched → `ui-review` done, with screenshots.
5. `docs-sync` done (docs + `docs/CHANGELOG.md`).
6. Commit only when the user asks (`git-workflow`).
