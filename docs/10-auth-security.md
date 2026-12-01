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
1. `POST /auth/token/`: Django `authenticate()` checks the password.
2. If `otp_enabled and otp_verified`, an `otp` must be present and pass `pyotp.TOTP(secret).verify()`.
3. SimpleJWT issues `access` and `refresh`. The refresh token is saved with its user agent and IP, and the response includes the serialized `user`.
4. The frontend saves the tokens (see [07-frontend.md §4](07-frontend.md#4-auth-on-the-client)).

**Refresh**: `POST /auth/token/refresh/` (`CustomTokenRefreshView`) rejects refresh tokens that are revoked in `RefreshToken`.

**Sessions**: `/auth/sessions/` lists stored refresh tokens. Revoking one sets `is_revoked=True` and `revoked_at`. "Revoke all" keeps the current session.

## 3. Request authentication (`apps/users/authentication.py`)

`CookieJWTAuthentication` accepts a token from, in order:
1. The `Authorization: Bearer` header
2. The `admin_session` cookie
3. The `?token=` query parameter, only when neither of the above is present (for print pages)

> Tokens in query strings can end up in server logs and browser history. Keep `?token=` limited to print views, and consider short-lived single-purpose tokens there.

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
| Frontend | `proxy.js` checks only that the cookie exists on `/admin/*`. The real enforcement is the API |

## 7. Transport, CORS and cookies

| Setting | Production value |
|---|---|
| HTTPS | Terminated at the reverse proxy. Set `SECURE_SSL_REDIRECT=True` if Django sees HTTPS |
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
| R1 | ✅ Fixed (2026-12-01) | Guest checkout created users with the hardcoded password `"clientpass"` | `apps/billing/services.py` `create_guest_client` | Guest accounts now get an unusable password and set one from Settings → Security (no current password needed). Migration `users.0003` locked every non-staff account that still had `clientpass`. A guest using an email that already has an account gets 409 and must sign in. **Remaining gap:** no emailed password-reset link yet, so a guest who never sets a password can only get back in with Google sign-in (see P1 transactional email). The sign-in page's "Forgot password?" now says this and offers Google or emailing us; it used to fake a "reset link sent" screen |
| R2 | ✅ Fixed (2026-12-01) | The marketplace order trusted `price` from the client | `apps/billing/services.py` `resolve_tier_price`, also `PublicServiceOrderView` | The client sends `service` + `tier` key; the price comes from `Service.tiers[tier].price` in integer cents. Any client `price` is ignored |
| R3 | High | Next.js `/admin/*` guard checks only that the cookie exists | `frontend/proxy.js` | Verify the JWT signature and `is_staff` (or call `/auth/me/`) |
| R4 | Medium | Tokens are kept in `localStorage`, which is readable by XSS | `lib/api.js` | Move to httpOnly, Secure, SameSite cookies set by the API |
| R5 | Medium | `?token=` query authentication | `CookieJWTAuthentication` | Short-lived print tokens |
| R6 | Medium | No rate limiting on login, register, leads or comments | DRF | DRF throttling (`AnonRateThrottle`, `ScopedRateThrottle`). The pattern now exists: client chat sends use scope `chat_upload` (30/hour) |
| R7 | Medium | Blog comments are auto-approved (`is_approved=True`) | `cms.BlogComment` | Moderation queue or spam filter |
| R8 | Low | Refresh tokens aren't rotated | `SIMPLE_JWT` | `ROTATE_REFRESH_TOKENS=True` + blacklist |
| R9 | Low | Media is served by Django without access control. Project files are reachable by anyone with the URL | `config/urls.py` | Serve private files through an authenticated view or signed URLs |
| R10 | Medium | `/auth/register/` doesn't run `AUTH_PASSWORD_VALIDATORS`, so any password (even 1 character) is accepted. The sign-up form now requires 8+ characters with a capital, a small letter, a number and a symbol, plus a confirmation, but that's client-side only | `UserRegisterSerializer` | Call `django.contrib.auth.password_validation.validate_password` in the serializer and return its messages as field errors |

## 11. Security checklist for PRs

- [ ] New endpoint sets `permission_classes` explicitly
- [ ] Querysets filter by the owner for client and seller endpoints
- [ ] No secrets, tokens or personal data in logs or responses
- [ ] User input that ends up in HTML (markdown) is sanitized
- [ ] File uploads check type and size
- [ ] Money is calculated server-side, in cents
