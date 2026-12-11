# Data Model

Source of truth: `backend/apps/*/models.py`. This page summarizes the models and how they relate. For field-level detail, read the model file or open Django admin at `/django-admin/`.

## 1. ER diagram

```mermaid
erDiagram
    CustomUser ||--o| ClientProfile : "client_profile"
    CustomUser ||--o| SellerProfile : "seller_profile"
    CustomUser ||--o{ RefreshToken : "refresh_tokens"
    ClientProfile }o--o{ ClientTag : tags
    ClientProfile }o--o| CustomUser : "account_manager"

    ServiceCategory ||--o{ Service : category
    CustomUser ||--o{ Service : "seller_user"
    SellerProfile ||--o{ Service : "seller_profile"
    SellerProfile ||--o{ Lead : "leads"
    Service ||--o{ ServiceReview : reviews
    CustomUser ||--o{ UserServiceFavorite : favorites
    Service ||--o{ UserServiceFavorite : ""

    ClientProfile ||--o{ Project : projects
    CustomUser ||--o{ Project : "assigned_to"
    Service ||--o{ Project : service
    Project }o--o{ TechTag : tags
    Project ||--o{ Milestone : milestones
    Project ||--o{ ProjectFile : files
    Project ||--o{ ActivityLog : activities
    Project ||--o| ProjectReview : review
    Project ||--o| SellerReview : seller_review

    Project ||--o{ Proposal : proposals
    Project ||--o{ Invoice : invoices
    Invoice ||--o{ InvoiceItem : items
    Invoice ||--o{ Payment : payments

    CustomUser ||--o{ ChatThread : "chat_threads (member or client)"
    CustomUser |o--o{ ChatThread : "seller_chat_threads (direct only)"
    ChatThread ||--o{ ChatMessage : messages
    CustomUser |o--o{ ChatMessage : "sender (empty for system notices)"
    ChatMessage |o--o{ ChatMessage : reply_to
    ChatThread ||--o{ SupportJoinRequest : "support_requests (direct only)"
    CustomUser ||--o{ SupportJoinRequest : "requested_by / joined_by"
    GuestChatSession ||--o{ GuestChatMessage : messages

    CustomUser ||--o{ PortfolioItem : author
    PortfolioItem }o--o{ TechTag : tags
    CustomUser ||--o{ BlogPost : author
    BlogPost }o--o{ TechTag : tags
    BlogPost ||--o{ BlogComment : comments
    BlogComment ||--o{ BlogComment : replies
    CustomUser |o--o{ BlogComment : "signed-in author"
```

`Lead` stands alone, except for an optional `seller` FK set when it comes from a seller's public profile. Converting a lead creates a user, a `ClientProfile` and a `Project` (`/admin/leads/{id}/convert/`).

## 2. Models by app

### users
| Model | Key fields |
|---|---|
| `CustomUser` (extends `AbstractUser`) | `email` (unique), `avatar`, `user_role` (`normal`, `buyer`, `seller`, `both`), `active_role` (`buyer`, `seller`), `otp_secret` (≤ 64 chars; was 16, too short for pyotp's 32-char secrets, migration `users.0004_widen_otp_secret`), `otp_enabled`, `otp_verified`, `is_demo` (made by `seed_demo_data`; migration `users.0008`) |
| `ClientProfile` | `id` `CLT-NNN`, `user` 1:1, phone, website, industry, `company_name`, `company_size`, `status`, `account_manager` → user, `tags` ↔ `ClientTag`, `lifetime_value` (from a signal) |
| `ClientTag` | `name`, `color` (hex) |
| `SellerProfile` | `id` `SLR-NNN`, `user` 1:1, display_name, `slug` (unique, `/sellers/<slug>`), headline, bio, `skills` (JSON list), `languages` (JSON `[{name, level}]`), level, `rating` + `reviews_count` (denormalized, see below), hourly_rate, `status` (`active`, `inactive`, `pending`, `suspended`), `is_public` (seller opt-in, default off), `hidden_by_staff`. `SellerProfile.objects.public()` = `is_public` and active status and active user and not `hidden_by_staff` |
| `RefreshToken` | user, token, user_agent, ip_address, expires_at, `is_revoked`, revoked_at. Backs the Active Sessions feature |

### services
| Model | Key fields |
|---|---|
| `ServiceCategory` | name, slug, `category_type` (`all`, `service`, `project`, `portfolio`, `blog`), description |
| `Service` | `id` `SVC-NNN`, title, slug, category, seller_user, seller_profile, rating, reviews_count, cover image or URL, `gallery`, `badges`, `features`, `roadmap`, `faqs`, `tiers` (all JSON; shapes checked in `apps/services/services.py`: `tiers` = `{basic|standard|premium: {name, price (dollars), delivery_time, revisions, description, features[]}}`), delivery_time, views_count, `is_featured`, `is_published`, `approval_status` (`pending`, `approved`, `rejected`; default `approved`), `review_note`, `submitted_at`, `reviewed_at`, `reviewed_by` → CustomUser. created_at, updated_at (the public API returns both; the view counter saves with `update_fields` and doesn't bump updated_at). Public queries use `Service.objects.live()` (published **and** approved) |
| `ServiceReview` | service, client_name, text, rating, budget, duration, avatar |
| `UserServiceFavorite` | user, service, created_at |

### projects
| Model | Key fields |
|---|---|
| `Project` | `id` `PRJ-NNN`, client → ClientProfile, assigned_to → staff or seller user, service, title, description, `status` (`needs_approval`, `active`, `on_hold`, `delivered`, `completed`, `cancelled`; migration `projects.0007`), `stage` (`Analysis`, `Architecture`, `Dev`, `QA`, `Complete`; `Staging` was removed in migration `projects.0004`/`0005`, which moved those projects to QA), `priority` (`Low`…`Critical`), tags, `value`, `paid_amount` (from a signal), start_date, deadline, completed_at, `progress` 0–100 (driven by milestones), portfolio_image |
| `Milestone` | project, label, done, order_index |
| `ProjectFile` | project, name, file, size, uploaded_at. Shown as the client **Vault** |
| `ActivityLog` | project, action_text, timestamp |
| `ProjectReview` | project 1:1, ratings for communication, quality and timeliness (1–5), comment, accept_portfolio_image. The client's review; only after the project is completed |
| `SellerProfile.slug` | Generated from the display name on first save (`-2`, `-3`… on clashes; reserved words get `-seller`), editable by the seller via `/seller/profile/`. Backfilled by `users.0007`, which also replaced the old static 5.0 rating with real data |
| `SellerProfile.rating` / `reviews_count` | Average and count of `ProjectReview` scores on projects `assigned_to` the seller; 0 = no reviews. Recomputed by signals in `apps/users/signals.py` when a review is saved or deleted, or a reviewed project is reassigned |
| `SellerProfile.timezone` | IANA name reported by the browser via `POST /auth/timezone/` (`users.0005`); `ClientProfile.timezone` is filled the same way |
| `SellerReview` | project 1:1, seller (user), ratings for communication, requirements (clear brief) and payment (1–5), comment. The assigned seller's review of the client; only after the client's review (`projects.0006`) |

### billing (money is stored as **integer cents**)
| Model | Key fields |
|---|---|
| `Proposal` | project, title, `body_md`, `amount_cents`, `status` (`draft`, `sent`, `accepted`, `rejected`), sent_at, accepted_at |
| `Invoice` | project, `number` `INV-NNNN` (auto), `status` (`draft`, `sent`, `paid`, `void`), currency (default `usd`), `amount_total_cents`, due_date, issued_at, paid_at, notes, provider, provider_id |
| `InvoiceItem` | invoice, description, quantity, `unit_amount_cents`, `amount_cents` (calculated on save) |
| `Payment` | invoice, amount_cents, currency, `status` (`pending`, `succeeded`, `failed`, `refunded`), provider (`stripe`), provider_id (Checkout session id), `raw_event` (JSON) |

### chat
| Model | Key fields |
|---|---|
| `ChatThread` | `kind` (`support`: a member and the team; `direct`: a client and a seller), `client` → user (support: the member, who may be a client and/or a seller; direct: the client), `seller` → user (direct only). Constraints (`chat.0005`): one support thread per user, one direct thread per client and seller, `seller` set exactly for direct threads and never equal to `client`. See [ADR-0014](adr/0014-client-seller-conversations.md) |
| `ChatMessage` | thread, sender (nullable: system notices have none), `sender_role` (`client`, `seller`, `staff`, `system`: the capacity it was sent in; filled from the sender and thread when left blank, backfilled by `chat.0006`), text, attachment, `reply_to` (nullable FK to an earlier message in the **same** thread, `SET_NULL`, related name `replies`), is_read |
| `GuestChatSession` | `id` UUID, name, email, page_url, `timezone` (IANA, from the browser; validated; empty if unknown), `country` (from the widget's IP lookup when the chat is opened; empty if unknown), is_online. Migration `chat.0004` |
| `SupportJoinRequest` | A client or seller of a **direct** thread asked Dr Python Support to join (`chat.0007`). `thread`, `requested_by` → user, `reason` (≤ 500 chars, may be blank), `status` (`pending` → `joined` → `resolved`; `pending` → `cancelled` by the asker or `resolved` when staff dismiss it), `joined_by` → staff user (`SET_NULL`), `created_at`, `joined_at`, `closed_at`. Constraint: at most one open (`pending` or `joined`) request per thread; closed ones stay as history. Staff may write in the thread only while one is `joined` |
| `GuestChatMessage` | session, text, `from_guest` (False means an admin reply), is_read |

### notifications
| Model | Key fields |
|---|---|
| `Notification` | recipient → user (`CASCADE`), `role` (`buyer` or `seller`: which dashboard shows it), `kind` (`invoice_sent`, `invoice_paid`, `proposal_sent`, `proposal_responded`, `project_status`, `milestone_updated`, `review_received`), title, body, `link` (relative frontend path), `read_at` (null = unread), created_at. Plain auto id. Index on (recipient, role, read_at). Migration `notifications.0001` |

### cms
| Model | Key fields |
|---|---|
| `TechTag` | name (unique) |
| `PortfolioItem` | `id` `PF-NNN`, title, slug, category (`web_scraping`, `ecommerce`, `api_automation`), client_name, author, description, challenge, solution, content_markdown, image (upload) or cover_image_url, `gallery` (JSON list of up to 12 image URLs, `cms.0004`), `technologies` (JSON), tags, impact_metric, live_url, github_url, is_published, created_at, `updated_at` (`auto_now`, `cms.0005`; existing rows backfilled from created_at in `cms.0006`). The API adds `cover_url` (upload first, then the URL) |
| `BlogPost` | `id` `BLG-NNN`, title, slug, content_markdown, featured_image (upload), cover_image_url and `gallery` (JSON list of up to 12 image URLs; both `cms.0004`), author, `published`, published_at, created_at, `updated_at` (`auto_now`, `cms.0005`; backfilled from published_at or created_at in `cms.0006`; view and like counters use `.update()` and don't touch it), views_count, likes_count, tags. The API adds `cover_url` (featured_image first, then cover_image_url) |
| `BlogComment` | post, `parent` (self, for threads), author_name, author_email, `author` → CustomUser (nullable, `SET_NULL`, `cms.0007`; set only when the commenter was signed in, and the only source of the comment's avatar), content, is_approved |

### leads
| Model | Key fields |
|---|---|
| `Lead` | `id` `LDR-NNNN`, client_name, client_email, title, description, estimated_budget, `status` (`New`, `Reviewed`, `Contacted`, `Quote Sent`, `Converted`, `Declined`), `seller` (FK `SellerProfile`, null; `leads.0002`) |

## 3. ID conventions

Human-readable string primary keys come from `apps/utils.generate_custom_id(Model, prefix, digits)` inside each model's `save()`.

| Entity | Format | Example |
|---|---|---|
| Client profile | `CLT-NNN` | CLT-001 |
| Seller profile | `SLR-NNN` | SLR-001 |
| Service | `SVC-NNN` | SVC-001 |
| Project | `PRJ-NNN` | PRJ-001 |
| Portfolio item | `PF-NNN` | PF-001 |
| Blog post | `BLG-NNN` | BLG-001 |
| Lead | `LDR-NNNN` | LDR-0001 |
| Invoice number | `INV-NNNN` | INV-0001 (the invoice PK is still an integer) |

Proposals, invoices, milestones, files and messages use integer PKs. Guest sessions use UUIDs.

## 4. Derived data and signals

- `billing/signals.py`: every time an `Invoice` is saved or deleted, the code recalculates:
  - `Project.paid_amount` = sum of that project's **paid** invoices
  - `ClientProfile.lifetime_value` = sum of all of the client's **paid** invoices
- `Project.progress` comes from milestone completion.
- `notifications/signals.py`: an `Invoice` moving to `sent` or `paid`, a `Proposal` moving to `sent`, `accepted` or `rejected`, and a `Milestone` turning `done` create notices (`apps/notifications/services.py` decides who gets them). Project stage/status changes, a client cancel and both reviews call the same service from `apps/projects/services.py`. A failed notice is logged and never undoes the change it reports.
- `InvoiceItem.amount_cents = quantity × unit_amount_cents`.

## 5. Migrations

```bash
docker compose exec drpython_backend uv run manage.py makemigrations
docker compose exec drpython_backend uv run manage.py migrate
```

