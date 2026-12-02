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
| `/pricing` | Packages (public design system v1; content in `lib/pricing.js`) | Starter, Professional, Enterprise and Custom plan cards with included / not-included features, link to fixed-price services, "Every project includes", FAQ accordion, closing next step. Server-rendered with metadata | static |
| `/blog` | Journal (`components/blog/`) | Search, topic filter buttons with counts, featured first post, cards (topic, date, read time, excerpt; image if the post has one, otherwise a grid placeholder with the topic). Skeleton, error and empty states. Blog JSON-LD server-rendered | `GET /public/blog/` |
| `/blog/[id]` | Article (server page with `generateMetadata` + BlogPosting JSON-LD; client view `components/blog/BlogPostView.jsx`) | Topics, title, author, date, read time, views; Like (synced), Save (local), Share; markdown body with copyable code blocks; comments with replies up to 3 levels (react-hook-form + zod); more posts. The detail GET counts a view, so it is fetched once on the server and passed to the client as initial data | `GET /public/blog/{id}/`, `POST …/like/`, `GET/POST …/comments/` |
| `/about` | Who and how | Only verifiable facts: founder and profile links (from the JSON-LD in `lib/schemas.js`), location and contact (`lib/site-config.js`), live case-study and review counts (hidden when empty), four working principles. No invented stats or timeline | `GET /public/portfolio/`, `GET /public/reviews/` |
| `/contact` | General enquiries | Email, phone, location, links to start-project and the dashboard; message form (react-hook-form + zod, prefilled when signed in, DRF errors on fields) with an inline confirmation | `POST /public/leads/` |
| `/start-project` | Project brief wizard | 4 steps with per-step zod validation: kind of work (required) → budget and timeline (optional) → name, email, company, description (pre-filled when signed in; `?brief=` pre-fills the description) → review. Creates a **Lead**; timeline and company are appended to the description because Lead has no fields for them | `POST /public/leads/` |
| `/our-process` | How a project runs | The four steps shared with the home page (`lib/process.js`) with what you get at each, the client dashboard block, and payment terms matching billing (50% deposit at $100+, Stripe) | static |
| `/tech-stack` | Technologies | Tools grouped by kind of work, plus what this website itself runs on | static |
| `/admin/login` | Login for everyone (`components/auth/`, light palette) | Username and password, 6-digit code step when 2FA is required, Google sign-in, "already signed in" view. Staff go to `/admin` (or `?from=` inside it), others to `/dashboard`. "Forgot password?" explains how to get back in (Google, or email us): there is no reset email yet | `POST /auth/token/`, `POST /auth/google/` |
| `/admin/register` | Self sign-up | First and last name, username (availability checked on blur), email, password with a live checklist that ticks as you type (8+ characters, one capital letter, one small letter, one number, one symbol), confirm password (live "Passwords match"; not sent to the API), optional company; then "or" and the Google sign-up button (real GIS button; `/auth/google/` creates the account). Country is not a visible field: it is auto-detected from the visitor's IP (country.is, GeoJS fallback) and sent with the form, empty if detection fails | `POST /auth/register/`, `GET /auth/check-username/`, `POST /auth/google/` |

---

## 2. Client (buyer) dashboard — `/dashboard`

Requires login. Tabs come from `hooks/useDashboardNavigation.js`.

| Route | Feature | API |
|---|---|---|
| `/dashboard/projects` | Stats (total investment, active projects, deliverables), search, project cards (status, stage, progress, deadline, value), empty state | `GET /client/projects/` |
| `/dashboard/projects/[id]` | Header (ID, status, priority, assignee), **stage pipeline**, brief, milestones with %, tech tags, files, activity log, financial sidebar (value, paid, balance, days left), cancel and complete modals, **review form** (communication, quality, timeliness, comment, portfolio consent) once completed, one review per project. Sellers get a **Review the client** card (communication, clear brief, payment, comment) once the client has reviewed | `GET /client/projects/{id}/`, `POST /client/projects/{id}/review/`, `GET /client/projects/{id}/files/{pk}/` |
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
| `/admin` | Dashboard: stat cards (revenue this month, active projects, leads with new count, clients), revenue line (paid invoices, 6 months), project status donut, client acquisition bars with month-over-month change, **client world map** (zoom and pan, hover cards per client and country), recent activity. Each chart shows an empty state when there's no data (no placeholder data) | `/admin/stats/`, `/admin/activity/` |
| `/admin/projects` | Summary cards; Kanban board by stage (drag on mouse, or card menu → Move to stage on keyboard and touch). Cards are sorted by priority, then deadline. Column totals count open projects only. Full width, five columns. Completed and cancelled projects are hidden in both views unless "Show closed" is on (`?closed=1`). Any card can be dragged to any column. Moving a card to Complete completes the project, and dragging a completed card out reopens it. Each card and list row has a menu with Move to stage and Set status (any status, e.g. cancelled → active). The list view is a table (project, stage, status, priority, progress, deadline, value). Search and filters: stage, priority, client, seller (`?seller=<user id>`) | `/admin/projects/`, `PATCH /admin/projects/{id}/` |
| `/admin/projects/[id]` | Management view (`components/admin/projects/*`): header with status and priority, **Edit** (`EditProjectDialog`), **Mark complete** and **Cancel project** (`AlertDialog`) for open projects. Completing a project by any route (button, Status select, board drag) posts a fixed chat message to the client from whoever completed it; stage stepper; brief and tech tags; tabs for **Milestones** (add, toggle, reorder, delete), **Files** (drag-and-drop upload, delete), **Billing** (paid/outstanding totals, invoices with create, view, send), **Proposals** (create, view, send) and **Activity** (internal notes). Project Brief, Workspace (the tabs) and Reviews cards collapse from a click anywhere on their header and always start open. A **Reviews** card has Client review and Seller review tabs; details aside with Status, Stage, Priority and **Service** selects ("Custom project" clears the service; the value is not changed), a live deadline countdown for open projects, client card (local time from their timezone, **Messages** opens `/admin/communications?client=CLT-…` on that client's chat) and seller card in the same layout (seller ID and level, email, local time, **All projects** → `/admin/projects?seller=<user id>`, **Messages** → `?seller=SLR-…`, **Replace** or **Assign seller** dialog with a search box (name, ID, level, email) that sets `assigned_to`, including Unassigned), client review and portfolio image. Closed projects are read-only until set back to Active. Skeleton, not-found and error-with-Retry states | `/admin/projects/{id}/…` (milestones, files, notes, proposals, invoices) |
| `/admin/services` (+ `/new`, `/[id]/edit`) | Services table (search, category or status filter, sort, a **Published switch** that saves immediately and rolls back on error, row menu: edit, view on site, delete with confirmation) and full editor: basics, flags (featured, published, new), descriptions, cover and gallery, badges, features, roadmap, FAQs, **tiers** | `/admin/services/` (ViewSet), `/admin/services/upload-image/` |
| `/admin/billing` | Stats (collected, outstanding, pending payments). Tabs for invoices, proposals and payments, each a searchable, filterable table. **New invoice** dialog: project, optional due date (calendar), notes and line items in dollars with a live total, sent as integer cents; it creates a draft and needs at least one line. Invoice sheet: details, add or remove line items while a draft, send, mark paid or unpaid, print. Proposal preview renders the Markdown body. Delete asks for confirmation | `/admin/invoices/…`, `/admin/proposals/…`, `/admin/payments/`, `/admin/billing/stats/` |
| `/admin/clients` | Totals (clients, active = has paid, lifetime revenue, average), client table (search, status filter, sort), detail sheet with contact info and the **client's projects** (links to each project) | `/admin/clients/`, `/admin/projects/?client=` |
| `/admin/leads` | Leads table (search, status filter, sort by date), detail sheet with the brief, a status select (New, Reviewed, Contacted, Quote Sent, Declined) and **convert to project** | `/admin/leads/…`, `…/convert/` |
| `/admin/communications` | Client threads and guest sessions in one inbox, unread badges, online status, live replies. `?client=CLT-…` or `?seller=SLR-…` opens that chat, then the param is dropped from the URL | `/admin/communications/…`, `/admin/guest-communications/…`, `ws/guest-watch/` |
| `/admin/reviews` | Average ratings, review table (search, sort by rating or date; hover a rating for the 3 sub-ratings), comment, deliverable image and portfolio consent, delete with confirmation | `/admin/reviews/…` |
| `/admin/cms` | Portfolio items, blog posts, tech tags, image upload | `/admin/cms/portfolio/…`, `/admin/cms/blog/…`, `/admin/cms/tags/…`, `/admin/cms/upload-image/` |
| `/admin/settings` | The admin's own profile, password and 2FA | `/auth/me/`, `/auth/otp/*` |

**Admin shell** (`app/admin/layout.jsx`, redesign phase 2): a collapsible shadcn `Sidebar` (icon rail on desktop, a `Sheet` below `lg`) and a top bar with a sidebar toggle, a **Ctrl/⌘ K command palette** that jumps to any admin page, a **notifications menu** and an account menu (settings, marketplace, log out). Toasts use Sonner.

Unread counts come from `hooks/useAdminUnread.js` (TanStack Query). New leads and reviews are counted against a per-browser "seen" number in `localStorage` (`admin_seen_lead_count`, `admin_seen_review_count`), which is updated when you open that page; leads and reviews are re-checked every 30 s. Unread messages are the sum of `unread_count` over clients and guest sessions, refreshed when the `ws/guest-watch/` socket reports a new message. The sidebar shows the counts as badges and the notifications menu links to each page.

---

## 5. Cross-cutting features

| Feature | Notes |
|---|---|
| Live chat widget | `components/Chatbot.jsx` + `components/chat/` (public design system v1: paper window, teal header). Anonymous guests use `ws/guest/`, logged-in clients use their thread. Shows the visitor's local date and time in the header, a day separator (Today / Yesterday / `Mon 30 Nov 2026`) and a time on every message (full date and time on hover). Signed-in clients can attach one file per message (images, PDF, TXT, CSV, DOCX, XLSX, ZIP, ≤ 10 MB; images preview inline); guests get a "Sign in to send files" link. Enter sends, Shift+Enter adds a line, Esc closes |
| Notifications dropdown | Client and seller dashboards: `components/NotificationDropdown.jsx` (placeholder items until phase 3). Admin: real unread counts in `components/admin/AdminTopbar.jsx` |
| Share modal | `components/ShareModal.jsx` (shadcn `Dialog`, light palette) for services, posts and portfolio: X, LinkedIn, Facebook, WhatsApp, native share, copy link |
| SEO | `components/JsonLd.jsx` structured data, slugs, server-rendered public pages |
| Scroll reveal | `components/ScrollReveal.jsx` (legacy pages), `components/site/Reveal.jsx` (home; instant under reduced motion). The custom cursor was removed: no mouse-following effects on the public site |
| Swagger and ReDoc | `/docs/` and `/redoc/` on the API host |
