# Authentication & Security

## 1. Identity model

| Concept | Implementation |
|---|---|
| User | `users.CustomUser` (unique email, avatar, roles, 2FA fields) |
| Staff / admin | Django `is_staff=True`. Passes the `IsStaffUser` permission. Gets the `/admin` dashboard |
| Buyer (client) | `user_role` of `buyer`, `both` or `normal`. Has a `ClientProfile` (created on demand) |
| Seller | `user_role` of `seller` or `both`. Has a `SellerProfile` (`/auth/become-seller/`) |
| Active role | `active_role` of `buyer` or `seller`. Switched with `/auth/switch-role/` and decides which dashboard tabs show |

## 2. Tokens (SimpleJWT)

| Setting | Value |
|---|---|
| Access lifetime | 60 minutes |
| Refresh lifetime | 7 days |
| Rotation / blacklist | Off. Revocation goes through our own `users.RefreshToken` table instead |

**Login flow**
1. `POST /auth/token/`: an email in `username` is resolved to its account (`resolve_login_username`), then Django `authenticate()` checks the password.
2. If `otp_enabled and otp_verified`, an `otp` must be present and pass `pyotp.TOTP(secret).verify()`.
3. `issue_tokens` (`apps/users/services.py`) issues `access` and `refresh`. The refresh token is saved with its user agent and IP, and the response includes the serialized `user`.
4. The frontend saves the tokens (see [07-frontend.md §4](07-frontend.md#4-auth-on-the-client)).

**Refresh**: `POST /auth/token/refresh/` (`CustomTokenRefreshView`) rejects refresh tokens that are revoked in `RefreshToken`.

**Sessions**: `/auth/sessions/` lists stored refresh tokens. Revoking one sets `is_revoked=True` and `revoked_at`. "Revoke all" keeps the current session.

## 3. Request authentication (`apps/users/authentication.py`)

`CookieJWTAuthentication` accepts a token from, in order:
1. The `Authorization: Bearer` header
2. The `admin_session` cookie

It never reads `?token=`: tokens in query strings end up in server logs, browser history and `Referer` headers. The invoice PDF, the last HTTP user of `?token=` (the old print pages), is now fetched with the Bearer header and shown from a blob URL (2026-12-11). The demo-guard middleware follows the same order.

WebSockets: `apps/chat/middleware.JWTAuthMiddleware` reads `?token=`, validates it with SimpleJWT and sets `scope["user"]`. The ASGI router wraps it in `AllowedHostsOriginValidator`.

## 4. Two-factor authentication (TOTP)

1. `POST /auth/otp/generate/` creates a base32 secret and returns a QR code (`qrcode`) for authenticator apps.
2. `POST /auth/otp/verify/ {otp}` sets `otp_enabled` and `otp_verified`.
3. From then on, login requires `otp`.
4. `POST /auth/otp/disable/` turns it off.

Recommended: add backup codes and ask for the password again before disabling.

## 5. Google sign-in

The frontend (Google Identity Services, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`) gets an ID token and calls `POST /auth/google/ {credential}`. The backend verifies it with `google.oauth2.id_token.verify_oauth2_token` against `GOOGLE_CLIENT_ID`, finds or creates the user by email and returns platform JWTs.

## 6. Authorization

| Layer | Mechanism |
|---|---|
| DRF default | `IsAuthenticated` |
| Public endpoints | `AllowAny` / `IsPublic`, set per view |
| Staff endpoints | `IsStaffUser` on every `/admin/...` view |
| Ownership | Client querysets are filtered by `client__user=request.user`. Object-level checks use `IsOwnerOrStaff` |
| Seller | Seller views filter to `assigned_to=request.user` / `seller_user=request.user` |
| Chat | `apps.chat.services` decides for REST and the socket alike: `can_view_thread` (staff: every thread; a member: their support thread and the direct threads they are the client or seller of) and `sending_role` (staff write only in support threads; in a direct thread each side writes as itself, so a seller can only answer a conversation a client started; `seller` mode needs a seller profile). Member endpoints filter with `member_threads(user, role)`. Staff read client↔seller conversations by design ([ADR-0014](adr/0014-client-seller-conversations.md)). **Live drafts:** in a member's own **support** thread, staff see the text as it is typed, before it is sent (`services.send_draft`, phase 8b). It is never stored, never shown to the other party of a client↔seller conversation (drafts there are dropped server-side), and members get no notice in the UI by owner decision (2026-12-09); mention it in the public privacy policy if that page lists what support can see |
| Frontend | `proxy.js` sends the `admin_session` token to `GET /auth/me/` (`lib/admin-guard.js`) on every `/admin/*` request: staff get the page, signed-in non-staff go to `/dashboard`, everyone else to `/admin/login?from=…`. It fails closed if the API can't be reached. The API's `IsStaffUser` is still the real enforcement |
| Rate limits | `ScopedRateThrottle` per view (anonymous: per client IP; signed in: per user). `auth_login` 10/min (`/auth/token/`, `/auth/google/`), `auth_register` 10/hour, `username_check` 60/min, `public_lead` 10/hour, `blog_comment` 10/hour (POST only), `chat_message` 30/min and `chat_upload` 30/hour (files only; `apps/chat/throttles.py`, `UserRateThrottle`). `NUM_PROXIES` (`DRF_NUM_PROXIES`, default 1) makes DRF use the IP nginx appended to `X-Forwarded-For`, so a spoofed header can't reset a limit. Over the limit → 429 with `Retry-After` |
| Passwords | `AUTH_PASSWORD_VALIDATORS` (similarity, 8+ characters, common, numeric-only, plus `apps.users.validators.PasswordCompositionValidator`: a capital, a small letter, a number and a symbol, the same rules as the sign-up checklist) run on `/auth/register/` and `/auth/change-password/`. Errors come back on `password` / `new_password` |

## 7. Transport, CORS and cookies

| Setting | Production value |
|---|---|
| HTTPS | Terminated at Nginx, which also redirects HTTP to HTTPS. Keep `SECURE_SSL_REDIRECT=False`: the Next.js server calls the API over plain HTTP inside Docker (`API_INTERNAL_URL`), and a redirect there breaks the `/admin` guard |
| Published ports | `docker-compose.yml` binds Redis, the API and the frontend to `127.0.0.1` only (Docker's port rules bypass `ufw`). The database publishes no port |
| Demo data | `manage.py seed` creates accounts with known passwords and refuses to run when `DEBUG=False`. `seed_demo_data` (demo mode, [15-deployment.md §11](15-deployment.md#11-demo-mode-pre-launch)) runs only with `ENABLE_DEMO_DATA`; its accounts have no password |
| Demo accounts | `is_demo` users, signed in only through `POST /auth/demo-login/` (`ENABLE_DEMO_LOGIN`). `DemoGuardMiddleware` refuses every write from the demo admin and, for every demo account, payments, password/email/profile changes, 2FA and session revocation; the chat sockets drop the demo admin's writes |
| HSTS | `SECURE_HSTS_SECONDS=31536000` once HTTPS is stable |
| Cookies | `SESSION_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True` |
| CORS | `CORS_ALLOWED_ORIGINS=[FRONTEND_BASE_URL, …]`, credentials allowed. DEBUG allows all origins, so **never run production with DEBUG on** |
| CSRF | `CSRF_TRUSTED_ORIGINS` set for the production domains |

## 8. Payments security

- Stripe webhooks are verified with `stripe.Webhook.construct_event(payload, sig_header, STRIPE_WEBHOOK_SECRET)`. Unsigned events are rejected.
- Amounts come from server-side invoice records (cents). The client never sets the charge for an invoice.
- **Exception:** `/payments/create-session/` accepts `price` from the request body (see risks).

## 9. Secrets handling

- Secrets live only in `.env` (gitignored) or the host's secret store. `.env.example` documents the keys with placeholders.
- `CREDENTIALS.md` exists in the repo root. **It must not contain real credentials.** Move anything sensitive into a password manager and delete the file, or keep it out of version control.
- Rotate `DJANGO_SECRET_KEY`, the Stripe keys and the Google client secret if they're ever exposed.
- **The repo is public.** Before every commit, run the secret scan in `.claude/skills/git-workflow/SKILL.md`. `settings.py` has no secret fallbacks: without `DJANGO_SECRET_KEY`, startup fails unless `DJANGO_DEBUG=True`.
- **Rotation needed (2026-11-30):** the Django secret key, the Stripe test secret key and the webhook secret were committed in the old private `web_agency_backend` history and in `.env.example`. They are not in the public repo, but rotate them anyway (Stripe Dashboard → roll key; generate a new Django key) and update `.env` locally and on the VPS.

## 10. Known risks

| # | Severity | Issue | Location | Fix |
|---|---|---|---|---|
| R1 | ✅ Fixed (2026-12-01) | Guest checkout created users with the hardcoded password `"clientpass"` | `apps/billing/services.py` `create_guest_client` | Guest accounts now get an unusable password and set one from Settings → Security (no current password needed). Migration `users.0003` locked every non-staff account that still had `clientpass`. A guest using an email that already has an account gets 409 and must sign in. **Since phase 9b (2026-12-11) there is no guest checkout at all**: `POST /payments/create-session/` needs a signed-in user and `create_guest_client` is gone. **Remaining gap** (for accounts made by the old guest checkout): no emailed password-reset link yet, so a guest who never sets a password can only get back in with Google sign-in (see P1 transactional email). The sign-in page's "Forgot password?" now says this and offers Google or emailing us; it used to fake a "reset link sent" screen |
| R2 | ✅ Fixed (2026-12-01) | The marketplace order trusted `price` from the client | `apps/billing/services.py` `resolve_tier_price` | The client sends `service` + `tier` key; the price comes from `Service.tiers[tier].price` in integer cents. Any client `price` is ignored |
| R3 | ✅ Fixed (2026-12-02) | Next.js `/admin/*` guard checked only that the cookie existed | `frontend/proxy.js`, `lib/admin-guard.js` | The guard asks `GET /auth/me/` with the cookie's token and lets only `is_staff` users through. A forged token that claims `is_staff` is rejected by the API. Inside Docker it calls the API at `API_INTERNAL_URL` (`http://drpython-api:8000`) |
| R4 | Medium | Tokens are kept in `localStorage`, which is readable by XSS | `lib/api.js` | Move to httpOnly, Secure, SameSite cookies set by the API |
| R5 | Medium (sockets only) | `?token=` query authentication. HTTP part ✅ fixed 2026-12-11: `CookieJWTAuthentication` no longer reads it and the print pages are gone (invoice PDFs use the Bearer header). Still open: the chat sockets (including `ws/me/`) take the access token in the URL, so it is written to the uvicorn (and proxy) access logs on every connect | `apps/chat/middleware.py` | Send the token in the first frame or a `Sec-WebSocket-Protocol` value instead of the query string (needs a frontend change) |
| R6 | ✅ Fixed (2026-12-02) | No rate limiting on login, register, leads or comments | `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` | Scoped throttles on login, Google sign-in, register, the username check, leads and comment posts (see §6). Chat sockets are limited too (2026-12-03): 20 messages a minute per user, 10 a minute per guest IP, 10 new guest sessions an hour per IP (`apps/chat/services.py`). Since 2026-12-03 the counters live in the shared Redis cache when `DEBUG=False`, so they hold across uvicorn workers |
| R7 | Medium (mitigated 2026-12-03) | Blog comments are auto-approved (`is_approved=True`) | `cms.BlogComment` | Staff can now hide, show and delete comments afterwards (`/admin/cms/blog/<id>/comments/`, `/admin/cms/comments/<pk>/`; Content → Journal → Comments). **Remaining:** comments still go live before anyone reviews them; add a pre-approval queue or spam filter |
| R8 | Low | Refresh tokens aren't rotated | `SIMPLE_JWT` | `ROTATE_REFRESH_TOKENS=True` + blacklist |
| R9 | Low (chat part ✅ fixed 2026-12-09) | Media is served by Django without access control. **Project files** are still reachable by anyone with the URL. Chat attachments were too, until phase 8c | `config/urls.py` | Chat: done. Files open only through `/chat/files/<message_id>/` links signed for one user and valid 1 h, checked against `can_view_thread`; `/media/chat_attachments/` answers 404 (`apps/chat/media.py`, `serve_public_media`). Project files: still to do, the same way |
| R11 | ✅ Fixed (2026-12-02) | Redis (no password), uvicorn and Next.js were published on all interfaces. Docker bypasses `ufw`, so they were reachable from the internet; and `seed` could create `admin`/known-password accounts on a production database | `docker-compose.yml`, `cms/management/commands/seed.py` | Ports bound to `127.0.0.1`; `seed` raises `CommandError` unless `DEBUG=True` |
| R12 | ✅ Fixed (2026-12-02) | `PATCH /client/projects/<id>/` and `PATCH /seller/projects/<id>/` used the admin write serializer, so a client could reprice their own project (`value`), move its stage, set `progress`, mark it completed or reassign it to another client; an assigned seller could do the same | `ClientProjectDetailView`, `SellerProjectDetailView`, `apps/projects/services.py` | Clients may only send `{"status": "cancelled"}` (`ClientProjectUpdateSerializer`, any other key → 400), and only while the project is active or on hold. Sellers are limited to `stage`, `status` and the deliverable image (`SellerProjectWriteSerializer`). Both go through the lifecycle rules in `apps/projects/services.py` |
| R13 | ✅ Fixed (2026-12-07) | `/admin/services/upload-image/` (staff only) did no type or size check and kept the client's filename in the stored path | `apps/services/services.py` `save_service_image` | Uses `apps/cms/services.validate_cms_image`: Pillow-detected JPEG/PNG/WebP/GIF, 5 MB, stored as `services/YYYY/MM/<uuid>.<ext>`. Sellers get the same validated upload at `/seller/services/upload-image/` (they used to call the staff URL and get 403) |
| R10 | ✅ Fixed (2026-12-02) | `/auth/register/` didn't run `AUTH_PASSWORD_VALIDATORS`, so any password (even 1 character) was accepted | `UserRegisterSerializer`, `PasswordChangeSerializer` | Both serializers call `validate_password` (with the user, for the similarity check) and return its messages as field errors. A `PasswordCompositionValidator` mirrors the sign-up checklist on the server |
| R14 | Medium | Turning on 2FA sends the TOTP provisioning URI (which contains the secret) to `api.qrserver.com` to draw the QR code, so a third party sees every new 2FA secret | `components/settings/TwoFactorCard.jsx` | Render the QR code in the browser (e.g. the `qrcode` package) and drop the external image |
| R15 | ✅ Fixed (2026-12-07) | The session endpoints `print`ed request cookies, request bodies and refresh-token prefixes to the API log on every call, so anyone with log access saw live refresh tokens | `ActiveSessionsListView`, `RevokeAllSessionsView` (`apps/users/views.py`) | Prints removed; the current token is read by one helper (`_current_refresh_token`) that logs nothing |
| R16 | ✅ Fixed (2026-12-07) | Sellers wrote services through the admin serializer (every model field but `category`), so a seller could set their own `rating`, `reviews_count`, `views_count`, `is_featured`, `badges` or `slug`, or hand a listing to another `seller_user`. Seller ownership also matched `seller_name == username`, so a listing whose display name equalled a seller's username was theirs to edit or delete. The tier JSON wasn't checked, so a tier could be saved with a price checkout would refuse | `SellerServiceWriteSerializer` / `ServiceWriteSerializer` (`apps/services/serializers.py`), `apps/services/services.py`, `apps/users/seller_views.py` | Explicit editor fields only (staff add `is_featured` and `badges`); `tiers`, `faqs`, `roadmap`, `features`, `badges` validated and normalised server-side. Ownership is `seller_user` only; create sets `seller_user` and `seller_profile` from the request user. Seller PUT removed (PATCH only). Sellers can't publish: their listings wait for staff review (`approval_status`), and public endpoints use `Service.objects.live()` |
| R17 | ✅ Fixed (2026-12-07) | `portfolio_image` on `PATCH /admin/projects/{id}/` and `PATCH /seller/projects/{id}/` was a plain `ImageField`: no size limit, any format Pillow reads, and the client's filename kept. The seller "Mark complete" dialog never uploaded (it saved a `blob:` preview URL), so nobody hit it until 6e made it work | `ProjectAdminWriteSerializer.validate_portfolio_image` (`apps/projects/serializers.py`, inherited by `SellerProjectWriteSerializer`) | Same rules as R13 via `apps.cms.services.validate_cms_image`: JPEG, PNG, WebP or GIF by the bytes, 5 MB at most, stored as `portfolio_images/<uuid>.<ext>` |
| R18 | ✅ Fixed (2026-12-07) | Seller PATCH on a proposal or invoice used the full `ProposalSerializer` / `InvoiceSerializer`, so an assigned seller could mark their own invoice **paid** (or move it to another project) and their own proposal **accepted** without the client. Paid invoices and accepted proposals could also be edited or deleted, and re-sending a proposal overwrote an accepted one. `SellerInvoiceItemListCreateView` looked the invoice up by id alone and raised `PermissionError` (a 500) | `apps/users/seller_views.py`, `apps/billing/serializers.py`, `apps/billing/services.py` | Seller-only serializers: a proposal PATCH writes `title`, `body_md`, `amount_cents`; an invoice PATCH writes `due_date`, `notes`; an item writes `description`, `quantity`, `unit_amount_cents` (amounts are computed). Rules in `billing/services.py`: proposals change only while draft or sent and are never replaced once accepted; invoices and their lines change only while unpaid with no pending checkout; only drafts can be deleted. Every lookup is scoped to the URL's project and the seller's assigned projects, so anything else is a 404. Tests: `apps.billing.tests.SellerBillingEditTests` |
| R20 | ✅ Fixed (2026-12-08) | `GET /public/blog/{id}/comments/` returned each commenter's `author_email`, on comments and replies, and `POST` echoed it back | `BlogCommentSerializer` (`apps/cms/serializers.py`), `PublicBlogCommentListView` | `author_email` is write-only in the public serializer: `POST` still accepts and stores it, no public response returns it. Staff moderation (`AdminBlogCommentSerializer`) still shows it |
| R21 | ✅ Fixed (2026-12-08) | `GET /public/reviews/` returned clients' full names (or their username when no name was set), and with no `service_id` every review on the site | `PublicServiceReviewListView` (`apps/services/views.py`) | Project reviewers go through `apps.users.services.mask_reviewer_name`, like seller profiles: "Sarah K.", or "Client" with no first name; the username is never used. Curated `ServiceReview` testimonials keep the `client_name` staff typed |
| R22 | ✅ Fixed (2026-12-08) | A public comment's avatar was looked up by the email the commenter typed, so anyone could post under a registered member's email and show that member's uploaded avatar next to their own words | `BlogCommentSerializer.get_author_avatar_url` (`apps/cms/serializers.py`), `PublicBlogCommentListView.post` | `BlogComment.author` (`cms.0007`) is set from `request.user` only when the POST is signed in, never from the payload, and is the only source of the avatar. `api.createBlogComment` now sends the token when signed in. Older comments have no `author` and show initials (no backfill: an email match is exactly what can be spoofed). The placeholder URL now encodes the name |
| R19 | ✅ Fixed (2026-12-07) | `ProjectDetailSerializer` (the client and seller project detail) returned every activity entry, including staff-only internal notes (`📝 Note: …`), to the client and the assigned seller. It also returned `seller_review`, the seller's private review of the client, to that client | `apps/projects/serializers.py`, `apps/projects/models.py` (`ActivityLog.NOTE_PREFIX`) | `get_activities` drops notes unless the viewer is staff; `get_seller_review` is `null` unless the viewer is staff or the assigned seller. Note deletion now matches the prefix exactly (`startswith`). Tests: `apps.projects.tests.ProjectDetailPrivacyTests` |
| R23 | Medium (accepted, pre-launch only) | With demo mode on in production (`ENABLE_DEMO_LOGIN`), anyone can open the admin as `demo-admin` and **read** everything staff can: real leads, clients, projects, invoices and chats. Writes are refused (`DemoGuardMiddleware`, chat sockets) | `POST /auth/demo-login/`, `apps/users/demo.py` | Owner decision 2026-12-11. Set `ENABLE_DEMO_LOGIN=false` before real customer data arrives, and at launch ([15-deployment.md §11](15-deployment.md#11-demo-mode-pre-launch)) |

## 11. Security checklist for PRs

- [ ] New endpoint sets `permission_classes` explicitly
- [ ] Querysets filter by the owner for client and seller endpoints
- [ ] No secrets, tokens or personal data in logs or responses
- [ ] User input that ends up in HTML (markdown) is sanitized
- [ ] File uploads check type and size
- [ ] Money is calculated server-side, in cents
