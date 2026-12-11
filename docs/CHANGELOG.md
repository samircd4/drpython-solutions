# Changelog

All notable changes to this project are recorded here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- **Invoice PDFs made on the server (phase 9, slice 9e).**
  - `apps/billing/pdf.py` draws the invoice with ReportLab (new dependency `reportlab`): the logo and "Dr Python Solutions", the number, a PAID / DUE / DRAFT / VOID stamp, issued, due and paid dates, the client, the seller, the project and service, line items, total, amount paid and amount due. Every amount comes from the integer-cent fields.
  - `GET /client/invoices/{id}/pdf/` (the buyer's own invoices only) and `GET /admin/invoices/{id}/pdf/` (staff); `?download=1` sends it as `invoice-<number>.pdf`.
  - Client Billing, admin Billing and the admin project's billing panel open a **PDF dialog** (`InvoicePdfDialog`) that previews it, with **Download** and **Print**. The PDF is fetched with the Bearer header as a Blob.

### Removed
- The HTML print pages (`/client/projects/{id}/invoices/{pk}/print/`, `/admin/projects/{id}/invoices/{pk}/print/`), their template and the `money` template tag.

### Security
- **R5 (HTTP part) fixed:** `CookieJWTAuthentication` and the demo-guard middleware no longer accept an access token in the URL (`?token=`). The print pages were its only HTTP users. WebSockets still take `?token=` (R5 stays open for them).

### Fixed
- The admin dashboard's client map no longer logs a React warning (a stray `priority` attribute on an SVG image).

- **Client Projects table and a details panel in client↔seller conversations (phase 9, slice 9d).**
  - **Client Projects** (`/dashboard/projects`) is now a table like the seller's: seller, status, payment (Paid / Partial / Unpaid), `$paid/$total`, progress and due date, with search, status and payment filters, and a click anywhere on a row opens the project. The stats show what has been paid out of the total.
  - **Messages:** a client↔seller conversation has a details button (a column from `xl`, a sheet below) with the other side's profile (a seller's rating, level and headline; a client's country), their local time, and **Orders together**: the projects between the two of you, active and past. New `GET /client/chat/threads/{id}/peer/` and `GET /seller/chat/threads/{id}/peer/`.

### Fixed
- Amounts with cents show two decimals (`$199.50`, not `$199.5`) in `$paid/$total` everywhere.

- **Admin tables: seller and client columns, searchable filters, clickable rows, paid/value (phase 9, slice 9c).**
  - A shared searchable filter (`ComboboxFilter`, with `SellerFilter` and `ClientFilter`) replaces the long Select menus wherever a table filters by seller or client.
  - **Projects:** Client and Seller columns; searchable client and seller filters and a new status filter (`?status=`); a click anywhere on a row opens the project. The list, the board cards and the project's details show `$paid/$total`. On laptop screens the list hides Priority and Progress (shown from `2xl`) so it fits.
  - **Services:** Seller and Sales columns (`orders_count` on `GET /admin/services/`: paid orders that weren't cancelled); filters for seller (searchable), category and status.
  - **Content:** a Seller column and a searchable seller filter on Portfolio and Journal (`author_full_name` on admin blog rows).
  - `DataTable` takes several `filters` and a `rowHref`.

### Changed
- **Orders go to their seller and wait for approval; checkout is Payment → Done (phase 9, slice 9b).**
  - New project statuses `needs_approval` and `delivered` (`projects.0007`). The flow is needs approval → active → delivered → completed, or cancelled.
  - `POST /payments/create-session/` now needs a signed-in buyer and takes only `{service, tier}`. The project is linked to the service, assigned to its seller and starts in needs approval; the response is `{url, project_id}`, and Stripe returns the buyer to that project. A visitor who picks a package signs in first and comes back with the dialog open (`?order=<tier>`). Staff get 403; buying your own service is a 400.
  - The order dialog has two steps, **Payment** and **Done**. The Brief step and its lead are gone: the client writes the requirements and an optional deadline on the project after paying, and can edit them until it is approved.
  - The seller is notified when the order is paid, sees a "new orders need your approval" callout in Active orders, and **approves** or **declines** it with a reason on the project page (`POST /seller/projects/{id}/approve|decline/`). Declining cancels the project and tells the client; a paid order is refunded by an admin in Stripe (the activity log says "refund due"). Unpaid orders are hidden from the seller.
  - Sellers **mark a project delivered** (`deliver/`) instead of completing it; the client **accepts the delivery** (`POST /client/projects/{id}/accept-delivery/`), which completes it. Staff can still complete any open project.
  - A signed-in client's `/start-project` brief creates a project in needs approval (`POST /client/projects/`, 10 an hour) instead of a lead. Admins approve it from the project page with a seller (`POST /admin/projects/{id}/approve/ {assigned_to}`) or decline it (`decline/`).
  - Project lists include `status`, `paid_amount`, `seller_name` and `service_title`; the admin project list filters by `status`. The demo data includes projects that need approval or were delivered.

- **Message a seller from anywhere, signed in or not (phase 9, slice 9a).** Visitors now see **Message seller** on service pages and seller profiles. It goes to `/login?from=/dashboard/comms?seller=…` and, once signed in (or after creating an account), straight into that conversation. **Ask a question first** on the pricing card is the same button (no longer `/contact`). Sign-in and sign-up honour a safe `?from=` for clients and sellers too (`safeReturnPath`, `loginHref`, `postLoginPath` in `lib/schemas/auth.js`), and an expired dashboard session returns to the page it was on. Seller profiles keep the Contact form beside the button for visitors.

### Removed
- **Guest checkout and the service order lead (phase 9, slice 9b).** `create_guest_client`, the 409 "email already registered" path and `POST /public/services/{id}/order/` are gone (security risk R1 no longer applies to new orders).

### Fixed
- **Start-project wizard sent the brief one step early.** In a real browser, Continue on the "About you" step submitted the form instead of opening the review step: React reused the same button element as the submit button. The two buttons now have their own keys (phase 9, slice 9b).
- **Project pages scrolled sideways on phones.** `/dashboard/projects/[id]` and `/admin/projects/[id]` were 8 px wider than a 360 px screen because the layout grid had no column template below `lg`. They now use `grid-cols-[minmax(0,1fr)]` (phase 9, slice 9b).
- **Mobile chat layout (phase 9, slice 9a).** On phones the open conversation in `/dashboard/comms` could scroll the page, which hid the chat header under the top bar and left an empty band below the composer. The cause: each message's screen-reader-only label (`sr-only`, absolutely positioned) escaped the message list, which wasn't a positioned element, and stretched the page (1,865 px on an 844 px phone). The chat scroll areas (dashboard, admin inbox, Direct tab, site widget) are now `relative`. The page is also exactly the visible height (`100dvh`, notices included). Tapping the message box no longer zooms iOS (16px text), the composer clears the home indicator, the Sellers/Support tabs hide while a conversation is open on a phone (the back arrow returns to the list), and the "may review conversations" line is shortened on small screens. The admin inbox uses `100dvh` too.
- **Demo login card hidden with `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=True`.** The flag only matched the exact string `true`, so `True` (the spelling the backend flags use) kept the card off. It now accepts `true` in any case, `1` and `yes`, like the backend (`demoLoginEnabled` in `components/auth/DemoLogin.jsx`).

### Added
- **Demo mode: demo data, hourly reset and 1-click demo sign-in (pre-launch, production too).** `manage.py seed_demo_data` builds a realistic marketplace:
  - 41 `is_demo` accounts: a read-only `demo-admin`, 20 clients and 20 sellers across 10 specialties, all fictional, emails `@demo.drpythonsolutions.com`.
  - 4–5 services and 3–4 case studies and journal posts per seller, with "What it replaced / What changed" sections.
  - 4–7 projects per seller (about 30% active), each with milestones, files, invoices in cents, client↔seller chats, and detailed client and seller reviews.
  - Avatars and Pillow-drawn covers stored in `media/demo/`, so there are no broken images.

  `--reset` restores the same baseline (users are updated in place, so sessions survive). `--scheduled` is what the hourly cron runs and does nothing unless `ENABLE_HOURLY_DEMO_RESET`. `--purge` removes it all. The command refuses to take over a real account with a demo username or email.

  `POST /auth/demo-login/` (`ENABLE_DEMO_LOGIN`, 404 when off) signs in as the admin, client or seller demo account. `DemoGuardMiddleware` (`apps/users/demo.py`) and the chat sockets keep the demo admin read-only. They also stop any demo account from paying, changing its password, email or profile, turning on 2FA or revoking sessions.

  New `CustomUser.is_demo` (`users.0008`) and new env vars `ENABLE_DEMO_DATA`, `ENABLE_DEMO_LOGIN`, `ENABLE_HOURLY_DEMO_RESET` and `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` (build arg). Setup and the launch switch-off are in [15-deployment.md §11](15-deployment.md#11-demo-mode-pre-launch). This replaces the local-only `seed_demo_marketplace`.
- **Sign-in page redesign and `/login`.** A new public `/login` route renders the same page as `/admin/login`, and the navbar's "Sign in" now points to it.
  - The real logo sits beside the wordmark, and the brand panel lists what the account gives you.
  - The page uses "Email or username": `/auth/token/` now accepts an email.
  - A separate `DemoLogin` card, "Quick Demo Access" (shown only with `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true`), offers Login as Admin, Client or Seller.
- **Chat: videos and private files (phase 8, slice 8c).** Clients, sellers and staff can send MP4, MOV and WebM videos up to 50 MB (other files stay at 10 MB). The server checks each video's real header, so a renamed file is refused. Videos play inline with a Download button, images open full size in a lightbox, and a sending file shows "Uploading…". Backend: `validate_chat_attachment`, `apps/chat/media.py`, `GET /chat/files/{message_id}/`. Frontend: `MessageAttachment.jsx`, `lib/chat-attachments.js`, `getFullMediaUrl` resolves `/chat/files/` links. New settings `CHAT_MEDIA_ACCEL` and `CHAT_MEDIA_ACCEL_PREFIX`.
- **Chat: live draft preview in support chats (phase 8, slice 8b).** While a client or seller types in their support conversation (Messages tab or the site widget), staff see the unsent text update in the admin inbox about every 0.6 s, as a muted italic bubble under the last message; it clears when they send, empty the box, leave, or after 8 s without an update. Only support threads: drafts in client↔seller conversations are dropped by the server and never reach the other party, and nothing is stored. Members get no notice (owner decision). Backend: `{"type": "draft"}` on `ws/me/`, `services.send_draft` (2,000 characters, 90 a minute per user) and `client_draft` on `ws/guest-watch/`. Frontend: `useDraftStream` (`hooks/useMemberChat.js`), `useClientDraft` and `queryKeys.admin.chat.draft`.
- **Chat: ask Dr Python Support to join a client↔seller conversation (phase 8, slice 8a).** The "may review conversations" line has an **Ask support to join** button (optional reason, ≤ 500 characters, visible to staff and the asker only); the asker can cancel until staff join. Staff see **Needs support** on the inbox's Direct tab and in the topbar count, with the reason, and can **Join conversation** or **Dismiss**. Once joined they write to both people as **Dr Python Support** (files and Reply included; both get a message notice), the conversation updates live in the inbox, and **Mark resolved** makes it read-only for staff again. Every step posts a system notice, shown as a centred line. Backend: `SupportJoinRequest` (`chat.0007`, one open request per thread), `services.request_support` / `cancel_support_request` / `staff_join` / `staff_resolve`, `POST DELETE …/chat/threads/{id}/support-request/`, `POST /admin/direct-conversations/{id}/join|send_message|resolve/`, `?needs_support=1`, a `support` block on member and staff thread lists, and `direct_support` / `direct_message` events on `ws/guest-watch/`. Unread counts in a direct conversation now include Dr Python Support's messages and never system notices.
- **Docs: services.** [services/](services/) explains how to add a real service from the admin editor (every field, its limits and where it shows, the checks after publishing, seller review, taking a listing down), with a [listing template](services/listing-template.md) and a [listings/](services/listings/) folder that records each live service. New `add-service` skill (`.claude/skills/add-service/`) drafts a listing from the owner's facts, validates it with the real `ServiceWriteSerializer` (`check_listing.py`, nothing saved) and verifies it on the live API. The deployment guide no longer suggests `seed_services` on a new server: it creates made-up reviews.
- **Docs: chat overview.** [chat-overview.md](chat-overview.md) explains the chat stack (uvicorn + Django Channels, JWT sockets, in-memory or Redis channel layer), how a message travels, the current features, and why no `wss://` or Redis traffic shows up locally.
- **Admin inbox: role tags and read-only client↔seller conversations (phase 7, slice 7d).** In a support conversation every client or seller message carries a **Client** or **Seller** tag, the mode it was sent in (`ChatMessageList` takes an optional `msg.tag`). A new **Direct** tab lists client↔seller conversations and opens them read-only for disputes: no composer, Reply or delete, nothing marked read, each side's messages tagged, and both people's stats and support-chat links in the details panel. Backend: `GET /admin/direct-conversations/` (one query, `selectors.direct_threads_for_staff`) and `GET /admin/direct-conversations/{id}/messages/` (paged, marks nothing read, each read logged), staff only.
- **Messages: sellers, clients and support (phase 7, slice 7c).** `/dashboard/comms` has two tabs: **Sellers** (client mode) or **Clients** (seller mode), listing conversations that have messages beside the open one, and **Dr Python Support**, the thread with the team and its info card. Client↔seller conversations say that Dr Python may review them to resolve disputes. A **Message** button on seller profiles, service pages and the project page's seller card opens `/dashboard/comms?seller=…`: the existing conversation, or a blank one that starts with the first message (visitors keep the Contact form; staff and the seller themselves see no button). Notices link to `?thread=<id>`, and a conversation from the other mode offers to switch. Everything runs over one `ws/me/` socket per tab (`components/chat/UserSocketProvider.jsx`, `hooks/useMemberChat.js`, `queryKeys.member.chat.*`), shared by the Messages tab, the sidebar's unread count (support plus conversations in the active mode) and the site's chat widget. Typing is a heartbeat that expires; conversations are marked read when they are on screen. The widget is split into `ChatWidgetFrame`, the visitor chat and `MemberChatWidget`.
- **One chat socket per user (phase 7, slice 7b).** `ws/me/?token=` carries every conversation of the signed-in user: send (`message`, acknowledged with `sent` and the client's `ref`), `typing`, `read` and `ping`, each naming a `thread_id` that is checked against the user's threads. It receives every message, typing event, read receipt and presence change of those threads, whether it came from REST, `ws/chat/` or another `ws/me/`. A `hello` frame on connect says whether the team is online and which conversation partners are. Typing is a heartbeat: the typist repeats it every 3 s and receivers drop it after `expires_in` (6 s), so a lost "stopped" no longer leaves "typing…" on screen. The dashboard and admin inbox move to it in slices 7c and 7d; `ws/chat/` keeps working until then. See [12-realtime-chat.md](12-realtime-chat.md).
- **Client↔seller conversations, backend (phase 7, slice 7a).** `ChatThread.kind` (`support` or `direct`) and `seller`; `ChatMessage.sender_role` (`client`, `seller`, `staff`, `system`) and a nullable `sender` for system notices (`chat.0005`, backfilled by `chat.0006`). New endpoints under `/client/chat/` and `/seller/chat/`: the support thread's summary and send, direct conversations that have messages, paged history, send and an explicit **read**. Only a client can open a conversation with a seller (`POST /client/chat/sellers/{ref}/messages/`, a public seller or the seller of one of their projects); sellers can only answer. A member's one support thread is shared by both modes and each message keeps its mode. Staff can read client↔seller conversations but not write in them; their socket joins silently. Each message in a direct conversation notifies the other side (`chat_message` notice, one unread per conversation). See [ADR-0014](adr/0014-client-seller-conversations.md). The dashboard screens follow in slice 7c.
- **`seed_demo_marketplace` (local only; since replaced by `seed_demo_data`).** Seeds 20 public sellers and 20 clients with realistic fictional names and illustrated avatars, 3–5 live services, 3–6 completed and reviewed projects, 2–3 case studies and 1–2 journal posts per seller. It refuses to run with `DEBUG` off, so made-up reviews can't reach production; `--clear` removes it.
- **Live service count on sellers.** `GET /public/sellers/` and `/public/sellers/{slug}/` return `services_count` (published and approved listings). The directory card and the profile header show it.
- **Public seller profiles, pages (phase 6, slice 6c).** `/sellers` is a directory of public sellers with search, skill chips, level and sort, all kept in the URL (`?q=&skill=&level=&sort=`). `/sellers/<slug>` is the storefront: header with level, headline, skills, rating (or "New seller"), completed projects, member since and the seller's local time; then About, Services, Portfolio, Reviews (paginated, "First L.") and Journal, each only when it has content; and a **Contact** dialog that sends a lead tagged to the seller. The profile page is server-rendered with `generateMetadata`, Open Graph (`type: profile`, avatar) and `ProfilePage` + `Person` JSON-LD (`aggregateRating` only with real reviews); a private, hidden or unknown slug returns a 404. Seller names link to the profile on service cards, the service detail, blog bylines (and the BlogPosting author `url`) and a new "Built by" line on case studies, only while the profile is public. `/sitemap.xml`, `/sitemap` (new **Sellers** group), `llms.txt` and `llms-full.txt` list the sellers, and **Sellers** is in the navbar and the footer's Company column. New: `components/sellers/`, `hooks/usePublicSellers.js`, `lib/seller-utils.js`, `sellerContactSchema` in `lib/schemas/leads.js`, `api.getPublicSellers`, `getPublicSellerFacets`, `getPublicSeller`, `getPublicSellerReviews`, `contactSeller`, `fetchPublicSeller` (server), and the shadcn `toggle-group` / `toggle` primitives. `getPublicServices`, `getPortfolioItems` and `getBlogPosts` take `seller`.
- **Public seller profiles, editor (phase 6, slice 6b).** Seller mode has a new **Public profile** tab (`/dashboard/profile`, `components/dashboard/SellerProfileTab.jsx`): display name, headline, profile address with a live preview, About, skills and languages, a **Show my profile publicly** switch, a status box that says why the profile is or isn't live (including a staff hide), a **View public page** button once it's live, and a list of the enquiries sent from the profile. The new staff page **`/admin/sellers`** lists every seller with their profile state, edits a profile in a sheet (plus status, level and hourly rate), and hides or restores a profile. Validation mirrors the API in `lib/schemas/seller-profile.js`; the shared fields live in `components/seller-profile/`. New `api` methods: `getSellerProfile`, `updateSellerProfile`, `getSellerLeads`, `updateAdminSeller`; hooks in `hooks/useSellerProfile.js` and `hooks/useAdminSellers.js`. The public pages that "View public page" links to arrive in slice 6c.
- **Public seller profiles, backend (phase 6, slice 6a).** `SellerProfile` gains `slug`, `is_public` (opt-in, off by default), `hidden_by_staff` and `languages` (`users.0006`); `users.0007` gives every seller a slug and real ratings. New endpoints: `GET /public/sellers/` (search, skill, level, ordering), `/public/sellers/facets/`, `/public/sellers/{slug}/`, `/public/sellers/{slug}/reviews/` (reviewers as "First L."), `POST /public/sellers/{slug}/contact/` (a lead tagged to the seller, throttled); `GET/PATCH /seller/profile/` and `GET /seller/leads/` for sellers; `GET/PATCH /admin/sellers/{id}/` for staff, including force-hide. `Lead.seller` (`leads.0002`). The public service, portfolio and blog lists take `?seller=<slug>`, and their rows carry the seller's slug (`seller.slug`, `author_seller_slug`) while the profile is public. Service `seller.avatar` is the real avatar URL instead of always `null`.
- **XML and HTML sitemaps, generated robots.txt.** `/sitemap.xml` (`app/sitemap.js`) now lists every public page, including `/pricing`, `/our-process`, `/tech-stack`, `/start-project` and the new `/sitemap`, which were missing before. It also lists every live service, published portfolio item and published post. Each item gets a real `lastmod` and, when it has one, its cover image. `priority` and `changefreq` are gone. The sitemap is cached and revalidates hourly, where before it rendered on every request. If the API fails, the static pages are still served and the sitemap retries within a minute. `/sitemap` is a readable version of the same list, built with shadcn cards and linked from the footer. Both read `lib/sitemap-data.js`. `app/robots.js` replaces `public/robots.txt`: it disallows `/admin` and `/dashboard` for every agent (AI search bots stay allowed), and returns `Disallow: /` on any site URL other than production.
- **`updated_at` on portfolio items and blog posts** (`cms.0005`, backfilled by `cms.0006` from `created_at`, or from `published_at` for posts). The public service, portfolio and blog APIs now return `updated_at`.
- **`NEXT_PUBLIC_SITE_URL`** (build time, optional; defaults to `https://drpythonsolutions.com`). `lib/site.js` is now the only place the domain is defined; `app/layout.jsx`, the blog JSON-LD, `lib/schemas.js` and `ShareModal` read it from there. Staging must set it.

### Changed
- **Seller rating is real.** `SellerProfile.rating` / `reviews_count` are the average and count of client reviews on the seller's projects, kept current by signals; new sellers start at 0 ("no reviews") instead of a static 5.0.
- `/admin/**` and `/dashboard/**` send `noindex, nofollow`. Their layouts are now server components that wrap the unchanged client shells (`components/admin/AdminLayoutClient.jsx`, `components/dashboard/DashboardLayoutClient.jsx`).

### Fixed
- **Flaky `ws/me/` socket test.** The test helper waited for 0.1 s of silence instead of the socket's `hello` frame, so on a slow machine a late `hello` reached a test that expected no frames. It now waits for `hello` first.
- **Chat sockets with stale tokens.** The dashboard's unread dot opened its own socket with the stored token and never reconnected, and the site widget for signed-in users retried forever with the token it started with. Both now use the shared `ws/me/` socket, which takes a fresh token on every attempt and stops when the session ends. The visitor chat now reconnects through `useReconnectingSocket` too.
- **Chat presence was wrong with more than one socket.** A member's "online" flag was deleted by whichever of their sockets closed first (the unread badge, the widget and the chat each open one), so they showed offline while still on the page; and when staff moved between threads in the inbox, the thread they left was told "staff offline". Presence is now counted per socket (`apps/chat/presence.py`, atomic cache counters shared by `ws/me/`, `ws/chat/` and `ws/guest-watch/`), and "offline" is sent only when the user's last socket (for staff, the team's last) closes.
- **Chat messages were marked read without being seen.** Loading history (`/client/communications/messages/`) marked every team message read, and the dashboard's unread dot and the site's chat widget load it in the background. Reading history now changes nothing; the open conversation marks messages read.
- **Clients could send only 30 chat messages an hour.** Every REST send counted against the file-upload limit. Text now has its own limit (`chat_message`, 30/minute); the 30/hour limit applies only to messages with a file.
- **A seller's "project complete" showed up as the client's own message.** The notice was posted into the client's thread under the seller's name; it is now a system message from Dr Python. Existing notices of that kind became system messages in `chat.0006`.
- `Service.save()` copied the seller's rating and review count onto every service, overwriting the service's own. `Service.update_rating_and_reviews_count()` raised `NameError` (`ProjectReview` not imported), so any `ServiceReview` save crashed and the public detail view silently skipped the refresh. A service with no reviews now has rating 0, not 5.0.

### Security
- **Chat attachments are private (R9, chat part).** Files are no longer served from `/media/chat_attachments/` (now 404). Every message carries a link signed for its reader that lasts 1 hour, and the file opens only if that user can still view the conversation (its members and staff). Socket broadcasts carry no link: each socket signs one for its own user. Nginx: `client_max_body_size 60M` on the API host, and a `location /media/chat_attachments/ { return 404; }` block as a second line of defence. Project files are still public and R9 stays open for them.
- **R20 fixed:** the public blog comments endpoint no longer returns commenters' email addresses (on comments, replies or the POST response). Staff moderation still shows them.
- **R21 fixed:** `/public/reviews/` shows project reviewers as "First L." (or "Client"), like seller profiles, instead of their full name or username.
- **R22 fixed:** a blog comment shows a member's avatar only when that member posted it while signed in (`BlogComment.author`, `cms.0007`). Typing someone else's email no longer borrows their avatar. Comments posted before this show initials.
- Two existing leaks logged as R20 (commenter emails on the public blog comments endpoint) and R21 (full client names on `/public/reviews/`).

### Changed
- **Public redesign slice 5b: accessibility and phase 5 close-out.** Lighthouse accessibility is 100 on `/`, `/services/[id]` and `/start-project`, on mobile and desktop. The PRD marks phase 5 done, which finishes the shadcn redesign of all four areas. The testing doc explains how to run Lighthouse.
- **Public redesign slice 5a: token sweep.** Deleted the unused `components/MockupSection.jsx` (hard-coded navy, slate and emerald, imported nowhere). A sweep of the public components and routes found no other raw palette colours, `text-white`, hex values or inline colour styles: the slate colours the phase 4 handoff listed were already replaced. The PRD now plans phase 5 as two slices, with 5b for the Lighthouse accessibility target.
- **Seller redesign slice 4d: phase 4 close-out.** `npm run lint` has no warnings left. The last one, React Compiler skipping `components/admin/DataTable.jsx` (`react-hooks/incompatible-library`, because `useReactTable()` returns functions that can't be memoized), is expected and is now suppressed on that line with a comment. A sweep of the seller tabs found no raw form elements, hard-coded slate or purple colours, or hand-made overlays. The PRD marks phase 4 done and lists what phase 5 (public site) inherits, including the unused `components/MockupSection.jsx`.

### Added
- **Sellers can tag their blog posts, and create tags.** `POST`/`PATCH /seller/blog/` take `tags` as names. A name matches an existing tag case-insensitively; any other name becomes a new tag (`resolve_tag_names` in `apps/cms/services.py`, `SellerBlogPostWriteSerializer`). The limit is 10 tags per post, each up to 50 characters. The new read-only `GET /seller/tags/` feeds the editor's suggestions. Renaming, merging and deleting tags stay staff-only.

### Changed
- **Seller redesign slice 4c: the blog tab on the admin CMS table and editor.** **My articles** (`SellerBlogTab`) is now `CmsTable` in the seller scope, like My portfolio in 4b. Writing and editing open `/dashboard/blog/new` and `/dashboard/blog/[id]/edit` (`CmsEditor`, `SELLER_CMS.blog`), with validation, a Markdown preview, cover and gallery uploads, and an unsaved-changes warning. Sellers can now edit a post (before, they could only create and delete). The seller list shows the comment count as plain text, because moderation is staff-only.

### Fixed
- **Service page package tabs pointed at a missing panel.** In `marketplace/ServicePricingCard`, the active tier tab's `aria-controls` named a tab panel that was never rendered, which cost `/services/[id]` 5 accessibility points. The tier details now render inside `TabsContent`, which has a visible focus ring. `ServicePricingCard.test.jsx` covers it.
- **Seller blog posts save what the form shows.** The old seller form sent `content` and `is_published`, but the API takes `content_markdown` and `published`. A new post was therefore saved with an empty body and stayed unpublished. Its other fields (`sub_headline`, `excerpt`, `category`, `skill_level`, `read_time`, `key_takeaways`) don't exist and were dropped. Tags that didn't exist yet failed the whole save, and a failed image upload showed a preview that was never saved.
- The CMS editor shows a nested API error (such as one bad tag) on its field instead of "[object Object]".

### Changed
- **Seller redesign slice 4b: the portfolio tab on the admin CMS table and editor.** **My portfolio** (`SellerPortfolioTab`) is now `CmsTable` in a seller scope (search, status filter, Published switch, row menu, delete confirmation). Writing and editing open full pages, `/dashboard/portfolio/new` and `/dashboard/portfolio/[id]/edit`, built on `CmsEditor` in the same scope, with validation, a Markdown preview, cover and gallery uploads, and an unsaved-changes warning. Sellers can now edit a case study (before, they could only create and delete). The scope lives in `hooks/useAdminCms.js` (`SELLER_CMS`, `cmsConfig`, `useCmsList`, `useCmsEntry`); the hooks take `scope = 'admin'` by default, so the admin CMS is unchanged. The new `components/admin/cms/CmsEditorPage.jsx` (loading, not-found, error) serves both the admin edit page and the seller pages. In the seller scope the editor's tag list saves to `technologies`, because the tag endpoints are staff-only.
- The CMS tables hide the cover thumbnail below `sm`, so the row menu fits at 360 px (admin and seller).

### Fixed
- **Seller case studies save what the form shows.** The old seller form sent `architecture` and `impact_list`, which the API doesn't accept, so they were silently dropped. A new case study could also be submitted from a later section with no title (fields in hidden sections were never checked), and a failed image upload showed a preview that was never saved.

### Changed
- **Seller redesign slice 4a: projects and services tabs on shadcn.** Seller mode's **Active orders** (`SellerProjectsTab`) and **My services** (`SellerServicesTab`) are tables on the shared `DataTable` with search, a status filter and sorting, and read TanStack Query (`useDashboardData()`, and the new `hooks/useSellerDashboard.js`: `useSellerStats`, `useSellerServices`, `useDeleteSellerService`). Deleting a service uses a confirmation dialog instead of `confirm()` and shows a toast. The earnings cards use the shared `components/dashboard/StatCard.jsx` (moved out of the client `ProjectsTab`). Below `sm`, status moves under the title so the tables fit at 360 px.

### Fixed
- **The seller projects status filter works.** It offered `pending`, `in_progress` and `in_review`, which no project has, so only "All" and "Completed" ever matched. It now uses the API's statuses (active, on hold, completed, cancelled).
- **Seller earnings no longer flash a made-up $320** while loading, and a service without prices no longer shows "$299".

### Security
- **R19: internal notes and the seller's review of the client stay private.** The client and seller project detail (`ProjectDetailSerializer`) returned every activity entry, including staff notes, and gave the client the seller's review of them. Notes are now staff-only (`ActivityLog.NOTE_PREFIX`), and `seller_review` is only returned to staff and the assigned seller.
- **R18: sellers can no longer mark their own invoice paid or accept their own proposal.** Seller PATCH on `/seller/projects/{id}/proposals/{pk}/` and `…/invoices/{pk}/` used the full serializers, which let status, payment fields, totals and the project be written. They now take only the wording, budget and dates (`SellerProposalUpdateSerializer`, `SellerInvoiceUpdateSerializer`, `SellerInvoiceItemSerializer`). The rules in `apps/billing/services.py` also enforce:
  - Answered proposals are locked, and sending a new proposal never overwrites an accepted one.
  - Paid or void invoices, and invoices with a checkout in progress, can't be edited or given new lines.
  - Only drafts can be deleted.
  - Every lookup is scoped to the URL's project and the seller's projects, so anything else returns 404 (adding a line used to fail with a 500).

### Fixed
- **Sending a seller's draft proposal or invoice no longer fails.** `seller_views.py` used `timezone` without importing it, so `…/send/` raised a 500. A proposal sent from the project page now also gets its `sent_at`.
- **The invoice made when a client accepts a proposal now gets a number** (`INV-…`). It used to be saved without one and showed as `#<id>`. Failures while building it are now logged, not swallowed.
- **Signing out no longer logs "Query data cannot be undefined".** The notification queries fall back to an empty count and list when the request ends in a 401.

### Changed
- **Client redesign slice 3f: phase 3 close-out.** The client dashboard has no framer-motion left. `TabPanels` no longer wraps the tabs in `AnimatePresence`, and the Settings tab uses the shared `PageHeader` ("Settings") instead of the old "System Config" heading.

### Fixed
- **The Messages dot clears without an extra render.** `useBuyerCommsUnread` reset its unread flag inside an effect (a `react-hooks/set-state-in-effect` lint warning). It now clears the flag during render when you open `/dashboard/comms`, so the dot is never shown on that page and stays cleared after you leave. Covered by `hooks/useBuyerCommsUnread.test.jsx`.

### Removed
- `components/dashboard/Communications.jsx`, `hooks/useClientChat.js` and `hooks/useBuyerCommsUnread.js` (replaced by the Messages tab and `ws/me/`), and the client-only `api.getChatMessages`, `getClientChatMessagesPage` and `sendChatMessageWithAttachment`. The `/client/communications/messages/` and `send_message/` endpoints still exist but the frontend no longer calls them.
- `components/dashboard/SellerProjectDrawer.jsx`, which nothing imported.

### Changed
- **Client redesign slice 3e: the project page on shadcn and TanStack Query.** `/dashboard/projects/[id]` reads one query per role (`hooks/useProjectDetail.js`) and every action is a mutation that refreshes it, instead of local copies of the project, milestones and files. The 817-line `ProjectSidebar.jsx` is split into one card per file under `components/dashboard/project-detail/sidebar/`. The seller and staff reuse the admin `MilestonesPanel` and `FilesPanel`, which now take the hooks to call. The service picker is a searchable `Popover` + `Command`. `ReviewSection` is a `Form` + zod with star `RadioGroup`s (shared `StarRating`), a portfolio-consent `Checkbox` and a `Dialog` preview instead of a hand-made overlay. Raw file `<input>`s in `ProjectCompleteDialog` and `FilesPanel` are shadcn `Input`s. Billing on the page now counts only this project's invoices.

### Fixed
- **Sellers can add milestones from the project page.** The old page sent `name`, but the API needs `label`, so every add failed.
- **A seller's portfolio image upload is real.** `api.uploadProjectPortfolioImage` called the staff URL, and on any error returned a `blob:` preview as if it had saved. Sellers now use `PATCH /seller/projects/{id}/` (`api.uploadSellerPortfolioImage`) and failures show an error.
- **Staff can upload and delete files and pick the service from the dashboard project page.** The buttons were shown but did nothing (no handler was passed).
- **"Paid" on the project page counts only that project.** It summed the paid invoices of every project the buyer has.

### Removed
- `components/dashboard/ProjectSidebar.jsx`, `ProjectStagePipeline.jsx` and `project-detail/ProjectDetailFooter.jsx`.

### Changed
- **Client redesign slice 3d: projects, vault and billing tabs on shadcn.** **Projects** shows three stat `Card`s and one card per project. Each card has a five-step stage indicator (`components/dashboard/ProjectStageSteps.jsx`), a `Progress` bar, value, deadline and milestone count, and links to the project page. The empty state links to `/start-project`. **Vault** is a `Table` (a card list on phones) with real file sizes and a Download button per file. **Billing** uses `Tabs` for invoices and proposals, with a count badge on each tab and a warning `Alert` when a proposal is waiting for an answer. `components/dashboard/Modals.jsx` is replaced by shadcn dialogs in `components/dashboard/billing/`. `InvoiceDialog` shows dates, the line-item table, notes and Print / Pay. `ProposalDialog` shows the rendered Markdown with Accept, and Decline asks for confirmation in an `AlertDialog`. Sellers get Edit (react-hook-form + zod) and Send for drafts in `ProposalDialog`, and Send plus "Add a line" in `InvoiceDialog`. Each tab reads its own data from `useDashboardData()` and has loading, empty and error states. The open dialog follows the live query, so it refreshes after every action. The proposal Markdown renderer is shared with admin as `components/billing/ProposalMarkdown.jsx`.

### Fixed
- **Project stages show where a project really is.** The old pipeline used stage names the backend doesn't have ("Requirements", "Deploying"), so the dots were wrong. Stages now come from `lib/project-stages.js`, which mirrors `Project.STAGE_CHOICES` (Analysis, Architecture, Dev, QA, Complete).
- **Sellers can add an invoice line with a price.** The old dialog sent `unit_amount`, which the API ignores, so every added line cost $0. It now sends `unit_amount_cents`. Editing a proposal's budget sent `amount`, which was also ignored; it now saves `amount_cents`. Both use the new mutations in `hooks/useSellerProjectBilling.js`, which refresh `seller.projects`.
- **Sellers no longer see buyer actions.** Pay now and Accept/Decline only show in buyer mode. Print is hidden for sellers, because the print view (`/client/projects/{id}/invoices/{pk}/print/`) only allows the invoice's client and returned "Not found" to the seller.

### Removed
- `components/dashboard/Modals.jsx` and the props `TabPanels` passed down for projects, vault and billing.

### Changed
- **Client redesign slice 3c: shell leftovers.** The account menu (`components/UserAvatarDropdown.jsx`, in the public navbar and the client/seller top bar) is rebuilt on shadcn `DropdownMenu` + `Avatar`. It keeps switch mode, become a seller, activate buyer profile, dashboard, settings, marketplace and sign out. Role actions run as a mutation, keep the menu open with a spinner, and show an error in the menu if they fail. In the navbar it uses the teal public theme. Staff "Settings" now goes to `/admin/settings`. The payment-return and set-password notices are shadcn `Alert`s with new `success` and `warning` variants.

### Fixed
- **No hydration mismatch in seller mode.** `useAuthAndUser` read `localStorage` in a `useState` initializer, so the server rendered "Client" and the browser "Seller". The stored role now comes from `lib/active-role.js` (`useSyncExternalStore`). `TabPanels` reads the role from the dashboard context instead of polling `localStorage` every 200 ms.
- **No console error after signing out from the public navbar.** `useMe` returns `null` instead of `undefined` when `/auth/me` fails after sign-out.

### Added
- **In-app notifications for clients and sellers (client redesign slice 3b).** A new `apps/notifications` app (`Notification` model, migration `notifications.0001`) and four endpoints per dashboard: `GET /client|seller/notifications/`, `GET …/unread-count/`, `POST …/{id}/read/`, `POST …/read-all/`. Clients hear about invoices sent and paid, proposals sent, project stage or status changes, completed milestones and the seller's review; sellers about invoices paid, proposals answered, a client cancel, the client's review and staff changes to their projects. Billing and milestone notices fire on status changes (signals), so every path is covered, Stripe webhook included; a failed notice is logged and never blocks the change. The header bell is rebuilt on shadcn `DropdownMenu` with an unread badge, mark-as-read on click, **Mark all read**, and loading, empty and error states (`components/dashboard/NotificationsMenu.jsx`, `hooks/useNotifications.js`). The count is polled every minute. ADR-0013.

### Fixed
- **A seller's invoice is created in one step.** `POST /seller/projects/{id}/invoices/` saved a sent invoice with a 0 total and then added its lines, outside a transaction; a failure in between left a half-made invoice. It is now built as a draft, totalled and sent inside one transaction.

### Removed
- `components/NotificationDropdown.jsx` (placeholder items).

### Changed
- **Client redesign slice 3a: the dashboard's data moves to TanStack Query.** Nothing looks different. Projects, invoices and proposals now load through `hooks/useDashboardProjects.js` and `hooks/useDashboardBilling.js` (query keys `client.projects`, `client.billing`, `seller.projects`). The layout, the tab pages and `/dashboard/projects/[id]` share one cache, so each request runs once. `useDashboard` only carries the signed-in user, role and the comms dot. Accepting or declining a proposal reloads billing from the server instead of patching local state. A failed checkout start is a toast.

### Fixed
- **Switching between buyer and seller reloads projects and billing.** The old hook loaded projects once, for the role the page opened with, so after a switch the vault and billing kept showing the other role's data until a full reload.

### Removed
- `hooks/useProjectsData.js`, `hooks/useBillingData.js`, `hooks/useDashboardNavigation.js`, the unused `components/ui/DatePicker.jsx`, the `react-tooltip` package, and unreachable dashboard components (`Projects.jsx`, `ProjectCard.jsx`, `ProjectHeader.jsx`, `SecureVault.jsx`, `VaultFileItem.jsx`, `modals/ProjectDetailModal.jsx`).

### Changed
- **Admin redesign slice 6e: close-out. Phase 2 is done.** `components/AdminModal.jsx` and `components/ConfirmDangerModal.jsx` are deleted. On `/dashboard/projects/[id]`, **Cancel project** is a shadcn `AlertDialog` (`ConfirmDialog`, which now takes a `cancelLabel`: "Keep project"). **Mark complete** is `ProjectCompleteDialog`, with an optional preview image (JPEG/PNG/WebP/GIF up to 5 MB, checked before sending). Sellers' **Send proposal** (`SellerProposalDialog`) and **Send invoice** (`SellerInvoiceDialog`) are react-hook-form + zod dialogs over `hooks/useSellerProjectBilling.js`. The invoice uses the admin line-item editor, now shared as `components/billing/LineItemsField.jsx` (on phones the description gets its own row). The sidebar `+` buttons that open them are labelled for screen readers.
- **The service editor explains which images work best.** The Images step has a tip: landscape 16:10 (the catalogue card's shape), 1600 × 1000 px ideal, at least 1200 × 750 px, JPEG/PNG/WebP/GIF up to 5 MB, and text kept away from the edges. Limits are in `lib/media.js` (`SERVICE_IMAGE_SIZE`, `IMAGE_FILE_RULES`).
- The client and seller dashboard mounts a Sonner `Toaster`, as the admin area does.

### Fixed
- **Existing services can be saved again.** Their images are stored as site paths (`/media/services/…`, `/images/service-code.png`), and both the editor and `SellerServiceWriteSerializer` only accepted `https://` URLs, so every save failed with "Use a full image URL starting with https://, or leave it empty." Site paths are now accepted on both sides (`services.clean_image_ref`, `isImageRef` in `lib/media.js`). `/media/…` previews load from the API host. A value that really is unusable says "This image can't be used. Upload it again or remove it."
- **Older listings' revisions load.** Four seeded services store revisions as text ("2 Revisions", "Unlimited"), which the number field showed as empty and refused. "2 Revisions" now reads as 2. "Unlimited" asks for a number ("This package said “Unlimited”. Enter a number from 0 to 100.") instead of quietly saving 0.
- **Toasts show in the client and seller dashboard.** No `Toaster` was mounted there, so the 6c settings and 6d seller service editor toasts never appeared. The seller proposal and invoice code called a `window.__showToast` that was never defined, and `dashboard/Modals.jsx` fell back to `alert()`.
- **A seller's proposal message is sent.** The old form posted `content`; the API reads `body_md`, so every proposal went out with an empty body.
- **The invoice due date is sent.** The old seller form had Due date and Currency fields that were never posted. Due date is sent now; Currency is gone because the API has none.
- **Seller invoices no longer lose a cent.** `POST /seller/projects/{id}/invoices/` computed `int(float(x) * 100)`, so $19.99 became 1998 cents. It now rounds with `Decimal`, and a bad amount or quantity is a 400 instead of a 500 or a half-made invoice.
- **The completion image is really saved.** Marking a project complete with an image saved a local `blob:` URL that only worked in that browser tab. The image now goes up as `portfolio_image` in the same PATCH as `status=completed` (`api.completeAdminProject(id, file)`, new `api.completeSellerProject(id, file)`). A failed cancel or complete now shows a toast instead of failing silently.

### Security
- **R17 fixed:** `portfolio_image` on the admin and seller project PATCH endpoints had no size or type check and kept the client's filename. It now uses the R13 rules (JPEG, PNG, WebP or GIF by the bytes, ≤ 5 MB, `portfolio_images/<uuid>.<ext>`).

### Removed
- `components/AdminModal.jsx`, `components/ConfirmDangerModal.jsx`, `components/dashboard/project-detail/ProjectCancelModal.jsx` and `ProjectCompleteModal.jsx`.

### Changed
- **Service editor rebuilt on shadcn, admin redesign slice 6d** (`components/services/ServiceEditor.jsx` over `hooks/useServiceEditor.js`), used by `/admin/services/new`, `/admin/services/[id]/edit`, `/dashboard/services/new` and `/dashboard/services/[id]/edit`. A **five-step wizard** instead of five tabs: Overview (with a Markdown preview) → **Packages** (a tab per package with an *Offer this package* switch, so a service can have one, two or three packages; a tab with errors gets a red dot) → Details (highlights, FAQ, delivery roadmap; reorder with buttons) → Images → **Review** (a summary of every step with Edit links; staff also set Published, Featured and badges here). Back and Next sit at the bottom and the submit button only appears on the last step. A new service unlocks steps one at a time: Next checks the current step, and later steps stay locked until it passes. An existing service can jump to any step. react-hook-form + zod; a server error opens the step (and package tab) of its field. Leaving with unsaved changes asks first.
- **Seller listings are reviewed before they go live.** New `Service.approval_status` (`pending`, `approved`, `rejected`) with `review_note`, `submitted_at`, `reviewed_at`, `reviewed_by` (migration `services.0008`; existing services default to `approved`). A seller's new listing is saved as *Pending review* and hidden; any content change to an approved listing sends it back to review and hides it until approved again (a save with no changes doesn't). Staff see *Pending review* / *Changes requested* in `/admin/services` (status filter, **Review** link, pending count) and get a review bar in the editor: **Approve and publish**, or **Request changes** with a required note that the seller sees on their listing and in the editor. Services created by staff are approved at once. Public list, detail, order, favourite and checkout only use approved, published services (`Service.objects.live()`).
- **Images are uploaded from the computer only** in the service editor (admin and seller): the cover and gallery URL boxes are gone. The CMS editor keeps its URL boxes.
- The cover and gallery fields moved from `components/admin/cms/` to `components/media/` (`ImageUrlField`, `GalleryField`); the upload hook is now a prop, so the CMS and service editors share them. The unsaved-changes warning is `hooks/useUnsavedWarning.js`.

### Fixed
- **Editing a service no longer wipes its category, delivery time and full description.** The read API calls them `category`, `delivery` and `longDescription`; the old form read the write names, found nothing, and saved its defaults over them.
- **Sellers can upload service images.** The editor called the staff-only upload and got 403, then kept a `blob:` preview that was never saved. The seller portfolio and blog tabs had the same problem and now use the seller upload too.
- The category picker loads (it called `/services/categories/`, which doesn't exist; now `/public/services/categories/`). A stored category that's no longer in the list is kept.
- A refused upload says why ("Images must be 5 MB or smaller.") instead of "Bad Request", in the CMS editor too.
- A failed save showed a browser `alert`; a failed upload fell back to a local preview that looked saved.
- Sellers can no longer publish their own listing: `is_published` is ignored on `/seller/services/`, and staff can't switch on a listing that isn't approved ("Approve this service before publishing it.").

### Security
- **R13 fixed:** `/admin/services/upload-image/` checks the bytes (JPEG, PNG, WebP or GIF), refuses files over 5 MB and stores `services/YYYY/MM/<uuid>.<ext>` instead of the client's filename. New `POST /seller/services/upload-image/` with the same rules.
- **R16 fixed:** sellers could set their listing's rating, review count, views, featured flag, badges and slug, or reassign it, because the seller endpoints used the admin serializer with every model field. Listings were also editable by any seller whose username matched the listing's `seller_name`. Writes now accept only the editor's fields, the package/FAQ/roadmap JSON is validated server-side (prices > 0, at most 2 decimals), and ownership is `seller_user` only. `PUT /seller/services/{id}/` is gone (PATCH only).

### Removed
- `components/services/ServiceForm.jsx` and `useAdminService` (replaced by `useEditableService('admin' | 'seller', id)`).

### Changed
- **Account settings rebuilt on shadcn, admin redesign slice 6c** (`components/settings/`, over `hooks/useAccount.js`). `/admin/settings` and the client/seller Settings tab now use the same forms: `ProfileForm` (react-hook-form + zod, a live username check, sends only the changed fields, **Discard changes**) and `SecurityPanel` (`PasswordCard`, `TwoFactorCard`, `SessionsCard`). A new password is checked against the sign-up rules with the same live checklist, and server errors land on their field. Sessions show the browser and OS, mark **This device**, and **Sign out everywhere else** asks first. After turning 2FA on or off the user is reloaded instead of the whole page. Saving the profile updates the admin header straight away.
- **Two-factor sign-in has its own screen.** After the password, accounts with 2FA see a screen with only the 6-digit code (and who they are signing in as), instead of the username and password fields with a code field added below. A wrong code shows on the code field. **Use a different account** goes back to the sign-in form with the username kept and the password cleared.
- The client/seller Settings tab uses shadcn `Tabs`; the dashboard no longer carries the settings form state (`useSettings` now only holds the open view).

### Fixed
- **Turning off 2FA no longer signs you out on this device.** The server keeps only the session whose refresh token comes with the request, and the client never sent it, so every session was revoked, including the current one.
- **A failed profile save** said "Failed to save settings" in a browser `alert`. It now shows the server's message on the field it concerns.
- Picking a new profile photo can be undone before saving. (The old **×** looked like "remove my photo" but never removed the saved one; removing a saved photo isn't supported by the API yet.)

### Removed
- `components/dashboard/{PersonalInfoSettings,SecuritySettings,AvatarUpload}.jsx` and `hooks/useAdminSettings.js`, replaced by `components/settings/` and `hooks/useAccount.js`.

### Security
- **R15: the session endpoints no longer log refresh tokens.** `/auth/sessions/` and `/auth/sessions/revoke-all/` printed request cookies, request bodies and token prefixes to the API log on every call.
- **R14 logged (open):** turning on 2FA sends the provisioning URI to `api.qrserver.com` to draw the QR code.

### Changed
- **Chat sockets reconnect reliably** (`hooks/useReconnectingSocket.js`, used by the admin inbox and `/dashboard/comms`). The admin inbox's live feed (`ws/guest-watch/`) never reconnected, so a dropped connection silently froze the inbox and made the team look offline to clients. The thread sockets gave up after 5 tries and never refetched, so messages sent while they were down didn't appear. Now every socket retries without a limit (2 s up to 30 s, at once when back online or back on the tab), gets a fresh access token for each attempt, refetches the history and lists after reconnecting, and shows **Reconnecting…** under the header while it's down.
- **One dashboard frame for admin, seller and client** (`components/shell/`). A full-width sticky header (logo, then the sidebar toggle, page search, actions) sits above the sidebar, so the header and logo stay visible with the sidebar expanded, collapsed or open as the mobile drawer. Before, the logo lived only in the sidebar and disappeared below 1024px.
- **The seller/client sidebar is a shadcn `Sidebar`** (collapsible to icons, a drawer below `lg`), replacing the hand-built one with its own backdrop and `z-[101]` overlay. The role switch now goes through `useDashboard().handleSwitchRole`, so the dashboard data follows the new role; the old sidebar only flipped its own label.
- **Mobile search fills the header row.** The admin search was a 36px icon below 640px, and the seller/client search box was hidden on phones and filtered nothing. All three now open a Ctrl/⌘ K page search.

### Fixed
- **A chat with more than 50 messages now scrolls to a message that arrives by refetch.** The newest page stays at 50 (one in, one out), so the message count didn't change and the list didn't scroll down to it.
- **A dropped connection during a token refresh no longer signs you out.** A network error while refreshing (offline, or the API restarting) cleared the tokens; now only a refused refresh does.
- **Escape closes the mobile sidebar drawer.** Opening it focused the first menu item, which opened that item's hidden tooltip; the tooltip took the Escape.
- **Client/seller Messages tab:** the chat no longer scrolls its own header and messages out of view when it opens (it used `scrollIntoView`, which also scrolled the `overflow-hidden` frame), and the panel follows the header and sidebar instead of being pinned at `top: 100px; left: 256px`.
- **The visitor's page was never stored.** The widget sent only the path (`/services`) and the server keeps only full `http(s)` URLs, so `page_url` stayed empty. It now sends the full URL, again on every page change.
- `useDashboard()` now returns `activeRole` and `isSeller`; `components/dashboard/Modals.jsx` already read them and always got `undefined`.

### Removed
- `app/dashboard/DashboardView.jsx` and `components/dashboard/Billing.jsx`: old copies of the dashboard shell that nothing imported. `DashboardLoadingState` no longer draws a second sidebar and top bar inside the layout.

### Performance
- **Chat lists cost a fixed number of queries.** `/admin/clients/`, `/admin/sellers/`, `/admin/communications/` and `/admin/guest-communications/` ran several queries per row for the unread count and last message, and the client and seller lists ran a `get_or_create` per row on every load. The summaries are now subquery annotations (`apps/chat/selectors.py`), and listing no longer creates threads (`chat_thread_id` is `null` until the first message). Tests check that the query count doesn't grow with the number of rows.
- **The visitor list no longer sends every message of every session.** Rows carry only `unread_count` and `last_message` (now with its `id`); the open session loads its messages from the detail endpoint.
- **Paged chat history.** The history endpoints take `?limit=&before=` and return `{results, has_more}`. The admin inbox loads 50 messages at a time with a **Load older messages** button that keeps your place. Without `limit` the endpoints return the whole history, so the client dashboard and widget are unchanged.
- **Shared cache.** With `DJANGO_DEBUG=False`, Django's cache is Redis (`REDIS_CACHE_URL`, default `redis://redis:6379/2`), so throttles, chat rate limits and presence hold across workers.
- **No `--reload` in production.** The API container runs `uvicorn --reload` only when `DJANGO_DEBUG` is true; otherwise `--workers ${UVICORN_WORKERS:-1}`. Rebuild the image on the server for it to apply.

### Added
- **Chat replies.** `ChatMessage.reply_to` (migration `chat.0003`) lets a message quote an earlier one in the **same** thread. Send `reply_to` with the REST form or the `ws/chat/` frame; a message from another thread, a non-integer or an unknown id is refused. Messages now carry `sender` (`{name, avatar}`) for per-row avatars and a `reply_to` preview (first 140 characters), which turns `null` if the original is deleted.
- **Chat info-card stats.** `GET /admin/communications/{id}/peer-stats/` (staff; thread id, `CLT-`, `SLR-` or username) returns a client's projects, active orders and total paid, and a seller's completed projects, active orders and earnings, in integer cents from paid invoices. `GET /client/communications/team-stats/` returns the caller's own totals and the team's timezone from the new `SUPPORT_TIMEZONE` setting.
- Admin thread lookups accept `SLR-` seller profile ids as well as `CLT-` ids and usernames.
- **Visitor time zone and country** (`GuestChatSession.timezone` / `.country`, migration `chat.0004`). The widget sends the browser's time zone with its page, and looks up the country from the IP only once the visitor opens the chat (once per browser session). Staff get changes live as an `identify` event on `ws/guest-watch/`.
- **Chat redesign, admin inbox and `/dashboard/comms`.** An avatar beside every message (each staff member's own), neutral bubbles instead of the teal fill, and no centred column: incoming messages start at the left edge and yours end at the right, each bubble sized to its content. **Reply** on each client/seller message: a quote bar above the box (Esc cancels), and the sent reply quotes the original; clicking the quote scrolls to it and highlights it. Visitor chats have no replies.
- **Info card beside a conversation** (`components/chat/ChatInfoPanel.jsx`). Staff see a client's projects created, active orders, total spent, local time, country and joined date (with **View projects**), or a seller's projects completed, active orders, earnings and local time. For a visitor: visitor ID, the page they are on now (updated live), local time, country, email, first seen and last active. Clients and sellers see a Dr.Python team card with the team's local time and their own totals. From `xl` it is a column you can hide (remembered); below `xl` it opens from the header as a side sheet, so the chat layout doesn't change on small screens. The header line is now just Online, Offline or Typing; email and the Projects button moved into the card.

### Changed
- **`/dashboard/comms` runs on the shared chat components** (`ChatMessageList`, `ChatComposer`, `ChatInfoPanel`) over TanStack Query (`hooks/useClientChat.js`): paged history with **Load older messages**, optimistic sends with Retry, and a socket that reconnects. Attachments now send (the old footer collected files but never uploaded them). The "Sellers"/"Clients" tab of made-up people (all of them the same support thread) is removed.
- The chat stays pinned to the newest message while images and file previews load.
- Shared chat pane hooks moved to `hooks/useChatPane.js` and the pane parts to `components/chat/ChatPaneParts.jsx`, used by the admin inbox and the dashboard.

### Removed
- `components/dashboard/{ChatBody,ChatHeader,ChatFooter}.jsx`, replaced by the shared chat components.

### Security
- **Visitor `identify` frames are rate-limited** (30 a minute per session). Each changed detail is a database write and a message to every staff member, so a script flipping pages could flood the inbox. The country check also stopped accepting digits and underscores after the first letter.
- **Chat sockets no longer trust the client's frames.** A signed-in client could send `{"type": "typing", "is_staff": true, "sender_id": …}` or a `presence` event and the server relayed every field, so staff typing or presence could be faked; a visitor's typing event was spread into the admin feed the same way. Typing, presence and read-receipt events are now built by the server from the socket's user, and anything else in the frame is dropped.
- **Chat socket messages go through the service layer.** Messages sent over `ws/chat/` skipped `services.create_chat_message`, so they had no 5,000-character cap. Visitor messages and staff replies to visitors had no cap either. All of them are now validated, and a refused message gets an `{"type": "error"}` frame.
- **Chat rate limits (R6):** 20 socket messages a minute per user, 10 a minute per visitor IP, and 10 new visitor sessions an hour per IP. Visitor session ids must be UUIDs, and `identify` keeps only a valid email and an `http(s)` page URL.
- **Admin thread endpoints:** reading a conversation's messages no longer creates a thread for whatever username is in the URL, clear and delete return 404 instead of creating one first, and staff accounts can't be made thread targets. `/admin/communications/` no longer exposes create, update and delete routes for threads (they returned 500s).
- Unknown WebSocket paths, including non-numeric thread ids, are refused with close code `4004` instead of raising "No route found" (or a `ValueError` on `int()`) with a traceback. The `print` calls that logged usernames on every socket connect are gone.
- **CMS image uploads are checked.** `/admin/cms/upload-image/` used the services upload view, which accepted any file of any size and kept the client's filename in the stored path. It now has its own view: the type is detected from the bytes (JPEG, PNG, WebP or GIF only), files over 5 MB are refused, and files are stored as `cms/YYYY/MM/<uuid>.<ext>`. The services upload has the same gap; it's logged as **R13**.
- **R7 (auto-approved comments) is mitigated:** staff can now hide or delete comments after they're posted.
- `POST /client/projects/{id}/review/` had no ownership or status check: any signed-in user could review any project at any time and overwrite its `completion_image_url`. It is now limited to the project's own client, only once the project is completed, once per project, with ratings checked to be 1–5, and it ignores `completion_image_url`. The client review form and `api.submitProjectReview` no longer fake success when the request fails.
- **R12:** clients could PATCH their own project's `value`, `stage`, `progress`, `status` and `client` through `/client/projects/<id>/`, and assigned sellers could do the same through `/seller/projects/<id>/`. Clients can now only cancel an open project. Sellers can only change stage, status and the deliverable image.

### Fixed
- **Chat sockets no longer crash when a group event reaches a socket the browser just closed** (a tab reload, two tabs on one conversation). The server refused the send with `RuntimeError: Unexpected ASGI message 'websocket.send'`, the consumer died before its disconnect cleanup, and staff presence counts could be left wrong. A shared `SocketConsumer.send` drops that one error; the queued disconnect still cleans up.
- **Deleting a seller's conversation** from the inbox failed with a 400: it sent the seller profile id (`SLR-…`), which the server looked up as a username. Threads are now deleted by their thread id. Deleting a client's conversation also no longer removes the client from the list until a reload; the row stays, without messages.
- Admin chat URLs (`api.getChatMessages`, `api.sendChatMessage`) now URL-encode the thread target, because the inbox can pass a username there to start a new thread.
- Inbox rows no longer read the avatar initials aloud before the name ("AL Ada Lovelace").
- **Focus returns to the ⋯ button when a confirm dialog opened from a row menu closes** (admin inbox, CMS, leads and every other row menu). `lib/use-return-focus.js` captured the menu item as the opener, but the item unmounts with the menu, so focus fell to `<body>`. It now returns to the button that opened the menu.
- Admin sockets (inbox, sidebar unread) no longer log "WebSocket is closed before the connection is established" when the page unmounts mid-connect: a socket still connecting is closed once it opens (`lib/close-socket.js`).
- **CMS Markdown preview** used a regex that built HTML and passed it to `dangerouslySetInnerHTML`, so a post body could inject markup into the admin page. The preview now renders through `components/content/Markdown.jsx` (react-markdown, raw HTML escaped).
- **CMS cover uploads** saved the relative `/media/…` path into `cover_image_url`, which is a `URLField`, so the save was rejected. The absolute URL from the upload response is saved instead. A failed upload no longer leaves a local preview that doesn't match the saved value.
- **Focus returns to the opener when a dialog, alert or sheet closes.** Radix modals focus their own trigger on close; ours are opened from state with no trigger, so focus fell to the page and keyboard users lost their place. `DialogContent`, `AlertDialogContent` and `SheetContent` now remember what opened them (`lib/use-return-focus.js`).
- **Messages deep links** (`/admin/communications?client=…` / `?seller=…`) now open that chat when followed from another page. The link was read from `window.location`, which still holds the previous URL during a client-side navigation, and tidying the URL afterwards remounted the page. It now uses `useSearchParams` and keeps Next's history state when tidying.
- **Projects toolbar** no longer squeezes the search box with five filters: it wraps to a second row on laptop widths.
- Project detail polish: a solid focus ring on collapsible card headers, a shorter "Local time not known yet", and rating tiles that fit at 360px.
- **Pointer cursor on every clickable element.** The old global rule covered only `button` and `a`, and forced a pointer even on disabled buttons. It now also covers ARIA roles (options, menu items, tabs, switches, checkboxes, radios, comboboxes), cmdk rows, collapsible triggers, labels and draggable cards, with `not-allowed` on disabled controls. The shadcn `select`, `dropdown-menu` and `command` items use `cursor-pointer` instead of `cursor-default`. Rules are in `docs/06-design.md` › Interaction rules.
- The project page countdown and the admin board disagreed by the viewer's UTC offset (6 hours in Dhaka). The page used `new Date("2026-12-03")`, which is midnight **UTC**. Both now use `deadlineMoment()` in `lib/project-meta.js`, and the seller projects list shows the due date without a UTC shift.
- **Project stage and status stay in step.** Moving a card to Complete marks the project completed (and stamps `completed_at`). Completing a project moves it to the Complete column. Reopening a completed project clears `completed_at`. Sellers can't change the stage of a completed or cancelled project; the lock used to exist only in the admin UI. `progress` can't be typed in any more, because milestones drive it. The dashboard's "active projects" now counts by status, so it matches the projects page.
- Stage and status changes are logged as `Stage: QA → Dev.`, instead of "details updated".
- The Board/List tabs and "Show closed" on `/admin/projects` no longer stick. They used `router.replace()`, which re-requested the page through the auth proxy on every click; they now use `history.replaceState(null, …)`. The state must be `null`: passing the current `history.state` (which carries Next's `__NA` marker) makes Next skip the `useSearchParams` update, so the controls stuck after the first navigation.
- Form errors, invalid-field labels and error alerts on the dark dashboards were `#D60000` on navy, about 3.4:1 (fails WCAG AA). They now use red-400 there; public pages are unchanged. Found in the admin UI review.
- The admin leads table no longer scrolls sideways at desktop widths, because long "Type" values now wrap.

### Changed
- **Admin Messages inbox** (`/admin/communications`) rebuilt on shadcn, phase 2 slice 6b. It is built from `components/admin/inbox/*` over `hooks/useAdminInbox.js` (TanStack Query), with no framer-motion, hard-coded colours or hand-built modal:
  - **Tabs** for Clients, Sellers and Visitors, each with an unread total. Every tab has search, `Skeleton` loading rows, an empty state and an error state with Retry.
  - **Rows** show an online dot, a relative time ("Yesterday", weekday, date), an unread badge, live typing and read ticks. Delete is in a row menu any keyboard can reach (it used to appear only on hover), and asks through `ConfirmDialog`.
  - **Conversations** use the shared `ChatMessageList` and `ChatComposer`, so messages are grouped by day under date separators, like the public widget.
  - **Attachments:** admins can now send a file to clients and sellers (`api.sendAdminChatMessageWithAttachment`). The paperclip button used to do nothing.
  - **Sending** to clients and sellers goes over REST (which saves and broadcasts), with an optimistic bubble and Retry if it fails. A client or seller with no thread yet can now be messaged; the first message starts the thread.
  - **URL:** the selection lives in the URL (`?tab=…&id=…`) instead of `sessionStorage`. Old `?client=` / `?seller=` links still work.
  - **Order:** conversations are sorted by their latest message (newest first); people with no messages go last.
  - **Live updates** from `ws/guest-watch/` are written into the query cache by pure reducers (`lib/admin-inbox.js`), and a "typing" that never ends clears itself after 4 s.
  - Removed: `components/admin/{ChatWindow,ChatBody,ChatFooter,ChatHeader,ClientListPanel,ClientRow,SearchInput,EmptyChatState}.jsx`.
- `ChatComposer` takes `attach` (`'on' | 'signin' | 'off'`), `inputId` and `placeholder`. The widget's notification sound, message normaliser and error text moved to `lib/chat-messages.js`, and `useNow` to `hooks/useNow.js`, so the widget and the inbox share them.
- **Admin CMS** (`/admin/cms`) rebuilt on shadcn, phase 2 slice 6a. It is built from `components/admin/cms/*` over `hooks/useAdminCms.js` (TanStack Query), with no framer-motion, `AdminModal`, `alert()` or `confirm()`:
  - **Tables:** Portfolio and Journal `Tabs`, each a `DataTable` with search, a status filter and a row menu (edit, view on site, delete through `ConfirmDialog`). Loading, empty and error-with-Retry states.
  - **Publishing:** a Published `Switch` on both tabs that updates optimistically and rolls back on error. Case studies used to show a fixed "Live" badge, and their `is_published` couldn't be changed here.
  - **Editor:** its own page, `/admin/cms/{portfolio|blog}/new` and `/admin/cms/{portfolio|blog}/{id}/edit`, built with `Form` + zod (`lib/schemas/cms.js`) and loaded through new `api.getAdminPortfolioItem` / `api.getAdminBlogPost`. Content sits in the main column; publishing, tags and details in a side column. Saving returns to the right tab (`/admin/cms?tab=journal` for posts), and the browser warns before closing the tab with unsaved edits. Field errors from the server (e.g. a duplicate slug) appear on the field. The slug follows the title on new entries until it is edited. Tags are a searchable multi-select that can create new ones; missing tags are created on save, without fetching the tag list again.
  - **New portfolio fields:** category, client name, impact, live URL and GitHub URL. Before, these could only be set in Django admin.
  - **Images:** blog posts and case studies both have a cover image and a **gallery** of up to 12 images (new `gallery` JSON fields and `BlogPost.cover_image_url`, migration `cms.0004`). The editor's Images card uploads several files at once, adds by URL, reorders, sets a gallery image as the cover and **inserts an image into the content** at the caret. Before, blog posts couldn't get an image from admin at all (only `featured_image`, a file upload), and the old portfolio "gallery" was silently dropped because the model had no such field. The seller blog form's `cover_image_url` is now saved too.
  - **Public pages:** case studies show the cover plus gallery as a carousel; blog posts keep the cover on top and show the gallery as a carousel below the article. The carousel is now shared (`components/content/ImageGallery.jsx`; `ServiceGallery` re-exports it). Blog cards and social previews use the new `cover_url`.
  - **Comments:** the Journal table shows views, likes and comment counts, and a Comments sheet lets staff hide, show or delete comments (`GET /admin/cms/blog/{id}/comments/`, `PATCH`/`DELETE /admin/cms/comments/{pk}/`). Hidden comments disappear from the public post.
  - **Tags tab:** usage counts, rename (case-insensitive duplicates refused), merge into another tag (`POST /admin/cms/tags/{pk}/merge/`) and delete.
- **Admin project detail** (`/admin/projects/[id]`) rebuilt on shadcn, finishing phase 2 slice 5. It is now built from `components/admin/projects/*` over `useAdminProject`, with one request instead of three. It has a header with Edit, Mark complete and Cancel project, a stage stepper, and Milestones / Files / Billing / Activity tabs, plus a details aside where status, stage and priority can be changed inline. Also:
  - closed projects are read-only until set back to Active;
  - a not-found state for unknown IDs;
  - Sonner toasts replace the hand-rolled toast;
  - `AdminModal`, `ConfirmDangerModal` and framer-motion are no longer used on this page.
  - completing a project (Mark complete, the Status select or a board drag onto Complete, by staff or seller) posts a chat message to the client, creating their thread if needed. It is sent after the update commits (`projects/services.py`);
  - proposals have their own **Proposals** tab (`ProposalsPanel`); Billing shows invoices only;
  - the **Service** row is a select of all services plus "Custom project";
  - the deadline shows a live countdown (days, hours, minutes, seconds) while the project is open;
  - the client card's **Messages** button opens that client's conversation (`/admin/communications?client=…`).
  - the seller card matches the client card (ID, level, email, Messages) and has **Replace** / **Assign seller**. `PATCH /admin/projects/{id}/` now accepts `assigned_to` (a seller's or staff member's user id, or `null`), the project detail returns `assigned_to`, and a reassignment is logged as "Seller: A → B." Sellers still cannot change it through `/seller/projects/{id}/`.
  - the Project Brief, Workspace (tabs) and new Reviews cards are collapsible and always start open;
  - the seller picker has a search box;
  - client and seller cards show the person's **local time** and how far it is from yours. The dashboard reports each signed-in user's browser timezone once per session (`POST /auth/timezone/`, new `SellerProfile.timezone` in `users.0005`); until then the card says it's unknown;
  - the seller card has **All projects**, which opens the projects list filtered by that seller. `/admin/projects/` accepts `assigned_to`, and the page has a Sellers filter (`?seller=`);
  - a collapsible card now toggles from anywhere on its header, not only the chevron;
  - a **Reviews** card shows the client's review and the seller's review in two tabs, with why each is still missing.
- **Seller reviews of clients:** new `SellerReview` model (`projects.0006`) and `GET/POST /seller/projects/{id}/review/`. The assigned seller can review the client once, after the client has reviewed the project. Sellers see a "Review the client" card on completed projects.
  - **Removed:** `components/dashboard/ProjectBrief`, `ProjectMilestones`, `ProjectTags`, `ProjectActivityLog` and `ProjectProtocolFooter`, which only this page used.
- **Admin projects list** (`/admin/projects?view=list`): status (Active, On hold, Completed, Cancelled) has its own sortable column. Before, it was a badge inside the Stage cell and was hidden for active projects.
- **Project stages:** the `Staging` stage is removed; the pipeline is Analysis → Architecture → Dev → QA → Complete. Migrations `projects.0004` (moves Staging projects to QA) and `projects.0005` (choices).
- **Admin project board:**
  - admins can drag any card, completed and cancelled ones included, to any column; dragging a completed card out of Complete reopens it;
  - each card and list row has "Move to stage" and "Set status" menus, so cancelled → active or completed → active takes one click (the details card has a Status select too);
  - the board is full width, with the five stages sharing the row (it scrolls sideways below about 60rem);
  - completed and cancelled projects are hidden unless "Show closed" is on, in both the board and the list;
  - the card and row menu items show a pointer cursor;
  - deadlines count down to the **end** of the deadline date in local time, and switch to hours, then minutes, in the last day (e.g. "10 hours left" instead of "1 day left"). A project is overdue only once its deadline day is over, which matches the backend's `is_overdue`.
  - cards are sorted by priority, then deadline;
  - column totals count open projects only;
  - toasts use stage names ("moved to Development") and show the server's reason when a move is refused;
  - on touch screens the drag grip is hidden and cards move through their menu.
- **Admin redesign, phase 2 slice 4: billing** (`/admin/billing`):
  - **Layout:** stat cards and shadcn `Tabs` for invoices, proposals and payments. Each tab is a `DataTable` with search, a status filter and a row menu.
  - **New invoice:** a `Dialog` built with `Form` + zod (`lib/schemas/billing.js`). It has a project `Select`, a due date on Popover + Calendar (`DateField`) and line items via `useFieldArray`. Prices are entered **in dollars** with a live total and sent as integer cents; the old form asked for raw cents. An invoice now needs at least one line item. If a line item fails after the invoice is created, the error says the draft exists.
  - **Invoice sheet:** add and remove line items while it's a draft, send (needs at least one line), mark paid or unpaid, print.
  - **Proposal preview:** renders the Markdown body with `react-markdown`, which escapes raw HTML. It used to show raw text.
  - **Delete:** an `AlertDialog` with the real amount and project. The old modal got the wrong props and always showed placeholder text.
  - **Removed:** `alert()` (replaced by toasts), the copied `getApiBaseUrl` (the page uses `API_BASE_URL` from `lib/api`), and framer-motion.
  - **Unchanged:** the print link still passes `?token=` (logged as a follow-up).
- **Admin redesign, phase 2 slice 3: leads, clients, reviews and services tables.** All four pages use a shared `components/admin/DataTable` (search, filter, sort, pages), `StatusBadge` and a row `DropdownMenu`. Data loads through TanStack Query hooks, and every page has loading, empty and error-with-Retry states. Toasts replace `alert()`, and `ConfirmDialog` (`AlertDialog`) replaces `confirm()`.
  - **Leads:** the detail view is a `Sheet`. It offers every status except Converted; before, only New, Reviewed and Quote Sent could be picked.
  - **Clients:** the detail `Sheet` lists that client's projects, loaded from `/admin/projects/?client=`. This replaces "View projects" and "Send message", which had no handlers. `api.getAdminProjects` now accepts `client`.
  - **Reviews:** hovering or focusing a rating shows the three sub-ratings. The page shows the deliverable link and portfolio consent.
  - **Services:**
    - a Published `Switch` that updates optimistically and rolls back on error;
    - a "View on site" item for published services;
    - the edit page now has loading and error states;
    - the unreachable 5-tab edit modal and its helpers were deleted (about 550 lines).
- **Dependencies:** `@tanstack/react-table` is pinned to v8. v9 has a different API.
- **Admin redesign, phase 2 slice 2: the dashboard** (`/admin`):
  - **Data:** loaded through `useAdminStats` / `useAdminActivity`.
  - **States:** a `Skeleton` while loading, and an error with Retry.
  - **Stat cards:** shadcn `Card`.
  - **Charts:** shadcn `chart` with the `--chart-*` colours, in `RevenueChart`, `ProjectStatusChart` and `ClientAcquisitionChart`. Status colours follow 06-design §1.
  - **Activity:** listed in a `ScrollArea`.
  - **World map:** restyled with tokens; it no longer uses emojis.
- **Removed:**
  - the placeholder datasets in all three charts and the map, including 12 fake clients with `randomuser.me` photos. Each now shows an empty state when there's no data;
  - framer-motion and inline styles on the dashboard.
- **Shared components:** `PageHeader`, `ErrorState` and `EmptyState` in `components/admin/PageState.jsx`, for every admin screen.
- **Admin redesign, phase 2 slice 1: the shell.** `app/admin/layout.jsx` now uses a shadcn `Sidebar` (`components/admin/AppSidebar.jsx`: collapsible to icons, a `Sheet` below `lg`) and `components/admin/AdminTopbar.jsx`, a sticky top bar with these parts:
  - a Ctrl/⌘ K command palette that jumps to any admin page (it replaces the search box, which filtered nothing);
  - a notifications menu built from the real unread counts (no more placeholder items);
  - a `DropdownMenu` account menu, whose Settings item now opens `/admin/settings`.

  Other changes:
  - **Removed:** the fake "System: Uptime 99.9% / Ping 14 ms" card and the message button, which did nothing.
  - **Toasts:** Sonner is mounted in the admin layout.
  - **Settings:** `/admin/settings` uses shadcn `Tabs`.
  - **Page fixes:** pages render inside the new content area. Communications no longer positions itself absolutely, and the service new/edit pages dropped their extra top padding.
- **Admin data moved to TanStack Query:**
  - `useAdminSession` handles the staff user and logout. Logout now also clears the query cache.
  - `useAdminUnread` replaces `useAdminCommsUnread`, `useAdminLeadsUnread` and `useAdminReviewsUnread`. It opens one guest-watch socket instead of one per hook instance.
  - `useAdminSettings` holds the settings form state.

  `useAdminDashboard` is gone. Settings used to call it a second time, which repeated `getMe`, the 30 s polling and the WebSocket. Failed saves now show a toast instead of `alert()`. Admin query keys live under `queryKeys.admin.*`.
- **New shadcn primitives:** `sidebar`, `alert-dialog`, `dropdown-menu`, `table`, `sonner`, `chart`, `tooltip`, `command`, `switch`, `checkbox` and `scroll-area`, with the local edits listed in [07-frontend §6](07-frontend.md#6-shadcnui-conventions).
- **New dependencies:** `sonner`, `cmdk`, and `@tanstack/react-table` (headless; used for the admin data tables in the next slices).
- **PostgreSQL 16 is the database** ([ADR-0009](adr/0009-postgresql.md)). New `db` service in `docker-compose.yml` (`postgres:16-alpine`, named volume `pgdata`, no published port, `pg_isready` healthcheck; the API waits for it). `DATABASES` uses PostgreSQL when `POSTGRES_HOST` is set (Compose sets `db`; `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` come from `.env`), or `DATABASE_URL` via `dj-database-url` when set. Host runs with neither still fall back to `backend/db.sqlite3`. `DB_CONN_MAX_AGE` defaults to 0 (ASGI). Dependencies: `psycopg[binary]` 3, `dj-database-url`.
- Local data moved with `dumpdata` / `loaddata` (212 objects, counts match for every model). Production needs the one-time cutover in [15-deployment.md §7](15-deployment.md#7-one-time-move-production-from-sqlite-to-postgresql).
- Backups and restore now use `pg_dump` / `psql` ([17-operations.md](17-operations.md#4-backups--restore)). Releases use `docker compose up -d --build -V` so new Python packages replace the old `/app/.venv` volume.

### Fixed
- `npm run lint` passes again (65 errors → 0). Fixed: unescaped quotes in JSX text (14), `ClientMap` reading `containerRef` during render (the tooltip now takes the container size from the mouse handler), and a `useMemo` in `ProjectSidebar` that recomputed every second anyway. The 49 remaining `react-hooks/set-state-in-effect` hits are fetch-in-`useEffect` code in the admin and dashboard screens that redesign phases 2–4 replace with TanStack Query; `eslint.config.mjs` lists those 29 files and warns there instead of failing. Remove a file from the list when it's migrated.
- Turning on 2FA would have failed on PostgreSQL: `CustomUser.otp_secret` was 16 characters but pyotp makes 32-character secrets (SQLite never enforced the limit). Widened to 64 (`users.0004_widen_otp_secret`), with a regression test.

### Security
- **R11 fixed:** `docker-compose.yml` publishes Redis, the API and the frontend on `127.0.0.1` only. Before, Redis (no password), uvicorn and Next.js listened on every interface, and Docker's port rules bypass `ufw`, so a new VPS would have exposed them to the internet. Nginx on the host still reaches `127.0.0.1:3000` and `:8000`; local `http://localhost:…` URLs are unchanged.
- `manage.py seed` refuses to run when `DEBUG=False` (it creates `admin` and other accounts with known passwords). Regression test in `apps/cms/tests.py`.
- Docs: keep `SECURE_SSL_REDIRECT=False` in production. Nginx redirects browsers; with it on, Django would redirect the Next.js server's internal `http://drpython-api:8000` calls and the `/admin` guard would lock everyone out.

### Added
- [15-deployment.md §10](15-deployment.md#10-first-time-install-on-a-new-server): first-time install on a new server (firewall, `.env`, build, wait for migrations, `createsuperuser`, Nginx + Certbot, cron, backups, Stripe). Production will be rebuilt this way, so the §7 SQLite cutover isn't needed.

### Security
- The API image no longer bakes in user data: `backend/.dockerignore` now excludes `*.sqlite3`, `data.json`, `media/`, `staticfiles/` and `.env` (before, `COPY . .` put the SQLite database and uploads into the image). Compose mounts `./backend` at `/app`, so the running container is unchanged.
- The `db` container publishes no port; only the API reaches it over the Compose network.
- `backend/apps/users/tests.py` generates its test passwords at runtime instead of writing username/password pairs inline. GitGuardian flagged one (a fake value for the "too similar to the username" test) on PR #7. Example password values in `.env.example` and docs/13 are now empty or placeholders.

### Added
- `.env` needs `POSTGRES_PASSWORD` (without it the `db` container can't initialise). Optional `POSTGRES_USER`, `POSTGRES_DB` (default `drpython`) and `DB_CONN_MAX_AGE`.
- [13-setup.md](13-setup.md#connect-a-database-client-pgadmin-4-psql-dbeaver): how to connect pgAdmin 4, psql or DBeaver to the local database through a git-ignored `docker-compose.override.yml` that publishes the port on `127.0.0.1` only. `.gitignore` now also ignores `docker-compose.override.yml` and `.playwright-mcp/`.
- The SQLite-to-PostgreSQL cutover in [15-deployment.md §7](15-deployment.md#7-one-time-move-production-from-sqlite-to-postgresql) is safer: it saves the row counts before pulling and checks them with `diff` afterwards, waits for the API's startup `migrate` before `loaddata` (before, the two could overlap), and adds `POSTGRES_PASSWORD` to `.env` only when it's missing, on its own line.

### Security
- **R3 fixed:** the `/admin/*` guard in `proxy.js` no longer trusts any `admin_session` cookie. It sends the token to `GET /auth/me/` (`lib/admin-guard.js`) and lets only staff through. Signed-in non-staff go to `/dashboard`; no token, a bad or expired token, or an unreachable API go to `/admin/login?from=…` (fails closed). A forged token claiming `is_staff` is rejected.
- **R10 fixed:** `/auth/register/` and `/auth/change-password/` run `AUTH_PASSWORD_VALIDATORS`, now including `PasswordCompositionValidator` (a capital, a small letter, a number and a symbol, matching the sign-up checklist). Common passwords and passwords like the username or email are rejected too. Errors come back on `password` / `new_password`; a change-password mismatch is now reported on `confirm_password`.
- **R6 fixed:** scoped rate limits on `/auth/token/` and `/auth/google/` (10/min, shared), `/auth/register/` (10/hour), `/auth/check-username/` (60/min), `POST /public/leads/` (10/hour) and comment posts (10/hour). `NUM_PROXIES` (`DRF_NUM_PROXIES`, default 1) makes the limits count the IP nginx saw, so a spoofed `X-Forwarded-For` can't reset them.

### Added
- `API_INTERNAL_URL` (set in `docker-compose.yml` to `http://drpython-api:8000`) plus the `drpython-api` network alias on the API service and in production `ALLOWED_HOSTS` (Django rejects the underscored service name as a host), so the Next.js server can reach the API over the Docker network. `DRF_NUM_PROXIES` env var.
- Tests: `backend/apps/users/tests.py` (15 tests: password rules and rate limits), `frontend/lib/admin-guard.test.js` (6 tests).

- **Chat attachments from the public widget** for signed-in clients: one file per message (images, PDF, TXT, CSV, DOCX, XLSX, ZIP; max 10 MB), picked or pasted, with an optimistic "sending" bubble and Retry on failure. Images preview inline, other files show as a download chip. `/admin/communications` and `/dashboard/comms` now render attachments too (`components/chat/MessageAttachment.jsx`). Guests see a "Sign in to send files" link.
- Chat messages include `attachment_name` and `attachment_size`.
- `api.sendChatMessageWithAttachment(text, file)`; `lib/chat-time.js` and `lib/chat-attachments.js` with tests.

### Changed
- **Chat widget redesigned** on public design system v1 (`components/Chatbot.jsx` + `components/chat/`): paper window with a teal header, shadcn primitives, no glow, pulse ring or emoji. The header shows the visitor's local date and time; messages are grouped under day separators (Today / Yesterday / `Mon 30 Nov 2026`) with the time on each bubble and the full date and time on hover and for screen readers. Multi-line composer (Enter sends, Shift+Enter adds a line), Esc closes and returns focus to the toggle, reduced motion respected. WebSocket behaviour is unchanged.
- `POST /client/communications/send_message/` and `POST /admin/communications/{id}/send_message/` moved into `apps/chat/services.py` and now **broadcast the saved message over the WebSocket**, so files sent over REST appear live.

### Security
- Chat uploads use an allow-list (type checked from the file content, not the browser), 10 MB max (was a 25 MB blocklist), a 5,000-character text cap, and a 30/hour per-user throttle on client sends (`chat_upload`).

- **Every remaining public page is on public design system v1**: `/about`, `/contact`, `/pricing`, `/our-process`, `/tech-stack`, `/start-project`, `/blog`, `/blog/[id]`, `/admin/login` and `/admin/register`. Inner pages share `components/public/PageIntro` and `NextStep`; section numbers (01, 02…) are only used on the home page.
- `/about` shows only verifiable facts (founder and profiles, contact details, live case-study and review counts). The old stats ("150+ projects", "99.9% uptime", "100% satisfaction"), 2019–2026 timeline, "100M+ requests/mo" and skill bars are removed (owner decision).
- `/pricing` content moved verbatim into `lib/pricing.js`; `/our-process` and the home page share `lib/process.js`.
- Forms on `/contact`, `/start-project`, blog comments, sign-in and sign-up use shadcn `Form` + react-hook-form + zod (`lib/schemas/leads.js`, `project.js`, `blog.js`, `auth.js`) with DRF field errors shown on the fields.
- Blog and service detail pages fetch the item once on the server (`generateMetadata` + page via React `cache()`) and hand it to the client as `initialData`, so each visit counts one view. Blog and BlogPosting JSON-LD are now server-rendered.
- Shared `Markdown`: copyable code blocks with a language label, and a leading `# Title` that repeats the page title is dropped.
- Journal cards without a featured image show the grid placeholder used by portfolio cards.
- **`/portfolio` and `/portfolio/[id]` redesigned** on public design system v1 in `components/portfolio/`. Listing: category tabs with counts, featured first project, skeleton/error/empty states, closing paper section. Detail: server page with `generateMetadata` (title, description, canonical, OG image), facts row, "Ask for something similar" prefilling `/start-project?brief=`, sections only when data exists (overview, case study markdown, other projects).
- The home page "Recent projects" cards and `/portfolio` share one `components/portfolio/ProjectCard.jsx`.
- Markdown on public pages renders through one `components/content/Markdown.jsx` (services and portfolio); a leading `# Title` becomes an `h2` so the page keeps one `h1`.
- `/services`: the closing "Need something that isn't listed?" section is on paper instead of teal, so it no longer sits against the teal footer.
- **`/services` and `/services/[id]` redesigned** on public design system v1 (`PublicPage` + `Section`, shadcn, TanStack Query), in the new `components/marketplace/`. Listing: All / Saved tabs, search, sort/category/delivery/price filters (mobile `Sheet`), static-cover cards, skeleton/error/empty states, a closing "custom project" section on paper (the footer below is teal). Detail: gallery carousel without autoplay, sticky package card with tier tabs, only sections that have data (about, process, package comparison from real tiers, reviews, FAQ), mobile order bar, 404 state.
- `/services/[id]` is now a server page with `generateMetadata` (title, description, canonical, OG image); `/services` has static metadata.
- **Order modal → `OrderDialog`** (shadcn `Dialog`, react-hook-form + zod in `lib/schemas/services.js`, Calendar + Popover deadline, `useMutation`). Same endpoints and behaviour (lead, then server-priced checkout, guest tokens, 409 → sign in).
- **`ShareModal`** rebuilt as a shadcn `Dialog` with the same props, so blog and portfolio callers are unchanged.
- The `dark:` Tailwind variant no longer applies inside `.theme-light`. `<html>` always has `.dark`, so shadcn's `dark:bg-input/30` was greying inputs and select triggers on the light public pages (including the home page form).
- `lib/services.js` keeps only server-safe fetchers; saved services moved to `lib/saved-services.js` and sync through `api.*` (no raw `fetch`).

### Removed
- `components/AboutUs.jsx`, `Contact.jsx`, `Pricing.jsx`, `ScrollReveal.jsx` and `app/blog/[id]/BlogPostDetail.jsx`.
- Untrue copy: "scope within 1-2 hours" (contact), "reviewed within 2 hours by a certified engineer" (start-project), "99.9% reliability", "24/7 monitoring", "military-grade encryption" (process and tech stack).
- Invented portfolio content: four placeholder projects shown when the API was empty or failing, the stock Unsplash fallback image, and on the detail page "Confidential Client", a "Jan 2026" date, made-up impact metrics, a generic "solution" paragraph and a placeholder stack.
- `components/Portfolio.jsx`.
- Invented content on the service pages: the "1,240+ projects / 99.8%" stats bar, "Online" badge, fixed tech-comparison matrix, fixed 85/10/5 % rating chart, default features and FAQs, and the 5.0 rating shown for services without reviews.
- `components/ServiceMarketplace/` (`ServiceMarketplace`, `ServiceCard`, `ServiceSidebar`, `OrderModal`) and `components/Expertise.jsx`.

### Fixed
- Refreshing while signed in no longer flashes "Sign in" in the navbar before the avatar appears: a pre-paint hint (`lib/auth-hint.js`) shows an avatar placeholder until the user loads, and falls back to "Sign in" if the stored token turns out to be invalid.
- Sign-up password rules: at least 8 characters, one capital letter, one small letter, one number and one symbol, shown as a checklist that ticks live while typing (`PASSWORD_RULES` in `lib/schemas/auth.js`), plus a Confirm password field. Client-side only; the server has no rule yet (R10).
- `/start-project` collected a timeline and company but never sent them; both are now added to the lead description.
- `/about` and `/pricing` titles: their `metadata` sat in `*View.jsx` files and was ignored.
- "Forgot password?" faked a "reset link sent" screen; it now explains how to get back in (Google, or email us), since there is no reset endpoint yet.
- Sign-up's Google button was a fake that always failed; it is now the real Google Identity Services button shared with sign-in.
- Sign-up checks username availability on blur (`GET /auth/check-username/`), as the docs already claimed.
- Blog JSON-LD logo pointed at a missing `/logo/logo.png`.
- Curated service reviews were shown twice on the detail page (`/public/reviews/?service_id=` already includes them); the two sources are now merged by id.
- Dialogs opened from a plain button now return focus to it on close (`hooks/useReturnFocus.js`).

### Security
- Sign-up country auto-detection works again: ipapi.co now answers browsers with a 403 bot challenge and no CORS header, so detection had silently stopped. `lib/geo.js` asks country.is (GeoJS as fallback, 3 s timeout each) from the visitor's IP and sends it with the sign-up. Country is no longer a visible field, and is sent empty if detection fails. The Google sign-up button now sits below the form, as on sign-in. The Google button text is pinned to English (`locale` + `hl=en`).
- Found, not fixed (backend): `/auth/register/` skips `AUTH_PASSWORD_VALIDATORS` (new risk R10); public leads and comments still have no rate limiting (R6) and comments are auto-approved (R7).
- **R1 fixed:** guest checkout no longer creates accounts with the shared password `clientpass`. New guest accounts get an unusable password and set one from Settings → Security (a "Set a password" notice shows on the dashboard). Migration `users.0003_lock_guest_default_passwords` locks every non-staff account that still had `clientpass` (this includes local accounts made by `manage.py seed`). A guest whose email already has an account now gets 409 and must sign in, instead of orders being attached to that account.
- **R2 fixed:** `POST /payments/create-session/` and `POST /public/services/{id}/order/` take `service` + `tier` and price the order from `Service.tiers` in integer cents. Any `price`, `service_title` or `tier_title` from the client is ignored.
- Stripe error text is no longer returned to the browser from marketplace checkout; it is logged.
- Removed debug `console.log` calls in `SecuritySettings` that printed access/refresh token prefixes.

### Fixed
- Password fields in Settings → Security now have linked labels (`htmlFor`/`id`) and `autocomplete` (`current-password` / `new-password`).
- The failed-refresh redirect in `lib/api.js` pointed at a non-existent `/login`; it now goes to `/admin/login`. The order modal's "Sign in to continue" link goes to `/admin/login?from=/services/<slug>`.
- Expected 409 responses are no longer logged as console errors by `lib/api.js`.

### Added
- shadcn `radio-group`; `hooks/usePublicBlog.js`, `hooks/useCreateLead.js`; `components/auth/GoogleSignInButton.jsx`. Frontend tests now at 60 (contact, start-project, comments, sign-in, sign-up, blog utils).
- `lib/public-fetch.js` (server-side public GET, used by `lib/services.js` and the portfolio `generateMetadata`), `lib/portfolio-utils.js`, `usePublicPortfolioItem` and query key `public.portfolioItem`. Tests: `lib/portfolio-utils.test.js`, `components/content/Markdown.test.jsx` (34 frontend tests in total).
- shadcn primitives `alert`, `calendar`, `dialog`, `input`, `popover`, `select`, `tabs` (dialog z-[200]; select/popover content z-[210]); `date-fns` and `react-day-picker` for the calendar.
- `api.getPublicServices`, `api.getPublicService`, `api.toggleServiceFavorite`, `api.getFavoriteServices`; query keys `public.services` / `public.service`; hooks `usePublicServices`, `usePublicService`, `useSavedServices`, `useSubmitServiceOrder`, `useServiceCheckout`; `usePublicReviews` takes `{ enabled }`.
- **Vitest + React Testing Library installed** (`vitest.config.mjs`, `vitest.setup.js`, `npm run test` via `scripts/vitest.mjs`). 23 tests: service utils, new `api.*` methods, OrderDialog (validation, no price sent, 409 sign-in), ShareModal (copy, links, focus return).
- `apps/billing/services.py` (marketplace checkout logic) and `apps/billing/tests.py` (18 tests).
- `has_usable_password` on `GET /auth/me/`; `POST /auth/change-password/` skips `old_password` for accounts without a password.
- `api.createCheckoutSession` and `api.submitServiceOrder` in `lib/api.js` (OrderModal no longer uses raw `fetch`); `components/dashboard/SetPasswordNotice.jsx`; `/dashboard/settings?view=security` deep link.
- Migration `services.0007_alter_servicereview_rating` (the pending model change).
- **Frontend foundation installed:** shadcn/ui (new-york, `components.json`, brand theme variables in `app/globals.css`, primitives accordion, avatar, badge, button, card, carousel, separator, skeleton), `cn()` in `lib/utils/`, TanStack Query (`app/providers.jsx`, `lib/query-keys.js`, devtools in dev), `.npmrc` with `legacy-peer-deps=true`.
- `hooks/usePublicPortfolio.js`, `hooks/usePublicReviews.js`.
- `typescript@~5.9` devDependency so `eslint-config-next` loads (`npm run lint` previously crashed with "Cannot find module 'typescript'").
- `docs/` documentation set: PRD, TRD, architecture, data model, features, design system, frontend, backend, API, security, payments, chat, setup, configuration, deployment, testing, operations, contributing, user flows, glossary and ADRs.
- shadcn/ui chosen as the UI component standard (ADR-0006). The setup and migration plan are documented, but it isn't installed yet.
- `backend/.dockerignore` and `frontend/.dockerignore`.
- Root `CLAUDE.md` (working rules, Definition of Done, skill map) and 11 project skills in `.claude/skills/`: shadcn-redesign, ui-review, fullstack-feature, data-fetching, forms, write-tests, security-check, db-migrations, deploy-release, git-workflow, docs-sync.
- ADR-0008 TanStack Query, ADR-0009 PostgreSQL, ADR-0010 react-hook-form + zod, ADR-0011 services layer.
- Decided build order: git init → PostgreSQL → frontend foundation → fix R1/R2 → redesign phases.

### Security
- `backend/config/settings.py`: removed the hardcoded `SECRET_KEY` fallback. A missing `DJANGO_SECRET_KEY` now raises `ImproperlyConfigured` unless `DJANGO_DEBUG=True`.
- `.env.example`: replaced real values (Django key, Stripe test secret, Google client ID) with placeholders.
- Monorepo started from a fresh single commit. The old backend history (with secrets, DB snapshots and client files) stays in the private archive repos.

### Changed
- **Public design system v1 locked** ([ADR-0012](adr/0012-public-design-system-v1.md), spec in `docs/06-design.md` "Public design system v1"). It covers the paper, light grey and deep teal surfaces, the teal navbar and footer, teal as the only brand colour, and the grid in the side margins only. The rejected options (navy bands, red text accent) are recorded. Shared blocks moved to `components/site/`: `SectionHeading`, `Reveal` and `Wordmark` (moved), plus new `PublicPage` and `Section tone="paper|muted|teal"`. The home page now uses them. `globals.css` carries a LOCKED banner over the public tokens, and the `shadcn-redesign` skill requires the system for every public page.
- **Two-line wordmark:** new `components/Wordmark.jsx`, used in the navbar and footer. "Dr Python" sits on top, and "SOLUTIONS" is letter-spread underneath to exactly the same width (flex `justify-between` per letter). Screen readers hear "Dr Python Solutions".
- **Teal and light only, no navy:** removed `.theme-ink`. The navbar, mobile menu and footer are deep teal (`.theme-teal`) on every public page. On the home page the Services band and the hero terminal card are teal, and the dashboard section sits on light paper.
- **Home page color bands:** added a `.theme-teal` palette (deep teal `#0E4A44`) in `globals.css`. Services is now a full-width navy band, Process a teal band, the closing CTA card is teal, and the footer is navy on all public pages.
- **Graph-paper grid background** on the home page: new `bg-grid` utility in `globals.css` (32px lines in `--grid-line`, tuned per theme), applied to the page and to every band. Cards stay plain. The grid shows only in the side margins outside the content column. The middle is solid, and the CTA card no longer has it.
- **Home page redesigned** with shadcn in `components/home/` (hero, services, recent projects, process, dashboard showcase, reviews, FAQ, CTA). Editorial layout and plain copy, no glass or glow decoration.
- **Navbar and footer redesigned** (shadcn, light, on all public pages). The navbar keeps every action: links with active state, sign in / start project, the avatar dropdown, and a mobile `Sheet` with account links and sign out. The current user now comes from `useMe` (TanStack Query). The footer dropped the placeholder `#` social links and the `/privacy` and `/terms` links (those pages don't exist).
- **Home additions:** a real rating line under the hero CTAs; a "Who it's for" section; a team block driven by `lib/site-config.js` (hidden until filled in); a one-field CTA form that prefills `/start-project?brief=`; broken project images fall back to a title placeholder; Bricolage Grotesque for large headings.
- Chat bubble is smaller and sits lower on mobile, has `aria-label="Open chat"`, and its hover zoom is reduced.
- Installed `react-hook-form`, `zod`, `@hookform/resolvers` and shadcn `form`, `label`, `sheet`, `textarea`.
- **Home page is now light:** a warm paper background, white cards and deeper teal `#1D6F66` for text and buttons, with dark navy bands for the terminal card, dashboard showcase and closing CTA. New `.theme-light` / `.theme-ink` classes and a `brand-ink` color token are in `globals.css`. Added a "Built with" stack row, review cards with avatars, process step cards, and service rows that link through.
- **Navbar is solid navy in every state.** The legacy `.glass` utility was overriding its background, so it was always translucent. That made it unreadable on the light page and see-through on the dark ones.
- **Fonts:** Inter (UI and headings) and JetBrains Mono (technical labels) replace Space Grotesk and Geist. The smallest text was raised: 9–10px navbar and footer labels are now 12px, and home mono labels are now 14px. Heading line-heights were loosened so descenders don't collide.
- **Mouse effects removed site-wide:** deleted `components/Cursor.jsx` and the hero's mouse-follow glow.
- Home testimonials now come from `GET /public/reviews/`. The invented demo reviews were removed, and the section is hidden when there are no reviews.
- Home FAQ reuses the `faqSchema` JSON-LD questions. The inline contact form moved off the home page (it's still on `/contact`).
- `theme-public` is applied in `LayoutWrapper` and uses navy text on teal primary buttons (AA contrast).
- Removed home-only legacy sections: `Hero`, `ServicesGrid`, `Stats`, `Process`, `Testimonials`, `DashboardShowcase`.

### Changed (repo)
- Backend and frontend combined into one public repo, `samircd4/drpython-solutions`, on branch `master`. A root `.gitignore` excludes `.env`, `CREDENTIALS.md`, `backend/db.sqlite3`, `backend/media/`, `node_modules`, `.venv` and `.next`.

### Fixed
- Docs referred to a non-existent `apiFetch` helper. The real client is the `api` object in `frontend/lib/api.js` (wrapping the internal `request()`).

### Changed
- `backend/Dockerfile`: base image `python:3.12-slim` → `python:3.13-slim`, and `UV_PYTHON_DOWNLOADS=never` + `UV_PYTHON=python3.13`, to match `requires-python >= 3.13`.
- Root `README.md` cut down to an overview and quickstart. The detailed content moved into `docs/`.

### Known issues
- Guest accounts that never set a password can only sign back in with Google until an emailed password-reset flow exists.

## [1.0.0] — platform v1 (baseline)

- Public marketing site, service marketplace, portfolio, blog.
- Client dashboard (projects, billing, communications, vault, settings) and seller dashboard.
- Admin dashboard (projects, services, billing, clients, leads, communications, reviews, CMS).
- JWT auth, TOTP 2FA, Google sign-in, session management.
- Stripe Checkout + webhooks. Real-time chat over Django Channels.
- Docker Compose stack (frontend, API, Redis).
