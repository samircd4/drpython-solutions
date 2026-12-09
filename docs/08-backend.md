# Backend

Django 6 + Django REST Framework + Channels, served by uvicorn through ASGI. The code is in `backend/`.

> Always use **uv**: `uv run manage.py <cmd>` and `uv add <package>`. Never use `pip install` or bare `python manage.py runserver`.

## 1. Layout

```
backend/
├── config/
│   ├── settings.py     # all settings, env-driven
│   ├── urls.py         # API root, /docs, /redoc, /django-admin, app includes, /media
│   ├── asgi.py         # HTTP + WebSocket router
│   ├── wsgi.py
│   └── docs_views.py   # /docs/login/ helper for Swagger
├── apps/
│   ├── permissions.py  # IsStaffUser, IsOwnerOrStaff, IsPublic
│   ├── utils.py        # generate_custom_id()
│   ├── tests.py        # cross-app tests
│   ├── users/          # + authentication.py, seller_views.py, validators.py (password composition)
│   ├── services/       # + management/commands/seed_services.py
│   ├── projects/
│   ├── billing/        # + signals.py, templates/ (invoice print), templatetags/
│   ├── chat/           # + consumers.py, routing.py, middleware.py, management/commands/prune_guest_chats.py
│   ├── cms/            # + management/commands/seed.py
│   └── leads/
├── media/              # uploads (avatars, services, project_files, chat_attachments, portfolio_images)
├── staticfiles/        # collectstatic output
├── pyproject.toml, uv.lock, .python-version (3.13)
└── Dockerfile
```

Each app follows the usual layout: `models.py`, `serializers.py`, `views.py` (DRF generic views or ViewSets), `urls.py` and `admin.py`.

## 2. Settings highlights (`config/settings.py`)

| Area | Behavior |
|---|---|
| `DEBUG` | `DJANGO_DEBUG` env (default `True`) |
| CORS / CSRF | DEBUG: allow all origins. Production: `CORS_ALLOWED_ORIGINS = [FRONTEND_BASE_URL]` plus the production domains, with credentials allowed |
| HTTPS | `SECURE_SSL_REDIRECT`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `SECURE_HSTS_SECONDS` from env (off by default) |
| Channel layer | DEBUG: `InMemoryChannelLayer`. Otherwise `RedisPubSubChannelLayer` at `REDIS_URL` |
| Cache | DEBUG: `LocMemCache` (per process). Otherwise `RedisCache` at `REDIS_CACHE_URL` (default `redis://redis:6379/2`), shared by workers: throttles, chat rate limits, presence |
| Database | Picked in this order: `DATABASE_URL` (via `dj_database_url`), else PostgreSQL from `POSTGRES_HOST` + `POSTGRES_PORT` / `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` (Docker: host `db`), else SQLite `backend/db.sqlite3`. `DB_CONN_MAX_AGE` (default 0: the API runs under ASGI) and `conn_health_checks=True` |
| Auth model | `users.CustomUser` |
| DRF auth | `apps.users.authentication.CookieJWTAuthentication` |
| DRF default permission | `IsAuthenticated`. Public views opt out with `AllowAny` or `IsPublic` |
| DRF filters | django-filter, Search, Ordering |
| SimpleJWT | Access 60 min, refresh 7 days, no rotation |
| Static / media | `/static/` → `staticfiles/`, `/media/` → `media/`. Media is served by Django (`config/urls.py`, `serve_public_media`) in every environment, except `chat_attachments/`, which answers 404: chat files go only through signed `/chat/files/` links (`apps/chat/media.py`; `CHAT_MEDIA_ACCEL` hands them to Nginx) |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PAYMENT_METHOD_TYPES` (comma list, default `card`) |
| Google | `GOOGLE_CLIENT_ID` |
| OpenAPI | `SPECTACULAR_SETTINGS`, used by `/api/schema/`, `/docs/`, `/redoc/` |

All variables: [14-configuration.md](14-configuration.md).

## 3. URL namespaces

| Prefix | Audience | Default permission |
|---|---|---|
| `/auth/…` | Everyone (login, register) and the logged-in user | Mixed |
| `/public/…`, `/payments/create-session/` | Anonymous visitors | `AllowAny` |
| `/client/…` | Logged-in buyer, limited to their own records | `IsAuthenticated` + ownership |
| `/seller/…` | Seller, limited to their own services and assigned projects | Authenticated seller |
| `/admin/…` | Staff | `IsStaffUser` |
| `/billing/stripe/webhook/` | Stripe | Signature-verified |
| `/` | Browsable API index (session auth) | Admin session |

Full list: [09-api.md](09-api.md).

## 4. Permissions (`apps/permissions.py`)

| Class | Rule |
|---|---|
| `IsStaffUser` | `user.is_authenticated and user.is_staff` |
| `IsOwnerOrStaff` | Authenticated. Object-level: staff, or `obj.client.user == request.user` |
| `IsPublic` | Always allowed |

## 5. Business logic worth knowing

- **Custom IDs**: `generate_custom_id(Model, "PRJ-", 3)` inside `save()`. See [04-data-model.md](04-data-model.md#3-id-conventions).
- **Financial signals**: saving or deleting an invoice recalculates the project's paid amount and the client's lifetime value.
- **Marketplace order** (`PublicPaymentSessionCreateView`): finds or creates the user and client profile, creates the project with 4 default milestones and an invoice (50% deposit when the price is $100 or more), a pending `Payment` and a Stripe session, then logs activity. See [11-payments.md](11-payments.md).
- **Lead conversion** (`AdminLeadConvertView`): creates the client and project from a lead and sets the status to `Converted`.
- **Session tracking**: each login stores the refresh token in `users.RefreshToken`, and revoking a session marks it `is_revoked`.

### Services layer (decided, [ADR-0011](adr/0011-services-layer.md))
New and touched code puts business rules in `apps/<app>/services.py` as plain keyword-argument functions, using `transaction.atomic` when they write more than one record and computing amounts server-side in cents. Views keep only the permission, an owner-filtered queryset, serializer validation and the service call. Admin, seller and client views share the same functions. Template: `.claude/skills/fullstack-feature/templates.md`.

**Service listings** (`apps/services/services.py`). `save_service_image` stores editor uploads (validated like CMS images). `clean_tiers`, `clean_faqs`, `clean_roadmap` and `clean_string_list` validate and normalise the JSON fields for `SellerServiceWriteSerializer` (sellers) and `ServiceWriteSerializer` (staff, adds `is_featured` and `badges`).

**Seller profiles** (`apps/users/services.py`). `generate_unique_seller_slug` and `validate_seller_slug` (format, `RESERVED_SELLER_SLUGS`, uniqueness), `clean_skills` and `clean_languages` for `/seller/profile/`, `seller_visibility` (visible + reason) and `public_seller_slug` (the slug to link to, or `None`), `recompute_seller_rating` (called from `apps/users/signals.py` on `ProjectReview` save/delete and reviewed-project reassignment), `mask_reviewer_name` ("First L."). Public views live in `apps/users/public_views.py` and only read `SellerProfile.objects.public()`.

**Chat** (`apps/chat/services.py`, [ADR-0014](adr/0014-client-seller-conversations.md)). Every message a person sends goes through `post_message` (REST and the socket): `sending_role` checks who may write in the thread and in which role, `create_chat_message` validates, saves and broadcasts, and a direct conversation notifies the other side. `start_direct_message` is the only way to open a client↔seller conversation (a client writing first; `contactable_seller` decides which sellers they can reach). `mark_thread_read` / `unread_for` work per side: in a support thread the member side (`client`, `seller`) and the team side (`staff`, `system`); in a direct thread the client and the seller. Reading history never marks anything read. Project completion notices are `system` messages. Real-time fan-out lives here too: `_broadcast`, `send_typing`, `mark_thread_read` and `announce_presence` send each thread event to the members' `user_{id}` groups (the `ws/me/` socket) as well as the old `chat_{id}` group; who is online is counted in `apps/chat/presence.py` ([12-realtime-chat.md](12-realtime-chat.md)). Chat files: `validate_chat_attachment` (10 MB, videos 50 MB, real content checked) and `apps/chat/media.py` (signed links, per-recipient signing of socket payloads, Range and `X-Accel-Redirect` serving). The member endpoints are in `apps/chat/member_views.py` (one view class, `role` from the `/client/chat/` or `/seller/chat/` prefix), the send limits in `apps/chat/throttles.py`.

**CMS** (`apps/cms/services.py`). `validate_cms_image` and `save_cms_image` check and store editor uploads, `set_comment_approved` moderates comments, `merge_tags` moves everything from one tag to another (staff), and `resolve_tag_names` turns a seller's tag names into tags: it reuses a tag that matches case-insensitively, creates one otherwise, and drops blanks and repeats. `SellerBlogPostWriteSerializer` calls it for `/seller/blog/` and enforces the limits (`MAX_TAGS_PER_ENTRY` = 10, `MAX_TAG_LENGTH` = 50).

**Project lifecycle** (`apps/projects/services.py`). `stage` is the board column; `status` is the lifecycle. Every staff and seller PATCH goes through `save_project_update`, and client cancels go through `cancel_project_by_client`:
- **Staff** can move any project to any stage and set any status. **Sellers** can't change the stage of a completed or cancelled project (400 on `stage`); resending the same stage is fine.
- Stage `Complete` and status `completed` change together, whichever one the request sets. `completed_at` is stamped by `Project.save()` and cleared when the project is reopened.
- Reopening: dragging a completed project out of Complete makes it active; setting a completed project's status back to active or on hold moves it to QA.
- Each stage or status change writes an ActivityLog line such as `Stage: QA → Dev.`.
- `progress` is read-only on write; milestones drive it.
- `GET /admin/stats/` `active_projects` counts `status` active or on hold, the same definition as the projects page.
- Clients may only send `{"status": "cancelled"}`. Sellers may send `stage`, `status` and the deliverable image (see R12 in 10-auth-security).

### Database (decided, [ADR-0009](adr/0009-postgresql.md))
**Implemented 2026-12-02.** PostgreSQL 16 (psycopg 3). Local Docker and production run on the `db` Compose service (Django connects with `POSTGRES_HOST` (Compose sets `db`) plus `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` from `.env`; `DATABASE_URL` overrides that if set). `uv run manage.py …` on the host with neither set still uses SQLite. Production cutover: [15-deployment.md §7](15-deployment.md#7-one-time-move-production-from-sqlite-to-postgresql). Migration rules: `.claude/skills/db-migrations/SKILL.md`.

## 6. Management commands

| Command | Purpose |
|---|---|
| `uv run manage.py seed` | Seed CMS demo content (portfolio, blog, tags) — `apps/cms` |
| `uv run manage.py seed_services` | Seed demo service categories, listings and reviews (local only, never production) — `apps/services` |
| `uv run manage.py seed_demo_marketplace` | **Local only** (refuses with `DEBUG` off). 20 public sellers and 20 clients with fictional names, `first.last` usernames, `@example.org` emails (reserved domain) and illustrated avatars (DiceBear "notionists", CC0; initials image when offline); 3–5 live services per seller; 3–6 completed, reviewed projects per seller, so ratings and counts come from the real signals; 2–3 published case studies (each for a seeded client company) and 1–2 published posts per seller, with Unsplash covers already used by the site and existing tags (content in `_seed_content.py`). Idempotent. `--password` gives the accounts a login (default: none), `--seed` changes the random data, `--clear` deletes exactly what it made — `apps/users` |
| `uv run manage.py prune_guest_chats --days 30` | Delete guest chat sessions older than N days — `apps/chat` |
| `uv run manage.py createsuperuser` | Create an admin |
| `uv run manage.py makemigrations && uv run manage.py migrate` | Schema changes |
| `uv run manage.py collectstatic --noinput` | Production static files |

In Docker, prefix each command with `docker compose exec drpython_backend`.

## 7. Django admin

`/django-admin/` registers every app's models (`admin.py`). It's a fallback for data fixes. Day-to-day operations happen in the Next.js admin dashboard.

## 8. Adding a dependency

```bash
cd backend
uv add <package>          # updates pyproject.toml and uv.lock
```
Commit both files. The Docker build runs `uv sync --frozen --no-dev`, so the lockfile must be up to date.
