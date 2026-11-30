---
name: security-check
description: Project-specific security checklist to run after ANY backend change in this Django project (views, serializers, services, urls, settings, consumers, payments) and before reporting done — permissions, ownership filters, server-side prices, secrets, uploads, throttling, known risks R1–R9. Use also when asked "is this secure?" or when fixing a security issue.
---

# Security check

Reference: [docs/10-auth-security.md](../../../docs/10-auth-security.md). This complements the built-in `/security-review` (broader, branch-wide). This skill is the quick per-change gate.

## 1. Checklist for the changed code
| # | Check | How |
|---|---|---|
| 1 | Every new or changed view sets `permission_classes` explicitly | Read the view. The DRF default is `IsAuthenticated`, but be explicit |
| 2 | `/admin/...` views use `IsStaffUser` | `grep -n "class Admin" -A4 backend/apps/<app>/views.py` |
| 3 | Client and seller querysets filter by owner (`client__user=request.user`, `assigned_to=request.user`, `seller_user=request.user`) | Read `get_queryset()`. Without it, IDs can be enumerated |
| 4 | Object lookups go through the filtered queryset, not `Model.objects.get(pk=…)` | Read |
| 5 | Prices and amounts come from DB records in cents, never from `request.data` | Grep `request.data.get("price"` / `amount` |
| 6 | No hardcoded passwords, keys or tokens. Secrets come from `os.getenv` | `grep -rnE "password=\"|sk_(live|test)_|whsec_" backend/apps` |
| 7 | No secrets or PII in logs, prints or error responses | Grep `print(` and `logger.` in changed files |
| 8 | Uploads check type and size | Serializer `validate_<field>` |
| 9 | Public POST endpoints (leads, comments, guest chat, register, login) are throttled | `throttle_classes` / `DEFAULT_THROTTLE_RATES` |
| 10 | User markdown or HTML is sanitized before rendering | Frontend `react-markdown` without `rehype-raw`. Backend `markdown` output escaped |
| 11 | Stripe webhook changes keep `construct_event` signature verification | Read `StripeWebhookView` |
| 12 | WebSocket consumers check thread ownership or staff before `group_add` | Read the consumer `connect()` |
| 13 | New settings are env-driven and documented in `.env.example` + docs/14 | Read the diff |
| 14 | A role-permission test exists for each new endpoint | `write-tests` skill |

## 2. Known risks — has this change touched or fixed one?
Re-check them when you edit nearby code, and update their status in docs/10 when one is fixed:
- **R1** `"clientpass"` hardcoded password in `PublicPaymentSessionCreateView` → `grep -rn clientpass backend/apps`
- **R2** marketplace `price` taken from the client
- **R3** `frontend/proxy.js` checks only that the cookie exists
- **R4** tokens in `localStorage`
- **R5** `?token=` query auth
- **R6** no throttling
- **R7** auto-approved blog comments
- **R8** refresh tokens not rotated
- **R9** private media served without authentication

## 3. Output
List each check as ✅ / ❌ / n/a with a one-line reason. Fix every ❌ before calling the task done. If a fix is out of scope, say so plainly and add it to the docs/10 risks table.
