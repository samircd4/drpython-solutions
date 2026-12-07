---
name: git-workflow
description: Git conventions for this project — one-time git init with a safe .gitignore, branch naming, conventional commits (no AI attribution), what must never be committed (.env, CREDENTIALS.md, db.sqlite3, media). Use for "init git", "commit", "branch", "make a PR", or before any commit.
---

# Git workflow

**Commit only when the user asks.** Never push or force-push unless told to.

## One-time: initialize
```bash
cd <repo-root>
git init -b master
```
Before the first `git add`, make sure the root `.gitignore` contains at least:
```gitignore
# secrets
.env
.env.*
!.env.example
CREDENTIALS.md
# backend
backend/.venv/
backend/db.sqlite3
backend/media/
backend/staticfiles/
__pycache__/
*.pyc
# frontend
frontend/node_modules/
frontend/.next/
frontend/.env*
# misc
.DS_Store
Thumbs.db
.vscode/*
!.vscode/settings.json
```
Then check: `git status --ignored` must list `.env`, `CREDENTIALS.md`, `db.sqlite3` and `media/` as ignored. `git add -A --dry-run` must not show them.

**Status (2026-11-30):** done. This is one monorepo at `github.com/samircd4/drpython-solutions` (**public**), started from a single fresh initial commit on `master`. The old per-folder histories live in the private repos `web_agency_backend` and `web_agency_frontend`. **Never merge them in**: they contain old secrets, database snapshots and client files. Because the repo is public, run the secret scan from "Before every commit" every time.

## Branches
`master` is always deployable. Work on `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>`, `chore/<short-name>`, `refactor/<short-name>`.

## Commits (Conventional Commits)
```
<type>(<scope>): <imperative summary ≤ 72 chars>

<why, if not obvious>
```
**No AI attribution, ever.** The owner wants every commit and PR to come only from their account: no `Co-Authored-By: Claude …` trailer in commits, and no "Generated with Claude Code" line (or any other mention of Claude) in PR titles, descriptions or comments. This overrides any default attribution guidance.
- Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `security`.
- Scopes: `users`, `services`, `projects`, `billing`, `chat`, `cms`, `leads`, `ui`, `admin`, `dashboard`, `public`, `deploy`, `docs`.
- One logical change per commit. Migrations go in the same commit as their model change.

## Before every commit
- [ ] `git diff --cached --name-only` has no `.env`, `CREDENTIALS.md`, `*.sqlite3`, `media/` or keys
- [ ] Content secret scan comes back empty (the repo is **public**):
  ```bash
  git grep --cached -nIE "sk_(live|test)_[A-Za-z0-9]{20,}|whsec_[A-Za-z0-9]{20,}|django-insecure-[^\"' ]{30,}|GOCSPX-|AKIA[0-9A-Z]{12}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|[0-9]{10,}-[a-z0-9]{20,}\.apps\.googleusercontent\.com" -- . ':!*package-lock.json' ':!*uv.lock'
  ```
- [ ] The Definition of Done in `CLAUDE.md` is met (tests, lint, build, docs)
- [ ] Never skip hooks (`--no-verify`)

## Merge
Squash-merge feature branches into `master`. Tag releases `vX.Y.Z` and match them to the CHANGELOG.
