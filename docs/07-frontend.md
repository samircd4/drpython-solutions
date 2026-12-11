# Frontend

Next.js **16.2.4** App Router, React 19, Tailwind CSS v4, JavaScript (`.jsx`). The code is in `frontend/`.

> ⚠️ Next.js 16 differs from older versions. Before using any Next API, read the matching guide in `frontend/node_modules/next/dist/docs/` (see `frontend/AGENTS.md`). For example, request middleware now lives in **`proxy.js`** (exporting `proxy`), not in `middleware.js`.

## 1. Directory layout

```
frontend/
├── app/                    # App Router: one folder per route
│   ├── layout.jsx          # fonts (Inter, JetBrains Mono), global providers
│   ├── globals.css         # Tailwind v4 @theme tokens (see 06-design.md)
│   ├── page.jsx            # /
│   ├── services/ portfolio/ blog/ pricing/ about/ contact/
│   ├── start-project/ our-process/ tech-stack/
│   ├── dashboard/          # client + seller dashboard
│   │   ├── page.jsx  [tab]/page.jsx
│   │   ├── projects/[id]/  services/new/  services/[id]/edit/
│   └── admin/              # staff dashboard + login/register
├── components/
│   ├── ui/                 # shadcn/ui primitives ONLY
│   ├── public/             # PageIntro (intro block) and NextStep (closing CTA) for inner public pages
│   ├── blog/               # /blog and /blog/[id]: BlogCatalog, PostCard, BlogPostView, CommentThread, CommentForm
│   ├── auth/               # /login, /admin/login and /admin/register: AuthShell, LoginForm, RegisterForm, GoogleSignInButton, DemoLogin
│   ├── about/ contact/ start-project/  # TrackRecord, ContactForm, StartProjectForm
│   ├── portfolio/          # /portfolio and /portfolio/[id]: ProjectCard (also on home), PortfolioCatalog, ProjectDetailView
│   ├── content/            # Markdown (+ CodeBlock with copy) for admin-authored markdown on public pages
│   ├── sellers/            # /sellers and /sellers/[slug]: SellerDirectory, SellerCard, SellerProfileView, SellerContactDialog, SellerReviews, SellerByline, SellerAvatar
│   ├── marketplace/        # /services and /services/[id]: catalogue, card, filters, detail view, gallery, pricing card, compare, reviews, OrderDialog
│   ├── admin/              # admin feature components (chat, charts, map, sidebar)
│   ├── dashboard/          # client/seller feature components
│   ├── shell/              # dashboard frame shared by admin, seller and client: AppShell, SiteHeader, SearchCommand
│   ├── services/           # ServiceEditor (5-step wizard) + ServiceEditorPage, ServiceFields, TierFields, ItemListFields, StringListField, ServiceReviewBar (admin approve / request changes, seller notice); shared by admin and seller
│   ├── media/              # ImageUrlField, GalleryField (CMS and service editors; the upload hook is a prop)
│   ├── site/               # LOCKED public design system blocks: PublicPage, Section, SectionHeading, Reveal, Wordmark
│   ├── home/               # home page sections (reference implementation of the public system)
│   ├── chat/               # chat parts shared by the widget, the admin inbox and /dashboard/comms: ChatMessageList (avatars, replies), ChatComposer (reply bar), ChatInfoPanel (info card + ChatInfoSlot column/sheet), ChatPaneParts, MessageAttachment, UserSocketProvider (the shared ws/me/ socket), MessageSellerButton, the widget's ChatWidgetFrame, ChatWidgetWindow, ChatToggle and MemberChatWidget, and messages/ (MessagesTab, ConversationList, ConversationPane)
│   └── *.jsx               # shared shell pieces (Navbar, Footer, Chatbot, ShareModal, JsonLd, …)
├── hooks/                  # data and navigation hooks
├── lib/
│   ├── api.js              # API client, auth helpers, media URLs, WebSocket URL
│   ├── schemas.js          # form validation schemas
│   ├── public-fetch.js     # server-safe GET for public endpoints (generateMetadata, server pages, sitemap)
│   ├── services.js         # server-safe service fetchers (generateMetadata)
│   ├── site.js             # SITE_URL (NEXT_PUBLIC_SITE_URL or the production origin) and IS_PRODUCTION_SITE
│   ├── sitemap-data.js     # STATIC_ROUTES + getSitemapContent(): shared by /sitemap.xml and /sitemap
│   ├── portfolio-utils.js  # pure portfolio helpers: category labels, tags, cover, dates, links
│   ├── blog-utils.js       # pure journal helpers: excerpt, tags, dates, filters, comment counts
│   ├── pricing.js          # pricing page content (owner's plans, FAQ, inclusions)
│   ├── process.js          # the four project steps (home + /our-process)
│   ├── site-config.js      # owner-supplied content: team (empty = hidden), contact details
│   ├── saved-services.js   # saved services: localStorage + account sync (client)
│   ├── service-utils.js    # pure marketplace helpers: prices, tiers, deposit, reviews, filters
│   └── utils/              # billing-utils, formatters, project-utils (+ cn() once shadcn is added)
├── proxy.js                # /admin/* route guard
├── next.config.mjs         # standalone output, images, env
└── public/
```

Path alias: `@/*` → `./*` (`jsconfig.json`).

## 2. Routes

| Area | Routes |
|---|---|
| Public | `/`, `/services`, `/services/[id]`, `/portfolio`, `/portfolio/[id]`, `/pricing`, `/blog`, `/blog/[id]`, `/sellers`, `/sellers/[slug]`, `/about`, `/contact`, `/start-project`, `/our-process`, `/tech-stack`, `/sitemap` (HTML sitemap) |
| Metadata files | `/sitemap.xml` (`app/sitemap.js`), `/robots.txt` (`app/robots.js`): see [SEO files](#seo-files) |
| Auth | `/login` (public sign-in, no site navbar), `/admin/login` (same page), `/admin/register`. `DemoLogin` shows the 1-click demo card when `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true` |
| Client / seller | `/dashboard`, `/dashboard/[tab]` (`projects`, `billing`, `comms`, `vault`, `settings`; seller mode adds `services`, `portfolio`, `blog`, `profile`, and `projects` shows the seller's orders), `/dashboard/projects/[id]`, `/dashboard/services/new`, `/dashboard/services/[id]/edit`, `/dashboard/portfolio/new`, `/dashboard/portfolio/[id]/edit`, `/dashboard/blog/new`, `/dashboard/blog/[id]/edit` |
| Admin | `/admin`, `/admin/projects`, `/admin/projects/[id]`, `/admin/services`, `/admin/services/new`, `/admin/services/[id]/edit`, `/admin/billing`, `/admin/clients`, `/admin/sellers`, `/admin/leads`, `/admin/communications`, `/admin/reviews`, `/admin/cms`, `/admin/cms/[kind]/new`, `/admin/cms/[kind]/[id]/edit` (`kind` = `portfolio` or `blog`), `/admin/settings` |

What each route does: [05-features.md](05-features.md).

`app/admin/layout.jsx` and `app/dashboard/layout.jsx` are small server components that export `robots: noindex, nofollow` and render the client shells (`components/admin/AdminLayoutClient.jsx`, `components/dashboard/DashboardLayoutClient.jsx`). A `'use client'` layout can't export metadata.

### SEO files
- **Site URL.** Every absolute URL (`metadataBase`, canonicals, JSON-LD, sitemap, robots) comes from `SITE_URL` in `lib/site.js`. Never hard-code the domain.
- **`/sitemap.xml`** (`app/sitemap.js`): the static routes in `STATIC_ROUTES` plus every live service, published portfolio item and published post, from the public **list** endpoints (detail GETs count views). URLs use `slug`, else the custom id, matching the canonicals. `lastmod` is the item's `updated_at` (then `published_at`, `created_at`); a list page takes its newest item's date; other static pages send none. Cover images go in `<image:image>` when the API returns an absolute URL (the `/images/service-code.png` placeholder is left out). No `priority` or `changefreq`: Google ignores them.
- **Caching:** both `/sitemap.xml` and `/sitemap` revalidate hourly. If a section fails to load, the page still renders the rest, logs `[sitemap] could not load …`, and the route revalidates after 60 s instead.
- **`/robots.txt`** (`app/robots.js`): on production, every listed agent (`*`, OAI-SearchBot, GPTBot, Googlebot, Bingbot) may crawl everything except `/admin` and `/dashboard`, and the file points at the sitemap. On any other `SITE_URL` (staging, local) it is `Disallow: /`.
- **Adding a public page:** add it to `STATIC_ROUTES` in `lib/sitemap-data.js` (title + group), give it `alternates.canonical`, and it shows up in both sitemaps.

## 3. Talking to the API — `lib/api.js`

| Export | Purpose |
|---|---|
| `API_BASE_URL` | From `NEXT_PUBLIC_API_BASE_URL` (trailing slash removed) |
| `api` | Object with ~150 named methods (`api.getMe()`, `api.getClientProjects()`, `api.markAdminInvoicePaid()`, …), one per endpoint. **This is how components call the backend** |
| `request(url, options)` (internal, not exported) | What every `api.*` method calls. Prefixes relative URLs with `API_BASE_URL`, adds `Authorization: Bearer` (unless `skipAuth`), sets JSON headers (not for `FormData`), parses JSON, returns `null` for 204. **On an expired-token 401 it refreshes once and retries**, and concurrent refreshes share one promise. On error it throws an `Error` with `.status` and `.data` (the DRF error body) |
| `getAuthHeaders()` | Reads `localStorage.access_token`, falling back to the `admin_session` cookie |
| `isAuthenticated()`, logout helper | Clears `access_token`, `refresh_token`, `chat_thread_id` and the cookie |
| `getFullMediaUrl()`, `getFullAvatarUrl()` | Turn `/media/...` paths into absolute API URLs |
| `getWebSocketUrl(threadId)` | `http(s)` → `ws(s)` on the API host, giving `/ws/chat/{id}/` |

To call a new endpoint, **add a named method to the `api` object** that calls `request()`, then use it from a hook. Don't call `fetch` from components. Backend paths have **no `/api/` prefix**: `request("/client/projects/")`, not `/api/client/projects/`.

## 4. Auth on the client

- Login stores `access_token` and `refresh_token` in `localStorage` and writes the access token into the `admin_session` cookie (`SameSite=Lax; Secure`).
- `proxy.js` checks every `/admin/*` request (except `/admin/login` and `/admin/register`) with `checkAdminSession` from `lib/admin-guard.js`: it sends the `admin_session` token to `GET /auth/me/` at `API_INTERNAL_URL` (falls back to `NEXT_PUBLIC_API_BASE_URL`, then `http://localhost:8000`), with a 3 s timeout. Staff → the page. Signed-in non-staff → `/dashboard`. No token, a bad or expired token, or the API not answering → `/admin/login?from=<path+query>`. An expired access token lands on sign-in, which refreshes the session and offers "Open the admin".
- Files the API makes (invoice PDFs) are fetched with the Bearer header as a Blob (`request(url, { responseType: 'blob' })`) and shown from an object URL. Never put a token in a URL.

## 5. State and data hooks

| Hook | Responsibility |
|---|---|
| `useAuthAndUser` | Current user, role, redirects. `activeRole` is the user's `active_role`, or until `/auth/me` answers the last stored role from `lib/active-role.js` (`useStoredActiveRole`, a `useSyncExternalStore` over `localStorage.active_role`: `buyer` on the server and first paint, so seller mode no longer causes a hydration mismatch). Write the role only with `setStoredActiveRole` |
| `useDashboard` | Context for `/dashboard/**`: the auth fields from `useAuthAndUser` plus `hasUnreadComms` / `unreadComms` (support + conversations in the active mode, from `useChatUnread`). `useDashboardData()` adds projects (with `projectsLoading`, `projectsError`, `refetchProjects`), invoices, proposals and the sidebar's pending counts for the active role. The projects, vault and billing tabs call it directly instead of taking props |
| `useDashboardProjects` | Projects for the active role with each project's detail (`queryKeys.client.projects` / `queryKeys.seller.projects`); `vaultFilesOf`, `projectStats` derive the vault list and header numbers |
| `useDashboardBilling` | Buyer invoices and proposals across projects (`queryKeys.client.billing(ids)`; sellers read them from the embedded project detail), `useRespondToProposal`, `usePayInvoice` (Stripe Checkout), `useCheckoutReturn` (the banner and payment sync after Stripe) |
| `useInvoicePdf(scope, id, enabled)` | An invoice PDF as a Blob plus an object URL (`hooks/useInvoicePdf.js`, `queryKeys.invoicePdf(scope, id)`, `gcTime: 0`; the URL is revoked on close). `scope` is `client` or `admin`. Used by `components/billing/InvoicePdfDialog.jsx` (preview, **Download**, **Print**) in client Billing, admin Billing and the admin project's billing panel |
| `useProjectDetail` | `/dashboard/projects/[id]`: `useProjectDetail(id, role)` (`queryKeys.client.project(id)` for buyers and staff, `queryKeys.seller.project(id)` for sellers, falling back to the buyer view on a 403/404), `viewerOf`, seller milestone, file and portfolio-image mutations (`sellerMilestoneHooks` / `sellerFileHooks`, the shapes `MilestonesPanel` and `FilesPanel` take), `useCancelProject` / `useCompleteProject` per role, `useClientProjectReview` / `useSubmitClientReview`. Staff edits reuse the admin hooks, which also refresh `queryKeys.client.project(id)` |
| `useSellerProjectBilling` | Seller billing mutations: `useSendSellerProposal(projectId)` / `useSendSellerInvoice(projectId)` (new documents from the project page; they refresh `queryKeys.seller.project(id)`) and, for the dashboard billing dialogs, `useUpdateSellerProposal`, `useSendDraftSellerProposal`, `useSendDraftSellerInvoice`, `useAddSellerInvoiceItem`, which refresh `queryKeys.seller.projects` |
| `useNotifications` | Bell menu for the client/seller header: `useUnreadNotifications(role)` (polls every 60 s; a rise refetches the list and that role's projects and billing), `useNotificationList(role, { enabled })`, `useMarkNotificationRead` (optimistic), `useMarkAllNotificationsRead`. Keys `client.notifications*` / `seller.notifications*` |
| `useSettings` | Which Settings view the client/seller dashboard shows (`personal` / `security`) |
| `useAdminSession` | Admin shell: signed-in staff user (`queryKeys.me`), redirects to `/admin/login` when the session is gone or not staff, `logout()` clears the query cache |
| `useAdminUnread` | Admin unread counts (new leads, new reviews, unread messages) for the sidebar badges and notifications menu. On `/admin/communications` it stops refetching the message lists, because the inbox keeps them live |
| `useDirectConversations`, `useDirectMessages(threadId)`, `useDirectSupportActions(threadId)` | The inbox's **Direct** tab (`components/admin/inbox/DirectConversations.jsx`): `queryKeys.admin.chat.direct` and `.directThread(id)`. While a support request is open the watch socket brings `direct_message` / `direct_support` live; otherwise they refresh on window focus. `useDirectSupportActions` returns the `join`, `resolve` and `send` mutations. `useAdminUnread` counts pending requests (`countSupportPending`) |
| `useInboxLists`, `useThreadMessages(threadId)`, `useGuestSession(id)`, `useSendThreadMessage(row)`, `useSendGuestReply(id)`, `useDeleteConversation`, `useInboxWatchSocket`, `useThreadSocket(threadId)` | Admin inbox (`hooks/useAdminInbox.js`). Lists share `queryKeys.admin.clients` / `.sellers` / `.guestSessions` with `useAdminUnread`; histories use `queryKeys.admin.chat.thread(id)` / `.guest(id)`. Socket frames are applied to the cache by the pure reducers in `lib/admin-inbox.js` |
| `usePeerStats(lookup)` | Admin info card numbers (`hooks/useAdminInbox.js`, `queryKeys.admin.chat.peerStats(lookup)`); `lookup` is the row's `CLT-`/`SLR-` id |
| `useChatSupport(mode)`, `useChatThreads(mode)`, `useChatUnread(mode)`, `useThreadMessages(mode, id)`, `useChatSeller(ref)`, `useSendChat(mode)`, `useMarkChatRead`, `useTypingHeartbeat(threadId)`, `useTeamStats`, `useChatPeer(mode, threadId)` | Client and seller conversations (`hooks/useMemberChat.js`, keys `queryKeys.member.chat.*`; a thread's messages are keyed by id only, lists by mode). Sends go over REST (text, files, `reply_to`) to a thread, the team or a seller. `useMarkChatRead` marks the open conversation read over the socket (REST when it's down) when it opens and when a message arrives while the tab is visible. `useTypingHeartbeat` repeats "typing" every 3 s while keys keep coming. `useRequestChatSupport(mode)` / `useCancelChatSupport(mode)` ask Dr Python Support to join a client↔seller conversation or withdraw the request (`components/chat/messages/SupportRequestNotice.jsx`, schema `lib/schemas/chat.js`) |
| `useUserSocket()` | The shared `ws/me/` socket (`components/chat/UserSocketProvider.jsx`, mounted in `app/providers.jsx` for signed-in non-staff users): `status`, `send`, `subscribe`, `staffOnline`, `onlineIds`, `typing` (per thread, dropped after `expires_in`). It writes messages and read receipts into the query cache and refetches the conversation lists, once for the whole page |
| `useReconnectingSocket({ connectionKey, enabled, getUrl, onOpen, onMessage, onReconnect })` | The one WebSocket loop behind `useThreadSocket`, `useInboxWatchSocket` and `useClientThreadSocket` (`hooks/useReconnectingSocket.js`). `getUrl` is awaited before every attempt (use `getFreshAccessToken()`); backoff 2 s → 30 s with no limit, immediate retry on `online` / tab visible, `4003`/`4004` final. Returns `{ status, send }`; status is `idle`, `connecting`, `open`, `reconnecting` or `closed`, and the socket hooks pass it on so panes can render `ConnectionNotice` |
| `useTypingSignal`, `usePendingSends`, `useStickToBottom`, `useInfoPanel` | Shared by every open conversation (`hooks/useChatPane.js`): typing on/off, optimistic bubbles with Retry, staying pinned to the newest message (also while images load), and the info card's open state (column from `xl`, remembered; sheet below) |
| `useNow` | The current time, refreshed each minute, for chat day labels and clocks |
| `useAccount` | Account settings for every role (`components/settings/`): debounced username check, `PATCH /auth/me/`, password change, 2FA on/off, active sessions (`queryKeys.account.*`). Saves write the user to `queryKeys.me` and call `onUserChange(user)` for screens that keep their own copy |
| `useAdminStats`, `useAdminActivity` | Admin dashboard data (`/admin/stats/`, `/admin/activity/`) |
| `useAdminLeads`, `useUpdateLeadStatus`, `useConvertLead` | Admin leads list and actions |
| `useAdminClients`, `useAdminClientProjects` | Admin clients, and one client's projects (`/admin/projects/?client=`) |
| `useAdminReviews`, `useDeleteReview` | Admin reviews |
| `useAdminServices`, `useToggleServicePublished` (optimistic), `useDeleteService`, `useReviewService` (approve / request changes) | Admin services |
| `useEditableService(scope, id)`, `useSaveService(scope)`, `useServiceCategories`, `useUploadAdminServiceImage`, `useUploadSellerServiceImage` (`hooks/useServiceEditor.js`; `scope` is `admin` or `seller`) | Service editor, both areas. Approval labels live in `lib/service-approval.js` |
| `useAdminCmsList(kind)`, `useAdminCmsEntry(kind, id)`, `useAdminTags`, `useSaveCmsEntry(kind)` (creates missing tags first), `useToggleCmsPublished(kind)` (optimistic), `useDeleteCmsEntry(kind)`, `useUploadCmsImage` — `kind` is `portfolio` or `blog` | Admin CMS (`hooks/useAdminCms.js`) |
| `useBillingStats`, `useAdminInvoices`, `useAdminProposals`, `useAdminPayments`, `useInvoiceAction` (send, mark paid or unpaid), `useCreateInvoice`, `useAddInvoiceItem`, `useDeleteInvoiceItem`, `useDeleteInvoice`, `useSendProposal` | Admin billing (`/admin/invoices/…`, `/admin/proposals/…`, `/admin/payments/`, `/admin/billing/stats/`). Changes refetch every `['admin', 'billing']` query and the dashboard stats |
| `useMe` | Current user via TanStack Query (`queryKeys.me`). Only fetches when an access token is stored. Used by the navbar |
| `usePublicPortfolio`, `usePublicPortfolioItem`, `usePublicReviews` | TanStack Query hooks for the public pages (`GET /public/portfolio/`, `GET /public/portfolio/{id-or-slug}/`, `GET /public/reviews/`) |
| `usePublicBlogPosts`, `usePublicBlogPost`, `useBlogComments`, `useCreateBlogComment`, `usePostReactions` | Journal list, post (accepts server `initialData`), comments and likes/bookmarks |
| `useCreateLead` | `POST /public/leads/` for the contact form and start-project wizard |
| `usePublicSellers(filters)`, `usePublicSellerFacets`, `usePublicSeller(slug, initialData)`, `usePublicSellerReviews(slug, page)`, `useContactSeller(slug)` (`hooks/usePublicSellers.js`) | Seller directory, profile (server `initialData`), paginated reviews and the contact dialog. `usePublicServices`, `usePublicPortfolio` and `usePublicBlogPosts` take `{ seller: slug }` for the profile sections |

There's no global store. State lives in hooks and component state. Prefer server components for public pages that only read data, and client components (`"use client"`) for dashboards.

**Target (decided):**
- **TanStack Query** for all client-side server state ([ADR-0008](adr/0008-tanstack-query.md)). **Installed**; the home page is the first user. The provider is in `app/providers.jsx` (devtools in development only), keys come from `lib/query-keys.js`, and the hooks above are migrated one at a time, keeping their return shapes. Conventions: `.claude/skills/data-fetching/SKILL.md`.
- **Forms**: shadcn `Form` + react-hook-form + zod, with schemas in `lib/schemas/<domain>.js` ([ADR-0010](adr/0010-react-hook-form-zod.md), `.claude/skills/forms/SKILL.md`).
- **Tests**: Vitest + React Testing Library, `npm run test` (`.claude/skills/write-tests/SKILL.md`). **Installed.** `npm run test` goes through `scripts/vitest.mjs`, which fixes a Windows lower-case drive letter (`f:\`) that otherwise makes every suite fail with "failed to find the current suite".

## 6. shadcn/ui conventions

shadcn/ui is the standard for UI primitives in **all four areas**: the public site (`app/` marketing routes), the admin dashboard (`app/admin/**`), the seller dashboard and the client dashboard (`app/dashboard/**`) ([ADR-0006](adr/0006-adopt-shadcn-ui.md)). The areas share `components/ui/` and differ only by their theme wrapper class (`theme-public`, `theme-admin`, `theme-seller`, `theme-client`). Setup steps: [13-setup.md §5](13-setup.md#5-shadcnui-setup). Theme mapping: [06-design.md §4](06-design.md#4-component-library-shadcnui).

**Folders**
- `components/ui/` holds **only** shadcn-generated primitives (`button.jsx`, `dialog.jsx`, …), in lowercase kebab-case as the CLI writes them.
- Feature components (`components/admin`, `components/dashboard`, …) **compose** primitives and never re-implement them.
- Installed primitives: `accordion`, `alert`, `alert-dialog`, `avatar`, `badge`, `button`, `calendar`, `card`, `carousel`, `chart`, `checkbox`, `command`, `dialog`, `dropdown-menu`, `form`, `input`, `label`, `popover`, `radio-group`, `scroll-area`, `select`, `separator`, `sheet`, `sidebar`, `skeleton`, `sonner`, `switch`, `table`, `tabs`, `textarea`, `tooltip`. Local edits: `carousel` (lint suppression), `sheet`, `dialog` and `alert-dialog` (z-[200] so they sit above the fixed header, 44px close button on sheet and dialog), `select`, `popover`, `dropdown-menu` and `tooltip` content (z-[210] so they open inside a dialog or sheet), `sidebar` + `hooks/use-mobile.js` (desktop layout from `lg`, not `md`; `useSyncExternalStore`; no `Math.random()` in the menu skeleton; the desktop rail and mobile drawer start at `--header-height`, below the site header; menu-button tooltips mount only when the desktop rail is collapsed, because a hidden open tooltip swallowed the drawer's first Escape), `sheet` (`overlayClassName` prop), `sonner` (always `theme="dark"`, no `next-themes`), `form` and `alert` (error text uses `dark:text-red-400` on the dark dashboards: `#D60000` on navy is about 3.4:1; the `dark:` variant skips `.theme-light`, so public forms are unchanged).
- **Admin building blocks** (`components/admin/`): `DataTable` (shadcn `Table` + `@tanstack/react-table` **v8**: search over `searchKeys`, faceted `filters` (a `Select`, the searchable `ComboboxFilter` with `searchable: true`, or your own control via `render({ value, onChange })`; `filter` still takes one), `rowHref(row)` to open a page from anywhere on the row (clicks on controls inside the row and from its menus are ignored; Ctrl/⌘-click opens a new tab; keep a real link in the row for keyboard users), sortable `SortHeader`, client-side pages; give each filtered column `filterFn: 'equalsString'`. `components/admin/filters/`: `ComboboxFilter` (shadcn `Popover` + `Command`, "All …", a clear button) and `SellerFilter` / `ClientFilter` (load the admin lists; `valueKey` picks `user_id`, `id` or `username`), used wherever a table filters by seller or client. React Compiler skips it because `useReactTable()` can't be memoized, so the `react-hooks/incompatible-library` warning is suppressed on that line), `StatusBadge` (status, stage and priority → 06-design §1 tones), `RowActions` (row `DropdownMenu`), `ConfirmDialog` (`AlertDialog` for destructive actions; stays open while the mutation runs), and `PageHeader` / `ErrorState` / `EmptyState`. Detail views are a right-side `Sheet`. Page tests render through `test/admin-utils.jsx` (`renderAdmin`).
- **Dates in admin forms:** `components/admin/DateField.jsx` (Popover + Calendar, value `YYYY-MM-DD` or `""`). **Money:** `lib/schemas/billing.js` (`toCents`, `formatCents`, invoice and line-item schemas); forms take dollars and send integer cents.
- **`@tanstack/react-table` is pinned to v8.** v9 has a different API (`useTable`, `tableFeatures`) that shadcn's data-table pattern doesn't use yet.
- **Adding primitives:** `components.json` points `utils` at `@/lib/utils`, which is a folder. The shadcn CLI has resolved that to an npm package called `cn` (and installed it); check new files import `cn` from `@/lib/utils`, and answer **no** when it asks to overwrite existing primitives (they carry the local edits above).
- **Portaled content on public pages:** dialogs, sheets, select and popover content render under `<body>`, outside `<PublicPage>`, so give the content `className="theme-light"`. `<html>` always has `.dark`; the `dark:` variant skips `.theme-light` subtrees (see `app/globals.css`).
- **Controlled dialogs** (opened from a plain button, not `DialogTrigger`) don't return focus on close. Spread `useReturnFocus()` (`hooks/useReturnFocus.js`) on `DialogContent`.
- **Detail endpoints that count views** (`/public/services/{id}/`, `/public/blog/{id}/`): fetch once in the server page with React `cache()` (shared by `generateMetadata` and the page) and pass it to the client hook as `initialData`, so a visit counts once.
- **Signed-in hint (no "Sign in" flash on refresh):** tokens live in `localStorage`, so the server can't know who is signed in. An inline `<head>` script (`AUTH_HINT_SCRIPT` in `lib/auth-hint.js`, rendered in `app/layout.jsx`) sets `<html data-auth="in">` before first paint when a token is stored; the navbar uses the `signed-in:` Tailwind variant (`app/globals.css`) to show an avatar placeholder instead of the sign-in buttons until `useMe` loads. Token writes in `lib/api.js` (login, Google, register) and `clearTokens` keep it in sync; a failed `/auth/me` clears it.
- **`variant="link"` buttons on public pages** need `text-brand-ink`: the legacy unlayered `.text-primary` utility (off-white) beats shadcn's.
- Forms: `react-hook-form`, `zod` and `@hookform/resolvers` are installed. Schemas live in `lib/schemas/<domain>.js` (first one: `lib/schemas/project.js`). `lib/schemas.js` is the unrelated JSON-LD file.
- Business content that must not be invented in code (team members, …) lives in `lib/site-config.js`. Sections that read it stay hidden while it's empty.
- `/start-project` accepts `?brief=` to prefill the description (read with `useSearchParams`; the page wraps the view in `Suspense`).
- **Name clash:** the legacy utilities `.text-primary`, `.text-secondary`, `.text-muted` (off-white/slate text, used across older pages) are kept *unlayered* in `globals.css` so they still win. In new code don't use them; use `text-foreground`, `text-muted-foreground`, `text-brand-teal`.
- The CLI may rewrite `cn` imports to `from "cn"` and install an unrelated `cn` npm package. After `shadcn add`, check that imports say `@/lib/utils` and that `cn` is not in `package.json`.
- `cn()` lives in `lib/utils/cn.js` and is re-exported from `lib/utils/index.js`. `lib/utils/` is already a folder, so the `@/lib/utils` alias resolves to that index file.

**Adding a component**
```bash
cd frontend
npx shadcn@latest add button dialog dropdown-menu
# if the CLI's npm install hits peer conflicts, install deps with:
npm install --legacy-peer-deps
```

**Customizing**
- Edit generated files directly. They're our code now. Keep the changes small and add a comment saying what changed.
- Add variants through the component's `cva` config, not with one-off class overrides scattered around the codebase.
- When you pull in upstream updates (`npx shadcn@latest add <name> --overwrite`), check the diff so local changes aren't lost.

**Example**
```jsx
"use client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function SendInvoiceDialog({ invoice, onSend }) {
  return (
    <Dialog>
      <DialogTrigger asChild><Button>Send invoice</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Send {invoice.number}?</DialogTitle></DialogHeader>
        <Button onClick={onSend}>Confirm</Button>
      </DialogContent>
    </Dialog>
  );
}
```

## 7. Configuration — `next.config.mjs`

- `output: 'standalone'`, which the Docker runner stage needs.
- `env.NEXT_PUBLIC_API_BASE_URL` falls back to `https://api.drpythonsolutions.com` if it isn't set at build time. **A local build without the variable points at production.**
- `images.remotePatterns`: Unsplash, `localhost:8000`, `api.drpythonsolutions.com`. Optimization is turned off in development.
- `experimental.serverActions.allowedOrigins`: the production domains.
- `rewrites()` for `/api/:path*` and `/docs`. The `/api` rewrite points at a prefix the backend doesn't have (known gap).

## 8. Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with HMR on :3000 |
| `npm run build` | Production build (standalone) |
| `npm run start` | Serve the build |
| `npm run lint` | ESLint (`eslint-config-next`) |
