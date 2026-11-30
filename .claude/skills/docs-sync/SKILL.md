---
name: docs-sync
description: Keep docs/ in sync with code changes in this project — maps each kind of change (model, endpoint, page, env var, UI tokens, security, deploy, decision) to the doc file(s) to update, plus CHANGELOG. Use at the end of any task that changes behavior, APIs, configuration, setup, or UI.
---

# Docs sync

Code is the source of truth. Update docs in the **same task**, not later.

| If you changed… | Update |
|---|---|
| A model, field, relation, ID prefix or signal | `docs/04-data-model.md` (tables + ER diagram) |
| An endpoint (added, removed, method, path, auth, payload) | `docs/09-api.md` (+ example if it's a key endpoint) |
| A page, route, tab or user-visible feature | `docs/05-features.md`, `docs/07-frontend.md` (routes table) |
| A user flow (order, pay, chat, lead) | `docs/19-user-flows.md` |
| A design token, theme class, shadcn component inventory or area rule | `docs/06-design.md` (+ `.claude/skills/shadcn-redesign/area-rules.md`) |
| Backend structure, settings, a management command, `services.py` | `docs/08-backend.md` |
| An env var | `.env.example` **and** `docs/14-configuration.md` |
| Auth, permissions, a known risk fixed or found | `docs/10-auth-security.md` (risks table) |
| Payments, Stripe events | `docs/11-payments.md` |
| Chat, WebSocket protocol | `docs/12-realtime-chat.md` (+ the WS section of 09) |
| Setup, dependencies, Docker | `docs/13-setup.md` |
| Deploy topology or procedure | `docs/15-deployment.md` |
| Test tooling or strategy | `docs/16-testing.md` |
| Ops, backups, monitoring | `docs/17-operations.md` |
| A significant technical decision | New `docs/adr/NNNN-title.md` + the index in ADR-0001 |
| Scope or roadmap | `docs/01-prd.md` §8, `docs/02-trd.md` |
| **Anything above** | `docs/CHANGELOG.md` under `[Unreleased]` (Added / Changed / Fixed / Security) |

## Checks
```bash
cd <repo-root>
# relative links resolve
for f in README.md docs/*.md docs/adr/*.md; do d=$(dirname "$f"); grep -oE '\]\([^)#]+' "$f" | sed 's/](//' | grep -vE '^https?:' | while read -r l; do [ -e "$d/$l" ] || echo "BROKEN $f -> $l"; done; done
# no secrets in docs
grep -rnE "sk_(live|test)_[A-Za-z0-9]{8,}|whsec_[A-Za-z0-9]{8,}|eyJ[A-Za-z0-9_-]{20,}" docs README.md || echo "no secrets"
```
Keep the facts exact (paths, methods, versions). Never paste real secrets. Use placeholders.
