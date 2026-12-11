---
name: deploy-release
description: Prepare a production release of this project to the VPS (Docker Compose + Nginx) — run local pre-deploy checks, then hand the user the exact commands to run on the server, plus post-deploy verification and rollback. Use for "deploy", "release", "ship to production", "push to VPS". Claude never SSHs into the server itself.
---

# Deploy / release

Reference: [docs/15-deployment.md](../../../docs/15-deployment.md). **Claude prepares and verifies locally. The user runs the server commands.**

## 1. Local pre-deploy checks (run them all and report the real output)
```bash
docker compose exec drpython_backend uv run manage.py test apps
docker compose exec drpython_backend uv run manage.py makemigrations --check --dry-run
docker compose exec drpython_backend uv run manage.py check --deploy
cd frontend && npm run lint && npm run test && npm run build
```
Then:
- [ ] Working tree committed on `master` (`git-workflow`). Note the commit SHA you're releasing and the previous SHA, for rollback.
- [ ] Migrations in this release are listed. Flag any **destructive** ones, which need a backup first.
- [ ] New env vars are listed (compare `.env.example` with the last release). The user must add them on the VPS **before** deploying.
- [ ] `NEXT_PUBLIC_*` changed → the frontend must be rebuilt (it is in the command block below).
- [ ] Stripe webhook events changed → the dashboard endpoint must be updated.
- [ ] `docs/CHANGELOG.md` has a section for this release.

## 2. Hand the user this block (fill in the placeholders)
**New server with no data?** Use the first-time install in `docs/15-deployment.md` §10 instead of this block (production is being rebuilt this way, decided 2026-12-02). **Moving an old SQLite server's data?** Use the one-time cutover in §7. Never run `manage.py seed` or `seed_services` on production. The one exception is `seed_demo_data` while demo mode is on (`ENABLE_DEMO_DATA=True`, `docs/15-deployment.md` §11): it only touches `is_demo` accounts. At launch, run its `--purge` and turn the four demo flags off.

```bash
ssh <vps>
cd <project-path>
# (if destructive migrations) backup first:
/path/to/backup.sh
git fetch && git checkout master && git pull origin master      # expect <SHA>
docker compose up -d --build -V   # -V: fresh /app/.venv when dependencies changed
docker compose exec drpython_backend uv run manage.py migrate
docker compose exec drpython_backend uv run manage.py collectstatic --noinput
sudo nginx -t && sudo systemctl reload nginx
```

## 3. Post-deploy verification (give the user these, or run the public ones yourself)
```bash
curl -sI https://drpythonsolutions.com | head -1               # 200
curl -sI https://api.drpythonsolutions.com/docs/ | head -1     # 200
```
- Admin login works, and dashboard stats load.
- Chat widget connects (WebSocket 101).
- If billing changed: a test-mode payment marks the invoice paid.
- `docker compose logs --tail 100 drpython_backend` has no tracebacks.

## 4. Rollback block (always include it)
```bash
git checkout <previous-SHA>
docker compose up -d --build
# only if a migration must be reversed:
docker compose exec drpython_backend uv run manage.py migrate <app> <previous_migration>
```

## Never
- Never SSH, scp or run remote commands yourself.
- Never print or ask for production secrets.
- Never deploy with failing checks without the user explicitly accepting the risk.
