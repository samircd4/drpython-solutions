# Product Requirements Document (PRD)

| | |
|---|---|
| Product | DrPython Solutions Agency Platform |
| Status | Live (v1), with a roadmap of gaps |
| Owner | Product owner / agency lead |
| Last reviewed | 2026-11-30 |

## 1. Problem

A small software agency (web scraping, e-commerce, API automation) runs its sales and delivery across separate tools: a marketing site, email for briefs, spreadsheets for project status, Stripe links for payment and chat apps for communication. This causes:

- Leads that arrive by email are lost or answered slowly.
- Clients can't see project progress without asking.
- Invoicing and payment tracking are done by hand and are error-prone.
- Nothing in the portfolio or blog proves the agency's expertise to search engines.

## 2. Vision

One platform where a visitor can **discover** a service, **buy** it or **brief** a custom project, then **track**, **pay for** and **discuss** it. The agency team (admins and sellers) **manages** everything from one command center.

## 3. Goals and non-goals

### Goals
1. Turn visitors into paying clients through a productized service marketplace with Stripe checkout.
2. Give clients a self-serve dashboard: project stage, milestones, files, invoices, proposals and chat.
3. Give admins a single place for projects, billing, clients, leads, reviews, CMS and communications.
4. Let sellers (team members or partners) list services and deliver projects under the agency brand.
5. Publish portfolio case studies and a technical blog for SEO and credibility.
6. Answer visitors in real time, including anonymous guests.

### Non-goals (v1)
- A multi-tenant marketplace open to any public seller sign-up with payouts (Stripe Connect).
- Native mobile apps.
- Full accounting (tax filing, multi-currency ledgers).
- Built-in email marketing.

## 4. Personas

| Persona | Description | Primary needs |
|---|---|---|
| **Visitor** | Prospective client browsing the site, not logged in | Understand services and pricing, see proof (portfolio, reviews), get in touch quickly |
| **Guest chatter** | Visitor using the live-chat widget without an account | Ask a question and get an answer without signing up |
| **Client (buyer)** | Logged-in customer with one or more projects | See progress, download deliverables, pay invoices, accept proposals, chat |
| **Seller** | Team member or partner who delivers work | Manage own services, projects, milestones, proposals, invoices, portfolio and blog |
| **Admin (staff)** | Agency owner or operations | Full control of projects, billing, clients, leads, CMS, reviews and communications |

A user can be both buyer and seller (`user_role = both`) and switch with the **active role** toggle.

## 5. User stories

### Visitor
- As a visitor, I can browse services by category and see tiers, FAQs, a roadmap and reviews, so I can choose a package.
- As a visitor, I can order a service tier and pay with Stripe without creating an account first.
- As a visitor, I can submit a custom project brief through the **Start a Project** wizard or the contact form. This creates a lead.
- As a visitor, I can read portfolio case studies and blog posts, like posts and leave comments.
- As a visitor, I can open live chat and talk to an admin as a guest.

### Client
- As a client, I can register or log in with a password or Google, and optionally turn on TOTP 2FA.
- As a client, I can see all my projects with stage, priority, milestones, files and activity log.
- As a client, I can view, print and pay invoices, and accept or reject proposals.
- As a client, I can chat with the agency in real time, with typing indicators and read receipts.
- As a client, I can manage my profile and avatar, change my password and revoke active sessions.
- As a client, I can review a completed project and allow its image to be used in the portfolio.
- As a client, I can save favorite services.

### Seller
- As a seller, I can create and edit my services, portfolio items and blog posts.
- As a seller, I can manage milestones, files, proposals and invoices on projects assigned to me.
- As a seller, I can see my earnings and project stats.

### Admin
- As an admin, I can see dashboard stats and an activity feed across the business.
- As an admin, I can create projects, move them through stages and add notes, files and milestones.
- As an admin, I can create, send, mark paid or unpaid and print invoices, and manage proposals and payments.
- As an admin, I can manage clients (tags, status, account manager) and sellers.
- As an admin, I can triage leads (New → Reviewed → Contacted → Quote Sent → Converted or Declined) and convert a lead into a client project.
- As an admin, I can moderate project reviews and manage CMS content (portfolio, blog, tech tags).
- As an admin, I can answer client threads and guest chat sessions from one inbox.

## 6. Scope (v1, as built)

| Area | In scope |
|---|---|
| Public site | Home, Services and service detail, Portfolio and detail, Pricing, Blog and detail, About, Contact, Start a Project, Our Process, Tech Stack |
| Auth | Register, login, Google sign-in, JWT, TOTP 2FA, session management, role switching |
| Client dashboard | Projects, project detail, Billing, Communications, Vault (files), Settings, favorites |
| Seller dashboard | Stats, projects, services, portfolio, blog, proposals and invoices |
| Admin dashboard | Command center, Projects, Services, Billing, Clients, Leads, Communications, Reviews, CMS, Settings |
| Payments | Stripe Checkout for invoices and marketplace orders, webhook reconciliation |
| Real-time | Client ↔ admin chat, guest chat, presence, typing and read receipts |

Feature details: [05-features.md](05-features.md). Flows: [19-user-flows.md](19-user-flows.md).

## 7. Success metrics

| Metric | Target | Source |
|---|---|---|
| Lead → converted rate | ≥ 15% | `Lead.status` |
| Median first response to guest chat | < 5 minutes in business hours | `GuestChatMessage` timestamps |
| Invoices paid online (vs. marked paid by hand) | ≥ 80% | `Payment.provider = stripe` |
| Days from invoice sent to paid | < 7 days median | `Invoice.issued_at` → `paid_at` |
| Client project reviews submitted | ≥ 50% of completed projects | `ProjectReview` |
| Organic sessions on blog and portfolio | Growing month over month | Analytics (not yet integrated) |

## 8. Gaps & roadmap

These come from the code review done while writing these docs, plus `frontend/NEXT_STEPS.md` and `backend/BACKEND_PLAN.md`.

### Build order (decided 2026-11-30)
1. `git init` + first commit (`.claude/skills/git-workflow`).
2. **Move to PostgreSQL** ([ADR-0009](adr/0009-postgresql.md), `.claude/skills/db-migrations`).
3. Frontend foundation: shadcn init + themes, TanStack Query, react-hook-form + zod, Vitest (redesign phase 1).
4. ✅ Fix R1 (hardcoded `clientpass`) and R2 (client-supplied price) — done 2026-12-01.
5. Redesign phases 2–5.

### P0 — security and correctness
- ✅ ~~Guest checkout uses a hardcoded password~~ (fixed 2026-12-01, R1). Still to do: an emailed password-reset link (needs transactional email, P1).
- ✅ ~~Uncommitted model changes in the `services` app~~ (migration `services.0007`).
- ✅ ~~The `/admin/*` route guard only checks that a cookie exists~~ (fixed 2026-12-02, R3: `proxy.js` asks `/auth/me/` and allows staff only).
- ✅ ~~No rate limiting on login, register, leads or comments~~ (fixed 2026-12-02, R6) and ~~no server-side password rules~~ (fixed 2026-12-02, R10).
- ✅ ~~SQLite in production~~ (2026-12-02: PostgreSQL 16, [ADR-0009](adr/0009-postgresql.md). Production will be rebuilt as a fresh install ([15-deployment.md §10](15-deployment.md#10-first-time-install-on-a-new-server)), so the SQLite cutover in §7 isn't needed.)

### P1 — product
- Notifications for new leads, messages and payments (email, Slack or Discord), via signals or a task queue. In-app notices for clients and sellers exist since phase 3 slice 3b ([ADR-0013](adr/0013-in-app-notifications.md)).
- Transactional email (invoice sent, proposal sent, password reset). It can hook into the same events as `apps/notifications/services.py`.
- An analytics integration for the SEO metrics above.

### P1 — UI: adopt shadcn/ui
Standardize the UI on **shadcn/ui** (Radix primitives + Tailwind v4) for accessibility and consistency. See [ADR-0006](adr/0006-adopt-shadcn-ui.md) and [06-design.md](06-design.md#4-component-library-shadcnui).

**Scope: all four UI surfaces use shadcn/ui, as a full redesign.** Screens are rebuilt, not just re-skinned, in the dark navy + teal brand. The public site is expressive and the dashboards are calm and dense.

| Surface | Routes | Theme wrapper |
|---|---|---|
| Public site (marketing frontend) | `/`, `/services/**`, `/portfolio/**`, `/blog/**`, `/sellers/**`, `/pricing`, `/about`, `/contact`, `/start-project`, `/our-process`, `/tech-stack`, `/admin/login`, `/admin/register` | `.theme-public` (teal) |
| Admin dashboard | `/admin`, `/admin/**` | `.theme-admin` (teal) |
| Seller dashboard | `/dashboard/projects`, `/dashboard/services`, `/dashboard/portfolio`, `/dashboard/blog` in seller mode, `/dashboard/services/new`, `/dashboard/services/[id]/edit`, `/dashboard/portfolio/new`, `/dashboard/portfolio/[id]/edit`, `/dashboard/blog/new`, `/dashboard/blog/[id]/edit` | `.theme-seller` (indigo for now, same as client) |
| Client dashboard | `/dashboard/projects`, `/dashboard/projects/[id]`, `/dashboard/billing`, `/dashboard/comms`, `/dashboard/vault`, `/dashboard/settings` | `.theme-client` (indigo) |

The migration has five phases:

| Phase | Scope | Done when |
|---|---|---|
| 1. Foundation | `shadcn init`, `components.json`, map brand tokens to shadcn CSS variables, set up the four theme wrappers, add `cn()` | Button, Input and Card render with the right accent in every area, and nothing on screen changes visually |
| 2. Admin dashboard | Sidebar, Dialog, AlertDialog, Sheet, DropdownMenu, Table, Tabs, Select, Form, Sonner, Chart in `app/admin/**` and `components/admin/**` | `AdminModal`, `ConfirmDangerModal` and the custom admin dropdowns are removed |
| 3. Client dashboard | Sidebar, Card, Badge, Progress, Tabs, Dialog, Form, Calendar + Popover, ScrollArea (chat) in the buyer tabs | `components/ui/DatePicker.jsx` and `react-tooltip` are removed. Billing, comms, vault and settings use shadcn only |
| 4. Seller dashboard | Table, Dialog or Sheet (portfolio and blog editors), Form (`components/services/ServiceEditor.jsx`, done in 6d), Tabs, Card (`SellerEarningsCard`) in the seller tabs | Seller projects, services, portfolio and blog tabs use shadcn only |
| 5. Public site | Button, Input, Textarea, Select, Accordion (FAQs), Tabs (tiers, pricing toggle), Dialog (`marketplace/OrderDialog`, `ShareModal`), NavigationMenu + Sheet (`Navbar` on mobile), Card (service, portfolio and blog cards), Form (contact, start-project wizard, login, register), keeping framer-motion animations | Lighthouse accessibility ≥ 95 on `/`, `/services/[id]`, `/start-project` |

Phase 2 ships in six slices, one PR each: 1) shell (sidebar, top bar, command palette, notifications, Sonner, admin query hooks) ✅, 2) dashboard and charts ✅, 3) leads, clients, reviews and services tables ✅, 4) billing ✅, 5) projects list and detail (fixes the missing `cancelAdminProject` and the N+1 list load) ✅, 6) CMS ✅ (6a), communications ✅ (6b), account settings ✅ (6c), the service editor (6d, shared with sellers, with R13) ✅ and a close-out sweep (6e) ✅: `AdminModal` and `ConfirmDangerModal` are deleted and their client-dashboard users moved to `Dialog` / `AlertDialog`. **Phase 2 is done.** Unreachable code found in the inventory (the `ProjectDrawer` in `projects/page.jsx`, the services edit modal, the unused billing modals in `projects/[id]`) is deleted, not rebuilt.

Phase 3 ships in six slices: 3a) data layer on TanStack Query and a dead-code sweep ✅, 3b) real notifications (backend app + dropdown) ✅, 3c) shell leftovers (avatar menu, notices) ✅, 3d) projects list, vault and billing ✅, 3e) project detail ✅, 3f) close-out ✅. **Phase 3 is done.** The 3f sweep found no raw `<button>`, `<input>`, `<table>` or hand-made overlay left in the client routes. The one exception is the deliverable thumbnail in `ReviewSection`, a clickable image that opens a `Dialog`. framer-motion is gone from the dashboard shell (`TabPanels`, `Settings`). The unused `SellerProjectDrawer.jsx` is deleted, because sellers manage a project from `/dashboard/projects/[id]` (rebuilt in 3e).

Phase 4 ships in four slices: 4a) projects and services tabs plus the earnings cards ✅, 4b) portfolio tab and editor ✅, 4c) blog tab and editor ✅, 4d) close-out ✅. **Phase 4 is done.** 4a moves both tabs to the shared `DataTable` and fixes the projects status filter, which used statuses the API never returns (`pending`, `in_progress`, `in_review`). The earnings cards have no chart yet: `/seller/stats/` returns totals only, so a chart waits for an earnings-over-time endpoint. 4b reuses the admin CMS table and editor with a seller scope (`SELLER_CMS` in `hooks/useAdminCms.js`) instead of the planned Dialog or Sheet: the editor is a full page like the seller service editor, and 4c uses the same scope for blog posts. In 4c, sellers can create tags: `/seller/blog/` takes tag names and makes the missing ones, and `GET /seller/tags/` suggests the existing ones so names get reused. Seller case studies, blog posts and seller-made tags go live at once with no admin review (the owner's decision, 2026-12-07). Services still wait for staff review. Staff can unpublish or delete anything from the admin CMS. The 4d sweep found no raw `<button>`, `<input>`, `<select>`, `<textarea>`, hard-coded slate or purple colour, or `fixed inset-0` overlay left in the seller tabs. `npm run lint` is now clean: the last warning, React Compiler skipping `DataTable` because `useReactTable()` can't be memoized, is expected and suppressed on that line with a comment.

What phase 5 (public site) inherits:
- Every dashboard area (admin, client, seller) is on shadcn, and `npm run lint` has no warnings. Keep it that way: new warnings are regressions.
- The raw elements left in shared components are deliberate: hidden file inputs (`ChatComposer`, `GalleryField`, `ImageUrlField`, `AvatarField`), the carousel dots in `content/ImageGallery`, the reply quote in `ChatMessageList` and the step buttons in `ServiceEditor`. Each has a label and a focus ring.
- ~~Hard-coded slate colours in public components~~: the 5a sweep found none left. `blog/BlogCatalog`, `blog/PostCard`, `home/HomeTestimonials`, `marketplace/ServiceCatalog`, `portfolio/ProjectCard` and `services/TierFields` already use tokens.
- ~~`components/MockupSection.jsx` isn't imported anywhere~~: deleted in 5a.

Phase 5 ships in two slices: 5a) token sweep and dead-code removal ✅, 5b) Lighthouse accessibility ≥ 95 on `/`, `/services/[id]` and `/start-project`, then close-out ✅. **Phase 5 is done, and with it the shadcn redesign of all four areas.** The 5a sweep found no raw palette colours (slate, purple, gray, emerald and the rest), `text-white`, hex values or inline colour styles in the public components or routes. The one `bg-white` outside `components/ui/` is the QR code backing in `settings/TwoFactorCard`, which must stay white so scanners can read it. In 5b, `/` and `/start-project` scored 100 at the first audit. `/services/[id]` scored 95: the package tabs had no tab panel, so the active tab's `aria-controls` pointed at an id that didn't exist. `marketplace/ServicePricingCard` now renders the tier details inside `TabsContent`, and all three pages score 100 on mobile and desktop (Lighthouse 12.8, production build, 2026-12-07).

Phase 6 (public seller profiles) ships in three slices: 6a) backend API ✅, 6b) seller editor and `/admin/sellers` ✅, 6c) public pages `/sellers` and `/sellers/<slug>`, seller links and sitemap ✅. **Phase 6 is done.** Follow-ups: ~~R20 (blog commenter emails) and R21 (full names on `/public/reviews/`)~~ fixed 2026-12-08; ~~R22 (comment avatars matched by a typed email)~~ fixed 2026-12-08; a banner image, social links and slug redirect history.

Phase 7 (chat: client↔seller conversations next to Dr Python Support, [ADR-0014](adr/0014-client-seller-conversations.md)) ships in four slices: 7a) backend: thread kinds, sender roles, `/client/chat/` and `/seller/chat/`, only clients start a conversation, explicit read, notices, system notices ✅ (in review), 7b) one live connection per tab, presence counted per connection, a repeating typing signal, 7c) the two-tab Messages screen for clients and sellers, **Message** buttons (seller profile, service, project) that open the chat in the dashboard, the unread badge and site widget on the shared connection, 7d) the admin inbox (Client or Seller label on each support message, read-only client↔seller conversations), docs and a two-browser review.

Phases 3 and 4 share `components/dashboard/**`, so shared pieces (Sidebar, Topbar, Settings) are migrated once in phase 3.

### P2 — platform
- CI pipeline (lint, tests, build) and better test coverage ([16-testing.md](16-testing.md)).
- Structured logging, error tracking and uptime monitoring ([17-operations.md](17-operations.md)).
- Stripe Connect payouts for sellers, if the marketplace opens to outside sellers.
