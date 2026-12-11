# API Reference

|                       |                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Base URL (local)      | `http://localhost:8000`                                                                                 |
| Base URL (production) | `https://api.drpythonsolutions.com`                                                                     |
| Prefix                | **None.** Resources sit at the root (`/auth/…`, `/public/…`). The old README's `/api/…` paths are wrong |
| Format                | JSON. Uploads are `multipart/form-data`                                                                 |
| Interactive docs      | Swagger `/docs/`, ReDoc `/redoc/`, OpenAPI schema `/api/schema/`                                        |

The interactive docs come from the code and are the authority for request and response schemas. This page is the map, plus examples for the most-used calls.

## Authentication

Send the access token in any one of these ways (checked in this order by `CookieJWTAuthentication`):

1. `Authorization: Bearer <access>` (preferred)
2. `admin_session` cookie

A token in the URL (`?token=`) is not accepted over HTTP (only the WebSockets below take one).

The access token lasts 60 minutes and the refresh token 7 days. The default permission is **authenticated**. Endpoints marked _Public_ opt out.

**Legend.** Auth: 🌐 public · 🔑 any logged-in user · 👤 client (own data) · 🧑‍💻 seller (own data) · 🛡️ staff

---

## 1. Auth & account — `apps/users`

| Method      | Path                               | Auth | Description                                                      |
| ----------- | ---------------------------------- | ---- | ---------------------------------------------------------------- |
| POST        | `/auth/register/`                  | 🌐   | Create an account and get tokens. Password must pass `AUTH_PASSWORD_VALIDATORS` (8+ chars, a capital, a small letter, a number, a symbol, not common, not like the username/email/name); errors on `password`. Throttled 10/hour (`auth_register`) |
| POST        | `/auth/token/`                     | 🌐   | Log in (`username` takes a username **or an email**, `password`, optional `otp`). Throttled 10/min (`auth_login`) |
| POST        | `/auth/demo-login/`                | 🌐   | Demo mode only (`ENABLE_DEMO_LOGIN`; 404 otherwise). `{role: "admin" \| "client" \| "seller"}` → tokens for the primary demo account (503 until `seed_demo_data` has run). Throttled 30/min (`auth_demo_login`) |
| POST        | `/auth/token/refresh/`             | 🌐   | `{refresh}` → `{access}`. Fails for revoked sessions             |
| POST        | `/auth/logout/`                    | 🔑   | Revoke the refresh token (`refresh` in the body or cookie)       |
| POST        | `/auth/google/`                    | 🌐   | `{credential: <Google ID token>}` → tokens. Throttled 10/min (`auth_login`, shared with `/auth/token/`) |
| GET / PATCH | `/auth/me/`                        | 🔑   | Current user (includes `has_usable_password`). PATCH updates the profile (multipart for `avatar`) |
| GET         | `/auth/check-username/?username=x` | 🌐   | `{available, message?}`. Throttled 60/min (`username_check`) |
| POST        | `/auth/change-password/`           | 🔑   | Change password `{old_password, new_password, confirm_password}`. `old_password` is skipped when the account has no usable password (guest checkout). `new_password` must pass the same validators as sign-up; a mismatch is reported on `confirm_password` |
| POST        | `/auth/switch-role/`               | 🔑   | `{active_role: "buyer" \| "seller"}`                             |
| POST        | `/auth/become-seller/`             | 🔑   | Create a seller profile and grant the seller role                |
| POST        | `/auth/become-buyer/`              | 🔑   | Grant the buyer role                                             |
| POST        | `/auth/otp/generate/`              | 🔑   | Create a TOTP secret and return a QR code                        |
| POST        | `/auth/otp/verify/`                | 🔑   | `{otp}`. Turns on 2FA                                            |
| POST        | `/auth/otp/disable/`               | 🔑   | `{otp, refresh_token}`. Turn off 2FA and revoke every other session (the `refresh_token` one is kept) |
| GET/POST    | `/auth/sessions/`                  | 🔑   | List active sessions. POST `{refresh_token}` so the caller's own is marked `is_current` |
| POST        | `/auth/sessions/{id}/revoke/`      | 🔑   | Revoke one session                                               |
| POST        | `/auth/sessions/revoke-all/`       | 🔑   | `{refresh_token}`. Revoke every session except that one (400 without it) |

### Example — login

```http
POST /auth/token/
Content-Type: application/json

{ "username": "johnsmith", "password": "SecurePass123", "otp": "123456" }
```

`200 OK`

```json
{
  "access": "eyJ...",
  "refresh": "eyJ...",
  "user": {
    "id": 42,
    "username": "johnsmith",
    "email": "john@example.com",
    "first_name": "John",
    "last_name": "Smith",
    "is_staff": false,
    "avatar": "https://api.drpythonsolutions.com/media/avatars/john.jpg",
    "otp_enabled": true,
    "user_role": "buyer",
    "active_role": "buyer",
    "chat_thread_id": 7
  }
}
```

Errors: `401 {"detail": "2FA required", "requires_otp": true}` · `400 {"otp": ["Invalid OTP"]}` · `401 {"detail": "No active account found with the given credentials"}`

### Example — register

```json
POST /auth/register/
{ "username": "johnsmith", "email": "john@example.com", "password": "SecurePass123",
  "first_name": "John", "last_name": "Smith" }
```

`201 Created` returns `{access, refresh, user}`. `400` returns field errors, for example `{"email": ["user with this email address already exists."]}`.

---

## 2. Services — `apps/services`

| Method               | Path                                                         | Auth | Description                                                  |
| -------------------- | ------------------------------------------------------------ | ---- | ------------------------------------------------------------ |
| GET                  | `/public/services/`                                          | 🌐   | List. Query: `category`, `search`, `featured=true`, `seller` (public seller slug), ordering. Rows include `created_at` and `updated_at` (the sitemap's `lastmod`) |
| GET                  | `/public/services/categories/` (alias `/public/categories/`) | 🌐   | Categories. Query: `type`                                    |
| GET                  | `/public/services/{id-or-slug}/`                             | 🌐   | Detail (tiers, FAQs, roadmap, reviews)                       |
| POST                 | `/public/services/{id-or-slug}/favorite/`                    | 🔑   | Toggle favorite                                              |
| GET                  | `/public/reviews/`                                           | 🌐   | Service reviews (testimonials). Project reviewers are shown as "First L." (or "Client"), never a full name or username |
| GET                  | `/public/sellers/`                                           | 🌐   | Public seller directory, an unpaginated array of cards `{slug, name, title_headline, skills, seller_level, rating, reviews_count, avatar_url, joined_at, completed_projects, services_count}` (`services_count` = live services: published and approved). Query: `search` (name, headline, skills), `skill` (whole skill, case-insensitive), `level`, `ordering` = `-rating` (default) \| `-completed_projects` \| `-joined_at`. Only `SellerProfile.objects.public()` |
| GET                  | `/public/sellers/facets/`                                    | 🌐   | `{skills: [{name, count}], levels: []}` across public sellers, for the directory filters |
| GET                  | `/public/sellers/{slug}/`                                    | 🌐   | Profile: card fields plus `bio`, `languages`, `timezone`. Never email, hourly rate, status or ids. 404 unless public |
| GET                  | `/public/sellers/{slug}/reviews/`                            | 🌐   | Client reviews of the seller's projects, paged `{count, next, previous, results}` (10 per page, `page_size` ≤ 30). Reviewer is `reviewer_name` "First L." + `reviewer_avatar`; `service_title`/`service_slug` only for a live service |
| POST                 | `/public/sellers/{slug}/contact/`                            | 🌐   | `{client_name, client_email, title, description, estimated_budget?}` → a `Lead` with `seller` set. Throttled 10/hour (`public_lead`). 404 unless public |
| GET                  | `/client/services/favorites/`                                | 🔑   | My favorite services                                         |
| GET POST             | `/admin/services/`                                           | 🛡️   | ViewSet: list and create. Rows (and detail) include `orders_count`: projects ordered from the service that were paid, at least in part, and not cancelled |
| GET PUT PATCH DELETE | `/admin/services/{id}/`                                      | 🛡️   | ViewSet: detail. Writes: see *Service write payload* below    |
| POST                 | `/admin/services/{id}/review/`                               | 🛡️   | Review a seller's listing: `{"decision": "approve"}` (approved and published) or `{"decision": "reject", "note": "…"}` (note required, ≤ 2,000 characters; unpublished). Returns the service |
| POST                 | `/admin/services/upload-image/`                              | 🛡️   | Multipart `file`. JPEG, PNG, WebP or GIF (detected from the bytes), ≤ 5 MB, stored as `services/YYYY/MM/<uuid>.<ext>`. Returns `url` (relative) and `image_url` (absolute); 400 `{"file": ["…"]}` otherwise |

### Example — service list item

```json
{
  "id": "SVC-001",
  "title": "Industrial Web Scraping",
  "slug": "industrial-web-scraping",
  "category": "Development",
  "seller": {
    "name": "Dr Python",
    "avatar": null,
    "level": "Top Rated Seller",
    "rating": 4.9,
    "reviews": 28
  },
  "rating": 4.9,
  "reviews_count": 28,
  "price": 299,
  "image": "https://api.drpythonsolutions.com/media/services/scraping.jpg",
  "gallery": ["https://…/img1.jpg"],
  "badges": ["Premium"],
  "isNew": false,
  "delivery": "Up to 5 days",
  "views": 1420,
  "features": ["Proxy rotation", "Full source code"],
  "roadmap": [
    { "step": 1, "title": "Discovery", "desc": "We analyze the target site…" }
  ],
  "faqs": [
    { "q": "Can you scrape JavaScript sites?", "a": "Yes, with Playwright." }
  ],
  "tiers": {
    "basic": {
      "name": "Basic",
      "price": 299,
      "delivery": 3,
      "revisions": 1,
      "features": ["Single target site"]
    },
    "standard": {
      "name": "Standard",
      "price": 699,
      "delivery": 5,
      "revisions": 2,
      "features": ["Up to 5 sites"]
    },
    "premium": {
      "name": "Premium",
      "price": 1499,
      "delivery": 10,
      "revisions": 5,
      "features": ["Unlimited sites"]
    }
  },
  "is_featured": true,
  "is_published": true,
  "created_at": "2026-05-01T09:00:00Z"
}
```

### Service write payload (admin and seller editor)

`POST /admin/services/`, `PATCH /admin/services/{id}/`, and the same on `/seller/services/`. Only these fields are written; anything else (`rating`, `reviews_count`, `views_count`, `slug`, `seller_*`) is ignored. `is_published`, `is_featured` and `badges` are staff-only (ignored on `/seller/services/`). Rules and the review workflow live in `apps/services/services.py`.

**Review.** A seller's create is saved as `approval_status: "pending"`, `is_published: false`. A seller PATCH that changes anything sets it back to `pending` (and unpublishes) and clears `review_note`; a PATCH with no changes leaves it alone. Staff creates are `approved`. Staff can't set `is_published: true` on a listing that isn't approved (400 `{"is_published": ["Approve this service before publishing it."]}`). Admin and seller reads add `approval_status`, `review_note`, `submitted_at`, `reviewed_at`, `seller_username` (`updated_at` is in every read, public included). Public endpoints and checkout only see approved, published services.

```json
{
  "title": "Data pipeline",
  "category_name": "Data & Automation",
  "delivery_time": "Up to 5 days",
  "description": "≤ 500 characters",
  "long_description": "## Markdown",
  "features": ["≤ 20 items, ≤ 150 characters each"],
  "faqs": [{ "q": "≤ 300", "a": "≤ 3000" }],
  "roadmap": [{ "title": "Scope", "desc": "" }],
  "tiers": {
    "basic": { "name": "Basic", "price": 149.5, "delivery_time": "3 days", "revisions": 1, "description": "", "features": [] }
  },
  "cover_image_url": "https://…",
  "gallery": ["https://…"],
  "is_published": true,
  "is_featured": false,
  "badges": ["≤ 6, staff only"]
}
```

- `tiers`: at least one of `basic`, `standard`, `premium`. `price` is dollars (> 0, ≤ 1,000,000, at most 2 decimals) and is stored as a JSON number; checkout converts it to cents (`resolve_tier_price`). `revisions` is 0–100. Older `title` / `desc` / `delivery` keys are read and saved under the new names.
- `roadmap` steps are renumbered 1..n in the order sent. `cover_image_url` and each of the up to 12 `gallery` entries is an `http(s)` URL or a path on this site (`/media/…` from an upload, `/images/…` from the frontend's public folder; older listings store these). `//host/…`, `..`, `javascript:`, `data:` and `blob:` are refused with "This image can't be used. Upload it again or remove it." (`services.clean_image_ref`).
- Errors: `{"title": ["…"]}`, list errors as `{"faqs": ["Add at most 20 questions."]}`, and tier errors nested by tier and field: `{"tiers": {"premium": {"price": ["The price must be more than $0."]}}}`.

---

## 3. Projects — `apps/projects`

| Method               | Path                                    | Auth | Description                                         |
| -------------------- | --------------------------------------- | ---- | --------------------------------------------------- |
| GET POST             | `/client/projects/`                     | 👤   | My projects. Rows include `status`, `paid_amount`, `seller_name`, `service_title`. POST `{kind, description (15–5000), budget?, timeline?}` is a signed-in client's /start-project request: a project in `needs_approval` with no seller and value 0 (staff 403; throttle `project_request` 10/hour) |
| POST                 | `/client/projects/{id}/accept-delivery/` | 👤  | The project's client accepts a `delivered` project → `completed` (400 from any other status, 404 for another user's project) |
| GET PATCH            | `/client/projects/{id}/`                | 👤   | PATCH is either `{status: "cancelled"}` (refused once delivered, or for a paid order waiting for approval) or the brief `{description?, deadline?}`, only while `needs_approval`. Detail: milestones, files, activities, client, tags, invoices, proposals, reviews. Staff notes are left out of `activities` and `seller_review` is `null` for the client (R19) |
| GET POST             | `/client/projects/{id}/review/`         | 👤   | The project's own client reviews it once, after it is completed (404 for another user's project, 400 if not completed or already reviewed) |
| GET                  | `/client/projects/{id}/files/{pk}/`     | 👤   | File detail and download                            |
| GET                  | `/admin/stats/`                         | 🛡️   | KPIs, revenue, status, acquisition, map data        |
| GET                  | `/admin/activity/`                      | 🛡️   | Activity feed                                       |
| GET POST             | `/admin/projects/`                      | 🛡️   | List and create projects                            |
| POST                 | `/auth/timezone/`                       | 🔑   | `{ "timezone": "Asia/Dhaka" }`: the signed-in user's browser timezone (IANA name, validated), saved on their own client/seller profiles. Throttled 30/hour |
| GET PATCH PUT DELETE | `/admin/projects/{id}/`                 | 🛡️   | Project detail. PATCH takes `service` and `assigned_to` (seller or staff user id, or `null`), and as multipart `portfolio_image` (same rules as the seller endpoint). Becoming `completed` posts a chat message to the client. GET includes `client_review` and `seller_review` |
| POST                 | `/admin/projects/{id}/approve/`         | 🛡️   | `needs_approval` → `active`. `{assigned_to?}` assigns the seller in the same step; 400 if the project still has no seller |
| POST                 | `/admin/projects/{id}/decline/`         | 🛡️   | `{reason}` (5–1000): `needs_approval` → `cancelled`; the client is told why. A paid order is refunded by hand in Stripe |
| POST                 | `/admin/projects/{id}/milestones/`      | 🛡️   | Add a milestone                                     |
| PATCH DELETE         | `/admin/projects/{id}/milestones/{pk}/` | 🛡️   | Update (done, label, order) or delete               |
| POST                 | `/admin/projects/{id}/files/`           | 🛡️   | Upload a file (multipart `file`, `name`)            |
| DELETE               | `/admin/projects/{id}/files/{pk}/`      | 🛡️   | Delete a file                                       |
| POST                 | `/admin/projects/{id}/notes/`           | 🛡️   | Add an internal note to the activity log            |
| DELETE               | `/admin/projects/{id}/notes/{pk}/`      | 🛡️   | Delete a note                                       |
| GET                  | `/admin/reviews/`                       | 🛡️   | Project reviews                                     |
| GET PATCH DELETE     | `/admin/reviews/{review_id}/`           | 🛡️   | Moderate a review                                   |

### Example — review

```json
POST /client/projects/PRJ-001/review/
{ "rating_communication": 5, "rating_quality": 5, "rating_timeliness": 4,
  "comment": "Excellent work, delivered on time!", "accept_portfolio_image": true }
```

`201 Created` returns the review object (with `average_rating`). Ratings must be 1–5. `completion_image_url` sent by the client is ignored.

### Example — `/admin/stats/`

```json
{
  "active_projects": 12,
  "total_clients": 47,
  "total_leads": 89,
  "new_leads": 5,
  "mrr": 14200.0,
  "revenue_overview": [{ "name": "Aug", "revenue": 14200.0 }],
  "project_status": [
    { "name": "Completed", "count": 34 },
    { "name": "In Progress", "count": 12 }
  ],
  "client_acquisition": [{ "name": "Aug", "clients": 8 }],
  "map_data": [
    {
      "id": "CLT-001",
      "name": "John Smith",
      "country": "United States",
      "coordinates": [-100.0, 40.0],
      "projectsCount": 3,
      "investedAmount": 7500.0
    }
  ]
}
```

---

## 4. Billing — `apps/billing`

Money fields end in `_cents` and are integers.

### Client

| Method | Path                                               | Auth | Description                                                  |
| ------ | -------------------------------------------------- | ---- | ------------------------------------------------------------ |
| GET    | `/client/projects/{id}/invoices/`                  | 👤   | Invoices for a project (drafts hidden)                       |
| GET    | `/client/projects/{id}/invoices/{pk}/`             | 👤   | Invoice with line items                                      |
| GET    | `/client/invoices/{pk}/pdf/`                       | 👤   | The invoice as `application/pdf` (ReportLab, `apps/billing/pdf.py`): logo, number, issued/due/paid dates, client, seller, project and service, line items, total, amount paid and due, and a status stamp. `?download=1` sends it as an attachment (`invoice-<number>.pdf`); otherwise inline. Only the buyer's own invoices (404 for anyone else; staff may read any). `Cache-Control: private, no-store` |
| POST   | `/client/projects/{id}/invoices/{pk}/checkout/`    | 👤   | Create a Stripe Checkout session and get `{url}`             |
| POST   | `/client/projects/{id}/invoices/{pk}/sync-stripe/` | 👤   | Pull the session status from Stripe (backup for the webhook) |
| GET    | `/client/projects/{id}/proposals/`                 | 👤   | Proposals                                                    |
| GET    | `/client/projects/{id}/proposals/{pk}/`            | 👤   | Proposal detail                                              |
| POST   | `/client/projects/{id}/proposals/{pk}/respond/`    | 👤   | `{action: "accept" \| "reject"}`                             |

### Public and webhooks

| Method | Path                        | Auth             | Description                                                                                                                                                          |
| ------ | --------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/payments/create-session/` | 👤               | Marketplace order, signed in only: `{service (id or slug), tier (basic\|standard\|premium)}` creates the project (linked to the service, assigned to its seller, `needs_approval`) and its invoice, and returns `{url, project_id}`. Priced server-side from the tier. 401 signed out, 403 staff, 400 unknown tier or your own service, 404 unknown/unpublished service, 503 Stripe not configured |
| POST   | `/billing/stripe/webhook/`  | Stripe signature | `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`                                                 |

### Admin (per project)

| Method           | Path                                                     | Description               |
| ---------------- | -------------------------------------------------------- | ------------------------- |
| GET POST         | `/admin/projects/{id}/proposals/`                        | List and create proposals |
| GET PATCH DELETE | `/admin/proposals/{pk}/`                                 | Proposal detail           |
| POST             | `/admin/proposals/{pk}/send/`                            | Mark sent                 |
| GET POST         | `/admin/projects/{id}/invoices/`                         | List and create invoices  |
| GET PATCH DELETE | `/admin/projects/{id}/invoices/{pk}/`                    | Invoice detail            |
| POST             | `/admin/projects/{id}/invoices/{pk}/send/`               | Mark sent                 |
| POST             | `/admin/projects/{id}/invoices/{pk}/mark-paid/`          | Mark paid by hand         |
| POST             | `/admin/projects/{id}/invoices/{pk}/mark-unpaid/`        | Undo paid                 |
| GET              | `/admin/invoices/{pk}/pdf/`                              | The invoice PDF (same document and `?download=1` as the client route) |
| GET POST         | `/admin/projects/{id}/invoices/{invoice_id}/items/`      | Line items                |
| PATCH DELETE     | `/admin/projects/{id}/invoices/{invoice_id}/items/{pk}/` | Line item                 |

### Admin (global)

| Method           | Path                                       | Description                     |
| ---------------- | ------------------------------------------ | ------------------------------- |
| GET              | `/admin/invoices/`                         | All invoices (filter by status) |
| GET PATCH DELETE | `/admin/invoices/{pk}/`                    | Detail                          |
| POST             | `/admin/invoices/{pk}/mark-paid/`          | Mark paid                       |
| POST             | `/admin/invoices/{pk}/mark-unpaid/`        | Undo paid                       |
| POST             | `/admin/invoices/{pk}/send/`               | Mark sent                       |
| GET POST         | `/admin/invoices/{invoice_id}/items/`      | Line items                      |
| PATCH DELETE     | `/admin/invoices/{invoice_id}/items/{pk}/` | Line item                       |
| GET              | `/admin/proposals/`                        | All proposals                   |
| GET              | `/admin/payments/`                         | All payments                    |
| GET              | `/admin/billing/stats/`                    | Revenue, MRR, pending           |

All admin billing endpoints are 🛡️.

### Example — invoice

```json
{
  "id": 12,
  "number": "INV-0012",
  "status": "sent",
  "currency": "usd",
  "amount_total_cents": 125000,
  "due_date": "2026-12-15",
  "issued_at": "2026-11-30T10:00:00Z",
  "paid_at": null,
  "notes": "",
  "items": [
    {
      "id": 1,
      "description": "Scraper development",
      "quantity": 1,
      "unit_amount_cents": 125000,
      "amount_cents": 125000
    }
  ]
}
```

---

## 5. Seller — `apps/users/seller_views.py` (🧑‍💻)

| Method                      | Path                                                                    | Description                 |
| --------------------------- | ----------------------------------------------------------------------- | --------------------------- |
| GET                         | `/seller/stats/`                                                        | Earnings and project counts |
| GET                         | `/seller/projects/`                                                     | Projects assigned to me. Unpaid orders still waiting for approval (abandoned checkouts) are left out |
| POST                        | `/seller/projects/{id}/approve/` · `/decline/` · `/deliver/`            | Approve a paid order (`needs_approval` → `active`), decline it with `{reason}` (→ `cancelled`, refund due), or mark an active project delivered (→ `delivered`; the client then accepts) |
| GET PATCH                   | `/seller/projects/{id}/`                                                | Project detail. PATCH takes `stage`, `status` (`active`, `on_hold` or `cancelled` only; nothing while the project needs approval, and not the Complete stage), `completion_image_url` and, as multipart, `portfolio_image` (JPEG/PNG/WebP/GIF by its bytes, ≤ 5 MB, stored as `portfolio_images/<uuid>.<ext>`). **Mark delivered** uploads the optional image, then POSTs `deliver/`. GET leaves staff notes out of `activities` (R19) |
| GET POST                    | `/seller/projects/{id}/review/`                                         | The assigned seller reviews the client once, after the client's review. GET returns `{ client_reviewed, review }` |
| POST · PATCH DELETE         | `/seller/projects/{id}/milestones/` · `/{pk}/`                          | Milestones                  |
| POST · DELETE               | `/seller/projects/{id}/files/` · `/{pk}/`                               | Files                       |
| POST · GET PATCH DELETE     | `/seller/projects/{id}/proposals/` · `/{pk}/`                           | Proposals. POST `{ title, body_md, amount? }` (dollars) rewrites and sends the project's latest proposal, or creates one; 400 if the client already accepted it. PATCH writes only `title`, `body_md`, `amount_cents`, and only while draft or sent (R18). DELETE: drafts only |
| POST                        | `/seller/projects/{id}/proposals/{pk}/send/`                            | Send a proposal             |
| POST · GET PATCH DELETE     | `/seller/projects/{id}/invoices/` · `/{pk}/`                            | Invoices. POST `{ items: [{ description, quantity, unit_amount }], due_date?, notes? }` creates a sent invoice (built as a draft and sent once the total is known, in one transaction); `unit_amount` is dollars, rounded to cents with `Decimal` (19.99 → 1999). A bad quantity or amount is a 400 and nothing is created. PATCH `/{pk}/` writes only `due_date`, `notes` (status, payment fields and totals are read-only, R18) and is a 400 once the invoice is paid or void or a checkout is pending. DELETE: drafts only |
| POST                        | `/seller/projects/{id}/invoices/{pk}/send/`                             | Send an invoice             |
| GET POST · PATCH DELETE     | `/seller/projects/{project_id}/invoices/{invoice_id}/items/` · `/{pk}/` | Line items `{ description, quantity, unit_amount_cents }`; `amount_cents` and the invoice total are computed. Same editable rule as the invoice. 404 unless the invoice is on the URL's project and one of the seller's projects |
| GET POST · GET PATCH DELETE | `/seller/services/` · `/{id}/`                                          | My services (`seller_user` = you; staff see all). Same payload as admin without `is_published`, `is_featured` and `badges`; creates and changes wait for staff review; no PUT |
| POST                        | `/seller/services/upload-image/`                                        | Image upload, same rules as `/admin/services/upload-image/`. Also used by the seller portfolio and blog tabs |
| GET POST · GET PATCH DELETE | `/seller/portfolio/` · `/{id}/`                                         | My portfolio                |
| GET POST · GET PATCH DELETE | `/seller/blog/` · `/{id}/`                                              | My blog posts. Same fields as the admin journal, but `tags` is a list of names: a name matches an existing tag case-insensitively, any other name becomes a new tag, and blanks and repeats are dropped. At most 10 tags of up to 50 characters (400 otherwise). Leaving `tags` out of a PATCH keeps them. The response has the read shape (`tags: [{ id, name }]`) |
| GET PATCH                   | `/seller/profile/`                                                      | My public profile. PATCH writes `display_name`, `title_headline`, `bio`, `skills` (≤ 15, ≤ 40 chars, deduped), `languages` (≤ 8, level `basic` \| `conversational` \| `fluent` \| `native`), `slug` (3–60 lowercase letters, numbers, single hyphens; unique; not reserved), `is_public`. Read-only: `hidden_by_staff`, `status`, `seller_level`, `rating`, `reviews_count`. Response adds `is_visible` and `hidden_reason` (`not_public`, `hidden_by_staff`, `status_<status>`, `account_inactive`, `no_slug`). 404 for staff with no seller profile |
| GET                         | `/seller/leads/`                                                        | Leads sent from my public profile, newest first (read-only) |
| GET                         | `/seller/tags/`                                                         | Every tag `[{ id, name }]` by name, unpaginated, for the blog editor's suggestions. Read-only: renaming, merging and deleting stay on `/admin/cms/tags/` |

---

## 5a. Notifications — `apps/notifications`

One set per dashboard. `/client/…` is the buyer dashboard (👤 any signed-in user); `/seller/…` needs a seller profile or staff (🧑‍💻). You only ever see your own notices for that role; any other id is a 404.

| Method | Path | Description |
|---|---|---|
| GET | `/client/notifications/` · `/seller/notifications/` | Newest first, 20 per page (`?page=`, `?page_size=` ≤ 50) → `{count, next, previous, results: [{id, kind, title, body, link, is_read, read_at, created_at}]}` |
| GET | `/{client\|seller}/notifications/unread-count/` | `{unread}` |
| POST | `/{client\|seller}/notifications/{id}/read/` | Mark one read; returns it |
| POST | `/{client\|seller}/notifications/read-all/` | Mark all read → `{marked}` |

Who gets what: the client hears about invoices sent and paid, proposals sent, stage or status changes made by staff or the seller, completed milestones and the seller's review. The assigned seller hears about invoices paid, proposals answered, a client cancel, the client's review, and changes staff make to the project. Staff get none (the admin has its own unread counts); nobody is told about their own action.

---

## 6. Clients and sellers (admin) — 🛡️

| Method           | Path                   | Description                  |
| ---------------- | ---------------------- | ---------------------------- |
| GET              | `/admin/clients/`      | Client list (search, status) |
| GET PATCH DELETE | `/admin/clients/{id}/` | Client profile (CLT-NNN)     |
| GET              | `/admin/sellers/`      | Seller list (now includes `slug`, `is_public`, `hidden_by_staff`, `languages`, read-only) |
| GET PATCH        | `/admin/sellers/{id}/` | Seller profile (SLR-NNN): the `/seller/profile/` fields plus `seller_level`, `status`, `hourly_rate`, `hidden_by_staff` (force-hide). `is_public` stays the seller's choice |

---

## 7. CMS — `apps/cms`

| Method                      | Path                                  | Auth | Description                                                     |
| --------------------------- | ------------------------------------- | ---- | --------------------------------------------------------------- |
| GET                         | `/public/portfolio/`                  | 🌐   | Published portfolio. Rows include `created_at` and `updated_at` |
| GET                         | `/public/portfolio/{id-or-slug}/`     | 🌐   | Case study                                                      |
| GET                         | `/public/blog/`                       | 🌐   | Published posts. Rows include `published_at`, `created_at` and `updated_at` |
| GET                         | `/public/blog/{id-or-slug}/`          | 🌐   | Post (increments views)                                         |
| POST                        | `/public/blog/{id-or-slug}/like/`     | 🌐   | Like                                                            |
| GET POST                    | `/public/blog/{id-or-slug}/comments/` | 🌐   | Comments. POST `{author_name, author_email?, content, parent?}`. `author_email` is write-only: no public response returns it. A signed-in POST links the comment to the user (`author`, not settable from the body), and `author_avatar_url` is that user's avatar; otherwise it is an initials placeholder. POST throttled 10/hour (`blog_comment`); GET is not |
| GET POST · GET PATCH DELETE | `/admin/cms/tags/` · `/{pk}/`         | 🛡️   | Tech tags. Responses include `portfolio_count` and `blog_count`. A rename that matches another tag case-insensitively → 400 |
| POST                        | `/admin/cms/tags/{pk}/merge/`         | 🛡️   | `{"into": <tag id>}`: moves every case study and post to that tag, deletes this one, returns the target with counts. Same tag → 400 |
| GET POST · GET PATCH DELETE | `/admin/cms/portfolio/` · `/{id}/`    | 🛡️   | Portfolio. Write accepts `gallery` (≤ 12 http(s) URLs); read adds `gallery` and `cover_url` |
| GET POST · GET PATCH DELETE | `/admin/cms/blog/` · `/{id}/`         | 🛡️   | Blog. Write accepts `cover_image_url` and `gallery` (≤ 12); read adds `gallery`, `cover_url`, `comments_total`, `comments_hidden`, `author_full_name` |
| GET                         | `/admin/cms/blog/{id}/comments/`      | 🛡️   | Every comment on the post, hidden ones included (flat, newest first, with `parent` and `is_approved`) |
| PATCH DELETE                | `/admin/cms/comments/{pk}/`           | 🛡️   | Moderation: PATCH accepts only `{"is_approved": bool}` (hidden comments disappear from the public post). DELETE removes the comment and its replies |
| POST                        | `/admin/cms/upload-image/`            | 🛡️   | Multipart `file`. JPEG, PNG, WebP or GIF (detected from the bytes by Pillow), ≤ 5 MB, stored as `cms/YYYY/MM/<uuid>.<ext>`. Returns `url` (relative) and `image_url` (absolute; use this for URL fields). Bad type or size → 400 |

---

## 8. Leads — `apps/leads`

| Method           | Path                         | Auth | Description                                                         |
| ---------------- | ---------------------------- | ---- | ------------------------------------------------------------------- |
| POST             | `/public/leads/`             | 🌐   | `{client_name, client_email, title, description, estimated_budget}`. Throttled 10/hour (`public_lead`) |
| GET              | `/admin/leads/`              | 🛡️   | List (filter by status)                                             |
| GET PATCH DELETE | `/admin/leads/{id}/`         | 🛡️   | Detail and status update                                            |
| POST             | `/admin/leads/{id}/convert/` | 🛡️   | Convert into a client and project                                   |

---

## 9. Chat — `apps/chat`

### REST

| Method | Path                                          | Auth | Description                                             |
| ------ | --------------------------------------------- | ---- | ------------------------------------------------------- |
| GET    | `/client/communications/messages/`            | 👤   | My support thread history (created if missing). Optional `?limit=1..100&before=<message id>` → `{results, has_more}` (see below). **Marks nothing read** (it did until 2026-12-08). Kept for the current dashboard; new code uses `/client/chat/` |
| POST   | `/client/communications/send_message/`        | 👤   | Send (multipart `text` and/or `attachment`: images, PDF, TXT, CSV, DOCX, XLSX, ZIP, ≤ 10 MB, or a video (MP4, MOV, WebM) ≤ 50 MB; optional `reply_to`: a message id in your own thread, else 400). Throttled 30/hour (`chat_upload`). Broadcast over `ws/chat/` |
| GET    | `/client/communications/team-stats/`          | 👤   | Your own totals with us for the chat info card: `{team_timezone, client, seller}` (see below) |
| GET    | `/admin/communications/`                      | 🛡️   | Support threads of clients and sellers (client↔seller conversations are not listed) (unread count, last message). Summaries are subquery annotations: the query count doesn't grow with rows |
| GET    | `/admin/communications/{id}/`                 | 🛡️   | Thread                                                  |
| GET    | `/admin/communications/{id}/messages/`        | 🛡️   | History (marks the client's messages read). Optional paging as for the client endpoint; the admin inbox loads 50 at a time |
| POST   | `/admin/communications/{id}/send_message/`    | 🛡️   | Admin reply (same `text`/`attachment`/`reply_to` rules, broadcast live) |
| GET    | `/admin/communications/{id}/peer-stats/`      | 🛡️   | Info card for a client or seller. `{id}` is a thread id, `CLT-…`, `SLR-…` or a username; never creates a thread (404 unknown, 400 staff). `{user_id, name, email, joined_at, client, seller}` |
| DELETE | `/admin/communications/{id}/clear_messages/`  | 🛡️   | Clear history                                           |
| DELETE | `/admin/communications/{id}/delete_thread/`   | 🛡️   | Delete thread                                           |
| GET    | `/admin/direct-conversations/`                | 🛡️   | Client↔seller conversations that have messages, newest activity first, for dispute review. Each `{id, client, seller, message_count, last_message {text, timestamp, sender_role}, support, created_at, updated_at}`; `client` / `seller` are `{user_id, name, username, email, avatar, profile_id}` (the `CLT-` / `SLR-` id; a seller's name is their profile display name). `support` is the open support request or null: `{id, status: "pending" \| "joined", requested_by_id, requested_by_role: "client" \| "seller", reason, created_at, joined_at, joined_by_name}`. `?needs_support=1` lists only those with an open request. Two queries, however many rows. No clear or delete routes |
| POST   | `/admin/direct-conversations/{id}/join/`      | 🛡️   | Join a conversation whose support request is pending → `{support}` (status `joined`). Posts the system notice "Dr Python Support joined the conversation." 400 without a pending request |
| POST   | `/admin/direct-conversations/{id}/send_message/` | 🛡️ | Write as Dr Python Support (`sender_role: "staff"`), multipart or JSON: `text` and/or `attachment`, optional `reply_to`. **403 unless a request is `joined`**. Both parties get a message notice. Throttled like the other sends |
| POST   | `/admin/direct-conversations/{id}/resolve/`   | 🛡️   | Close the open request → `{support: null}`. Joined: "marked this as resolved and left", staff are read-only again. Pending: dismissed without joining ("Either of you can ask again"). 400 without an open request |
| GET    | `/admin/direct-conversations/{id}/messages/`  | 🛡️   | History of one client↔seller conversation, optional `?limit=&before=` paging as for the other histories. **Marks nothing read** and sends no receipt. A support thread id or a non-numeric id is a 404. Each read is logged (`apps.chat.views`, staff user id and thread id) |
| GET    | `/admin/guest-communications/`                | 🛡️   | Guest sessions: summary only (`page_url`, `timezone`, `country`, `unread_count`, `last_message` with its `id`), **no `messages`** |
| GET    | `/admin/guest-communications/{id}/`           | 🛡️   | Session with messages                                   |
| POST   | `/admin/guest-communications/{id}/reply/`     | 🛡️   | Reply to a guest                                        |
| POST   | `/admin/guest-communications/{id}/mark_read/` | 🛡️   | Mark read                                               |

**Client and seller conversations** ([ADR-0014](adr/0014-client-seller-conversations.md)). The same endpoints exist under `/client/chat/` (👤 any signed-in non-staff user) and `/seller/chat/` (👤 with a seller profile); the prefix is the dashboard mode. Staff get 403 here: they use the admin inbox.

| Method | Path | Description |
| ------ | ---- | ----------- |
| GET  | `…/chat/support/` | The support thread: `{thread_id (null until the first message), unread_count, last_message, staff_online}`. Creates nothing |
| POST | `…/chat/support/messages/` | Write to the team (`text` and/or `attachment`, optional `reply_to`). Creates the thread with the first message. The message's `sender_role` is the mode (`client` or `seller`) → `201 {thread_id, message}` |
| GET  | `…/chat/threads/` | Direct conversations on this side that have at least one message, newest first: `[{id, kind, other: {user_id, role, name, avatar, seller_id, seller_slug}, unread_count, last_message: {text, timestamp, sender_role, from_me, is_read}, support, updated_at}]`. `support` is the open support request or null (see `support-request/` below); its `reason` is shown only to whoever asked. Unread counts the other party's and Dr Python Support's messages, never system notices. A client sees sellers (`seller_slug` only while the profile is public), a seller sees clients (as "First L.") |
| GET  | `…/chat/threads/{id}/messages/` | History of one of the caller's threads (support or direct on this side), paged like the endpoints above. Marks nothing read |
| POST | `…/chat/threads/{id}/messages/` | Write in it. A seller can only answer: the thread must already exist, and only a client starts one |
| POST DELETE | `…/chat/threads/{id}/support-request/` | Direct conversations only. POST `{reason?}` (≤ 500 chars) asks Dr Python Support to join → 201 `{support}`; a system notice is posted and staff see "Needs support". 400 for a support thread or while a request is already open. DELETE withdraws a **pending** request → `{support: null}`; only the asker (403 for the other party, 400 once staff joined). Staff get 403; someone outside the conversation 404 |
| GET  | `…/chat/threads/{id}/peer/` | Direct conversations only (404 for a support thread or one you aren't in on this side). The other side and the orders between exactly these two people, for the details panel: `{role, user_id, name, avatar, country, timezone, joined_at, seller: {id, slug, headline, level, rating, reviews_count} \| null, orders: {active: [...], past: [...]}}`. Each order is `{id, title, status, value, paid_amount, deadline}`; `active` means needs approval, active, on hold or delivered. A client sees the seller (`slug` only while the profile is public, `country` null); a seller sees the client (`country`, `seller` null) |
| POST | `…/chat/threads/{id}/read/` | The conversation is on screen: mark the other side's messages read, send a read receipt if anything changed, and read its message notices → `{marked_read}` |
| GET  | `/client/chat/sellers/{SLR-id or slug}/` | `{seller: {seller_id, seller_slug, user_id, name, avatar}, thread_id}` for opening a conversation. 404 for a seller the client can't reach |
| POST | `/client/chat/sellers/{SLR-id or slug}/messages/` | Write to a seller, starting the conversation if needed → `201 {thread_id, message}`. Allowed for a public seller, the seller of one of the client's projects, or one they already talk to; anyone else is 404; writing to yourself is 400. A failed first message leaves no thread. An account with only a seller profile gets a client profile. **There is no seller equivalent** |

Every message in a direct conversation notifies the other side (`chat_message` notice, link `/dashboard/comms?thread={id}`), at most one unread notice per conversation. Sends are throttled per user: `chat_message` 30/minute, plus `chat_upload` 30/hour for messages with a file (the same limits apply to `/client/communications/send_message/`, which used to allow only 30 messages an hour of any kind).

**Chat message shape** (REST and the `ws/chat/` `{"message": …}` frame): `id, text, attachment, attachment_name, attachment_size, is_read, timestamp, from_client, sender_role`, plus
- `sender_role`: `client`, `seller`, `staff` or `system`. `from_client` is true for `client` and `seller` (the member side of a support thread); in a direct conversation compare `sender.id` with your own id instead.
- `sender`: `{id, name, avatar}` (full name or username; avatar is a media path or `null`). System notices: `{id: null, name: "Dr Python", avatar: null}`.
- `reply_to`: `null`, or `{id, text (first 140 characters), attachment_name, from_client, sender_role, sender_name}` of the quoted message. It turns `null` if the original is deleted.
- `attachment`: `null`, or a link to the file signed for the reader: `/chat/files/{message_id}/?u=&exp=&sig=` (prefix it with the API host). It is valid for 1 hour.

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/chat/files/{message_id}/?u=&exp=&sig=[&download=1]` | the signature | The file. No cookie or token needed: the signed link is the credential. `403` if the link is forged, expired, or its user is inactive or can no longer open the conversation; `404` if the file is gone. Images, videos and PDFs are inline, other types (or `download=1`) download. `Range` → `206` / `416`. With `CHAT_MEDIA_ACCEL=True` the body is empty and `X-Accel-Redirect` points at `/protected-media/…` |

**Chat stats blocks** (money is integer cents of **paid** invoices; "active" = an open project: `needs_approval`, `active`, `on_hold` or `delivered`; `timezone` is `null` when unset or not a real IANA zone):
- `client`: `{id (CLT-), projects_created, projects_completed, active_orders, total_spent_cents, timezone, country}`, or `null` without a client profile.
- `seller`: `{id (SLR-), projects_completed, active_orders, earnings_cents, timezone}` for projects assigned to the user, or `null` without a seller profile.
- `team_timezone` (team-stats only): `SUPPORT_TIMEZONE`, falling back to `UTC`.

**Paged history.** Without `limit`, the history endpoints return the whole thread as a list (oldest first), as before. With `?limit=N` (1–100) they return the newest `N` messages as `{"results": [oldest … newest], "has_more": bool}`; pass the first result's `id` as `before` to get the page before it. A bad `limit` or `before` is a 400. `/admin/clients/` and `/admin/sellers/` no longer create a thread for each row: `chat_thread_id` is `null` until the first message.

### WebSocket

| URL                                                 | Auth                        | Purpose                                                                   |
| --------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------- |
| `ws(s)://{api}/ws/me/?token=<access>`               | JWT, any signed-in user     | Every conversation of the user on one socket: messages, typing (with `expires_in`), read receipts, presence. Frames name a `thread_id`; see [12-realtime-chat.md](12-realtime-chat.md#the-per-user-socket-wsme-slice-7b) |
| `ws(s)://{api}/ws/chat/{thread_id}/?token=<access>` | JWT (the thread's member, client or seller; or staff) | One conversation: support (member ↔ team) or direct (client ↔ seller; staff join silently and can't write). Kept until the dashboard and admin inbox move to `ws/me/` |
| `ws(s)://{api}/ws/guest/?session_id=<uuid>`         | None (UUID)                 | Visitor chat widget. Rejected with code `4001` if `session_id` is missing |
| `ws(s)://{api}/ws/guest-watch/?token=<access>`      | JWT, staff                  | Admin live feed of all guest sessions                                     |

**Client → server messages**

| Payload                                                                | Socket      | Effect                                  |
| ---------------------------------------------------------------------- | ----------- | --------------------------------------- |
| `{"message": "Hello"}`                                                 | chat, guest | Saves and broadcasts a message          |
| `{"type": "typing", "is_typing": true}`                                | chat, guest | Typing indicator                        |
| `{"type": "read_receipt"}`                                             | chat, guest | Marks messages read                     |
| `{"type": "presence", …}`                                              | chat        | Presence update                         |
| `{"type": "identify", "name": "…", "email": "…", "page": "https://…/services", "timezone": "Asia/Dhaka", "country": "Bangladesh"}` | guest | Attaches visitor details to the session (all fields optional; invalid ones dropped) |
| `{"type": "typing" \| "read_receipt", "session_id": "…"}`              | guest-watch | Admin typing or read in a guest session |
| `{"type": "message" \| "typing" \| "read" \| "ping", "thread_id": 12, …}` | me | See [12-realtime-chat.md](12-realtime-chat.md#the-per-user-socket-wsme-slice-7b) |

**Server → client events**: `history` (guest connect), message objects, `{type: "presence", status: "online" | "offline"}`, `{type: "typing", …}`, `{type: "read_receipt", …}`. The guest-watch socket also receives `client_message`, `client_typing`, `client_presence`, `client_read_receipt` and `identify` (`session_id` plus the visitor details that changed), and for client↔seller conversations `direct_support` (`thread_id`, `support`: a request was made, cancelled, joined or resolved) and `direct_message` (`thread_id`, `message`: every message, system notices included, while a request is open). `client_draft` (`thread_id`, `client_id`, `text`) carries a member's unsent text in their support thread as they type (`""` clears it; phase 8b, sent from `ws/me/`).

See [12-realtime-chat.md](12-realtime-chat.md).

---

## 10. Utility endpoints

| Path                     | Description                                                       |
| ------------------------ | ----------------------------------------------------------------- |
| `/`                      | Browsable API index grouped by app (needs an admin session login) |
| `/api/schema/`           | OpenAPI 3 schema                                                  |
| `/docs/`, `/docs/login/` | Swagger UI and the helper login for it                            |
| `/redoc/`                | ReDoc                                                             |
| `/django-admin/`         | Django admin                                                      |
| `/media/{path}`          | Uploaded files, except `chat_attachments/` (404: signed `/chat/files/` links only) |

## Errors

DRF standard: `400` with field errors `{field: [msg]}`, `401` `{detail}` (not authenticated or token expired), `403` `{detail}` (forbidden), `404` `{detail: "Not found."}`. The frontend's `request()` in `lib/api.js` refreshes the token once on a 401 and retries.
