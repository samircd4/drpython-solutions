# Contributing

## 1. Ground rules (also for AI agents — see `AGENTS.md`)

- **Backend:** add dependencies with `uv add <pkg>` and run commands with `uv run manage.py …`. Never use `pip install` or bare `python manage.py runserver`.
- **Frontend:** install with `npm install --legacy-peer-deps`.
- **Next.js 16** is not the Next.js you remember. Read the matching guide in `frontend/node_modules/next/dist/docs/` before using a Next API, and pay attention to deprecation notices.
- **UI:** use shadcn/ui primitives from `components/ui/` and the design tokens in [06-design.md](06-design.md). Don't add another component library and don't hand-roll dialogs, dropdowns or form controls.
- **Docs:** if a change alters behavior, an API, env vars or setup, update `docs/` in the same PR.

## 1a. Claude Code skills and Definition of Done

The root `CLAUDE.md` is loaded in every Claude Code session. It sets the non-negotiables, the **Definition of Done** and a skill map. The project skills are in `.claude/skills/`:

| Skill | Use for |
|---|---|
| `shadcn-redesign` (+ `area-rules.md`) | Any UI page or component in the 4 areas |
| `ui-review` | Playwright screenshots (1440 and 360), accessibility, token audit after UI work |
| `fullstack-feature` (+ `templates.md`) | Model → services.py → view → tests → api method → query hook → page → docs |
| `data-fetching` | TanStack Query over `lib/api.js` |
| `forms` | shadcn Form + react-hook-form + zod |
| `write-tests` | Role-permission APITestCase matrix, Vitest + RTL |
| `security-check` | Run after every backend change |
| `db-migrations` | Schema and data migrations, the SQLite → Postgres move |
| `deploy-release` | Local checks + the VPS command block for you to run |
| `git-workflow` | git init, `.gitignore`, branches, conventional commits |
| `docs-sync` | Which doc to update for which change + CHANGELOG |

When a convention changes, update the skill in the same PR.

## 2. Branches and commits

- Branch from `master`: `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>`, `chore/<short-name>`.
- Commit messages follow Conventional Commits: `feat(billing): add refund webhook`, `fix(chat): reject expired tokens`.
- Keep PRs small and focused. Squash-merge into `master`.

## 3. Code style

| Area | Standard |
|---|---|
| Python | PEP 8, type hints in new code, thin views (logic in model methods, serializers or services) |
| Django | Explicit `permission_classes` on every view. Owner-filtered querysets. Money in cents |
| JavaScript | ESLint (`eslint-config-next`), function components, `"use client"` only when needed |
| CSS | Tailwind utilities + semantic tokens. No raw hex in components. `cn()` for conditional classes |
| Naming | Components in PascalCase files (feature components). shadcn primitives keep their CLI kebab-case names |

## 4. Adding things — checklists

**New API endpoint**
- [ ] View + serializer + URL in the app's `urls.py`
- [ ] `permission_classes` set. Ownership is enforced
- [ ] Tests for each role ([16-testing.md](16-testing.md))
- [ ] Shows up correctly in `/docs/`. Added to [09-api.md](09-api.md)

**New model or field**
- [ ] `uv run manage.py makemigrations` committed
- [ ] Registered in `admin.py` if useful
- [ ] [04-data-model.md](04-data-model.md) updated

**New page or UI**
- [ ] Built from shadcn primitives and tokens. Works at 360 px. Keyboard and focus work
- [ ] Respects reduced motion
- [ ] Route added to [05-features.md](05-features.md) and [07-frontend.md](07-frontend.md)

**New env var**
- [ ] Added to `.env.example` with a placeholder and comment
- [ ] Added to [14-configuration.md](14-configuration.md)
- [ ] The VPS `.env` is updated before deploying

## 5. Pull request template

```markdown
## What & why
<one paragraph>

## How to test
1. …

## Checklist
- [ ] Tests added/updated and passing
- [ ] `npm run lint` / `npm run build` pass
- [ ] Migrations included (if models changed)
- [ ] Docs updated (docs/…)
- [ ] No secrets or personal data committed
- [ ] Screenshots for UI changes
```

## 6. Architecture decisions

Significant technical choices get an ADR in [docs/adr/](adr/). Copy the format of the existing ADRs, number it next in sequence, and link it from the relevant doc.
