# Features

The catalogue of features grouped by audience. Each entry lists the route, what it does and the API it uses (see [09-api.md](09-api.md)).

> Route note: the client and seller dashboard uses **path segments** (`/dashboard/billing`), not query strings.

---

## 1. Public site

The marketing site is dark, animated (framer-motion) and uses glassmorphism. Every page is open to visitors without an account. A live-chat widget (`components/Chatbot.jsx`) appears on public pages.

| Route | Purpose | Main content | API |
|---|---|---|---|
| `/` | Landing page (shadcn, `components/home/`, light `.theme-light` palette with dark `.theme-ink` bands) | Hero with "Start a project" / "See our work", a real rating line (average and count from `/public/reviews/`, hidden when there are none) and a sample job log; "Who it's for" (3 audiences); a "Who you'll work with" team block that stays hidden until `lib/site-config.js` `team` is filled; numbered services list with starting prices, 3 recent projects, 4-step process, client-dashboard screenshot, real client reviews (section hidden when there are none), FAQ (same questions as the `faqSchema` JSON-LD), closing CTA with a one-field "What do you do by hand today?" form (react-hook-form + zod) that opens `/start-project?brief=…` with the description prefilled. No pointer-tracking effects | `GET /public/portfolio/`, `GET /public/reviews/?limit=9` |
| `/services` | Service marketplace (public design system v1, `components/marketplace/`) | All / Saved tabs with counts (saved = localStorage, synced with the account when signed in), search (title, seller, category), filters for sort (recommended, newest, price, top rated), category (built from the loaded services), delivery and starting price; mobile filters in a bottom `Sheet`. Cards: static cover, category and "New" badges, seller, real rating or "No reviews yet", delivery, starting price, save and share. Skeleton, error (retry) and empty states. Closing "Need something that isn't listed?" section (paper) links to `/start-project` and `/contact`. Filters are client-side and not in the URL | `GET /public/services/`, `GET /client/services/favorites/`, `POST /public/services/{id}/favorite/` |
| `/services/[id]` | Service detail and order (server page with `generateMetadata`; client view `components/marketplace/ServiceDetailView.jsx`) | Header with seller, real rating, views, save and share; gallery carousel (no autoplay) with thumbnails; sticky package card with tabs for the tiers that exist; then only the sections that have data: about (markdown) + included features, process (roadmap), package comparison built from the tiers, reviews (real average and distribution, rating filter, show more), FAQ; teal "different scope" card. Mobile order bar appears once the package card scrolls away. **Order dialog**: brief (react-hook-form + zod, optional deadline) → review and pay (deposit shown if ≥ $100) → Stripe. 404 and error states | `GET /public/services/{id-or-slug}/`, `GET /public/reviews/?service_id=`, `POST /public/services/{id}/favorite/`, `POST /public/services/{id}/order/`, `POST /payments/create-session/` |
| `/portfolio` | Case studies (public design system v1, `components/portfolio/`) | Category tabs built from the categories present (Web scraping, E-commerce, APIs & automation) with counts; first project in the view is featured full width; `ProjectCard` (also used by the home page) shows cover (title placeholder if missing or broken), category, description, impact metric, stack. Skeleton, error (retry) and empty states; no placeholder projects. Closing paper section links to `/start-project` and `/services` | `GET /public/portfolio/` |
| `/portfolio/[id]` | Case study detail (server page with `generateMetadata`; client view `components/portfolio/ProjectDetailView.jsx`) | Header with category, title, description and facts that exist (client, published month, result); "Ask for something similar" (opens `/start-project?brief=` prefilled with the project title), live site, source code, share; cover. Then only sections with data: overview (problem, what we built, stack), case study markdown (`components/content/Markdown.jsx`), other projects; closing "Want something like this?" section. 404 and error states | `GET /public/portfolio/{id-or-slug}/`, `GET /public/portfolio/` |
| `/pricing` | Packages | Monthly/yearly toggle, Starter, Professional and Enterprise cards, comparison table, FAQ, CTA | static |
| `/blog` | Journal | Search, tag filter with counts, featured post, cards (read time, views, likes, comments) | `GET /public/blog/` |
| `/blog/[id]` | Article | Markdown with code highlighting, like button, threaded comments | `GET /public/blog/{id}/`, `POST …/like/`, `GET/POST …/comments/` |
| `/about` | Agency story | Mission, story, team, values, stats, CTA | static |
| `/contact` | General enquiries | Contact info, form, success toast | `POST /public/leads/` |
| `/start-project` | Project brief wizard | 4 steps: service type → budget and timeline → contact (pre-filled if logged in) → description and tech preferences. Creates a **Lead** | `POST /public/leads/` |
| `/our-process` | Delivery workflow | Analysis, Architecture, Development, QA, Staging, Delivery | static |
| `/tech-stack` | Technologies | Languages, frameworks, scraping, databases, cloud, testing | static |
| `/admin/login` | Login for everyone | Username and password, OTP field when 2FA is required, Google sign-in. Staff go to `/admin`, others to `/dashboard` | `POST /auth/token/`, `POST /auth/google/` |
| `/admin/register` | Self sign-up | First and last name, email, username (live availability check), password | `POST /auth/register/`, `POST /auth/check-username/` |

---

## 2. Client (buyer) dashboard — `/dashboard`

Requires login. Tabs come from `hooks/useDashboardNavigation.js`.

| Route | Feature | API |
|---|---|---|
| `/dashboard/projects` | Stats (total investment, active projects, deliverables), search, project cards (status, stage, progress, deadline, value), empty state | `GET /client/projects/` |
| `/dashboard/projects/[id]` | Header (ID, status, priority, assignee), **stage pipeline**, brief, milestones with %, tech tags, files, activity log, financial sidebar (value, paid, balance, days left), cancel and complete modals, **review form** (communication, quality, timeliness, comment, portfolio consent) once completed | `GET /client/projects/{id}/`, `POST /client/projects/{id}/review/`, `GET /client/projects/{id}/files/{pk}/` |
| `/dashboard/billing` | Invoices (number, status, amount, due date, line items, **Pay now** through Stripe, print) and proposals (markdown body, accept or decline). Handles the `?checkout=success` return from Stripe | `/client/projects/{id}/invoices/…`, `…/checkout/`, `…/sync-stripe/`, `…/print/`, `/client/projects/{id}/proposals/…/respond/` |
| `/dashboard/comms` | Real-time chat with the team: history, read receipts, attachments, admin online indicator | `GET /client/communications/messages/`, `POST …/send_message/`, `ws/chat/{thread_id}/` |
| `/dashboard/vault` | All deliverable files across projects | `GET /client/projects/…` (files) |
| `/dashboard/settings` | Personal info (name, username check, email, avatar), change password, 2FA setup (QR → verify → disable), active sessions (revoke one or all), become a seller | `/auth/me/`, `/auth/change-password/`, `/auth/otp/*`, `/auth/sessions/*`, `/auth/become-seller/` |
| (any tab) | Favorite services | `GET /client/services/favorites/` |

---

## 3. Seller dashboard — `/dashboard` with active role = seller

Users with `user_role` of `seller` or `both` switch with `POST /auth/switch-role/`. Seller tabs:

| Route | Feature | API |
|---|---|---|
| `/dashboard/seller-projects` | Assigned projects, project drawer: milestones, files, proposals, invoices and line items, send actions. Earnings card | `/seller/stats/`, `/seller/projects/…` |
| `/dashboard/seller-services` | Own services list. Create at `/dashboard/services/new`, edit at `/dashboard/services/[id]/edit` (shared `components/services/ServiceForm.jsx`) | `/seller/services/…` |
| `/dashboard/seller-portfolio` | Own portfolio items | `/seller/portfolio/…` |
| `/dashboard/seller-blog` | Own blog posts | `/seller/blog/…` |

---

## 4. Admin dashboard — `/admin` (staff only)

| Route | Feature | API |
|---|---|---|
| `/admin` | Command center: stat cards (clients, active projects, new leads, MRR), project status donut, client acquisition bars, revenue trend, **client world map**, recent activity | `/admin/stats/`, `/admin/activity/` |
| `/admin/projects` | Grid or list view, search, filters (stage, priority, status), new project | `/admin/projects/` |
| `/admin/projects/[id]` | Management view: edit fields, milestones (add, toggle, reorder, delete), file uploads, internal notes, portfolio image, linked billing, client info | `/admin/projects/{id}/…` (milestones, files, notes, proposals, invoices) |
| `/admin/services` (+ `/new`, `/[id]/edit`) | Services table and full editor: basics, flags (featured, published, new), descriptions, cover and gallery, badges, features, roadmap, FAQs, **tiers** | `/admin/services/` (ViewSet), `/admin/services/upload-image/` |
| `/admin/billing` | Tabs for invoices (create with line items, send, mark paid or unpaid, print), proposals, payments, and billing stats (revenue, MRR, pending) | `/admin/invoices/…`, `/admin/proposals/…`, `/admin/payments/`, `/admin/billing/stats/` |
| `/admin/clients` | Client table, search, status filter, profile editor (contact, company, location, CRM, financials, notes, tags) and sellers list | `/admin/clients/…`, `/admin/sellers/` |
| `/admin/leads` | Leads table, status workflow, detail, **convert to project** | `/admin/leads/…`, `…/convert/` |
| `/admin/communications` | Client threads and guest sessions in one inbox, unread badges, online status, live replies | `/admin/communications/…`, `/admin/guest-communications/…`, `ws/guest-watch/` |
| `/admin/reviews` | Project reviews with 3 ratings and their average, comment, portfolio consent | `/admin/reviews/…` |
| `/admin/cms` | Portfolio items, blog posts, tech tags, image upload | `/admin/cms/portfolio/…`, `/admin/cms/blog/…`, `/admin/cms/tags/…`, `/admin/cms/upload-image/` |
| `/admin/settings` | The admin's own profile, password and 2FA | `/auth/me/`, `/auth/otp/*` |

Unread counters in the admin sidebar come from `hooks/useAdminCommsUnread.js`, `useAdminLeadsUnread.js` and `useAdminReviewsUnread.js`.

---

## 5. Cross-cutting features

| Feature | Notes |
|---|---|
| Live chat widget | `components/Chatbot.jsx`. Anonymous guests use `ws/guest/`, logged-in clients use their thread |
| Notifications dropdown | `components/NotificationDropdown.jsx` |
| Share modal | `components/ShareModal.jsx` (shadcn `Dialog`, light palette) for services, posts and portfolio: X, LinkedIn, Facebook, WhatsApp, native share, copy link |
| SEO | `components/JsonLd.jsx` structured data, slugs, server-rendered public pages |
| Scroll reveal | `components/ScrollReveal.jsx` (legacy pages), `components/site/Reveal.jsx` (home; instant under reduced motion). The custom cursor was removed: no mouse-following effects on the public site |
| Swagger and ReDoc | `/docs/` and `/redoc/` on the API host |
