# ADR-0005: SimpleJWT authentication with server-side session tracking

- **Status:** Accepted (as-built), with planned hardening
- **Date:** 2026-11-30

## Context
The frontend and API run on different subdomains. The browser calls the API directly and also opens WebSockets. Users want to see and revoke their sessions, and to use 2FA and Google sign-in.

## Decision
- SimpleJWT access (60 min) and refresh (7 days) tokens.
- Each refresh token is also stored in `users.RefreshToken` (UA, IP, revoked flag) to power **Active Sessions** and revocation.
- `CookieJWTAuthentication` accepts the Bearer header, then the `admin_session` cookie, then `?token=`. (Update 2026-12-11: the `?token=` fallback was removed for HTTP together with the print pages; invoice PDFs use the Bearer header. WebSockets still take `?token=`, see R5.)
- TOTP 2FA (pyotp) and Google ID-token verification issue the same tokens.

## Consequences
- ✅ Stateless request auth that works the same for REST and WebSockets.
- ✅ Users can revoke sessions.
- ⚠️ Tokens in `localStorage` can be read by XSS. A query-string token can end up in logs.
- **Planned:** move tokens to httpOnly Secure cookies set by the API, turn on refresh rotation and blacklisting, and verify the token in `proxy.js` (see [10-auth-security.md](../10-auth-security.md#10-known-risks)).

## Alternatives considered
- **Django session cookies**: simplest, but awkward across subdomains and for WebSockets.
- **Auth provider (Auth0, Clerk)**: less code, but costs money and makes the user model depend on a vendor.
