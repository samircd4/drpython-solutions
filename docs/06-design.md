# Design System

The visual language for the whole platform. It replaces `frontend/COLOR_GUIDE.md` as the reference. Where the two differ, `frontend/app/globals.css` is correct, and this page matches it.

**Principles**
1. **Dark-first, calm contrast.** Deep navy canvas, off-white text, never pure white text.
2. **Brand teal leads, red warns.** Teal is for primary actions and progress. Red is for danger and critical states only.
3. **Layered depth.** Canvas → surface → elevated surface, separated by subtle borders and glass blur.
4. **Accessible by default.** Interactive parts come from Radix-based shadcn/ui primitives, with visible focus rings and contrast ≥ 4.5:1.
5. **Motion with purpose.** framer-motion for reveals and transitions. Respect `prefers-reduced-motion`.

---

## Public design system v1 (locked)

**Status: locked on 2026-12-01 ([ADR-0012](adr/0012-public-design-system-v1.md)).** Every public page (home, services, portfolio, blog, about, contact, pricing, start-project, …) uses this system. The home page (`app/HomeView.jsx`, `components/home/`) is the reference implementation. Don't change values, add surfaces or bring back rejected options without the owner's approval and a new ADR. The dashboards (admin, client, seller) are **not** covered; they keep their own area rules.

### Palette
| Role | Hex | Token / class |
|---|---|---|
| Page (paper) | `#FAFAF7` | `.theme-light` `bg-background` |
| Light grey band | `#F2F2EC` | `bg-muted` |
| Card | `#FFFFFF` | `bg-card` |
| Text | `#0B1324` | `text-foreground` |
| Secondary text | `#4A5568` | `text-muted-foreground` |
| Border | `#E2E2DA` | `border-border` |
| Teal (buttons, links, teal text on light) | `#1D6F66` | `bg-primary`, `text-brand-ink` |
| Deep teal band, navbar, footer | `#0E4A44` | `.theme-teal` `bg-background` |
| Card on teal | `#12574F` | `bg-card` inside `.theme-teal` |
| Text on teal | `#F2F8F6` / muted `#BFDDD7` | `text-foreground` / `text-muted-foreground` |
| Teal text on teal | `#9BE6DA` | `text-brand-ink` inside `.theme-teal` |
| Buttons on teal | `#FAFAF7` with `#0B3B36` text | `bg-primary` inside `.theme-teal` |
| Grid lines | `#E9E9E1` (paper) / white 8% (teal) | `bg-grid` via `--grid-line` |
| Errors only | `#D60000` (paper) / `#FFB4A8` (teal) | `text-destructive` |

### Building blocks (`frontend/components/site/`)
| Component | Use |
|---|---|
| `PublicPage` | The page root. Applies `.theme-light`, the paper background and the side-margin grid. Every redesigned public page view starts with it. |
| `Section tone="paper" \| "muted" \| "teal"` | Every full-width section. It gives the `max-w-7xl` container and `py-20 md:py-28` spacing. These are the only three surfaces. |
| `SectionHeading index label title` | Section heading: teal label and a `font-display` title, left-aligned. The mono `index` (01, 02…) is for the home page narrative only; inner pages leave it out. |
| `Reveal` | Scroll reveal (fade + 16px). It's instant under reduced motion. |
| `Wordmark` | Two-line "Dr Python / SOLUTIONS" brand name (used by the navbar and footer). |

The navbar and footer (`components/Navbar.jsx`, `components/Footer.jsx`) are `.theme-teal` on every public route.

Inner pages also use `components/public/`: `PageIntro` (paper intro: label, h1, lede) and `NextStep` (closing call to action on paper or muted, never teal, because the teal footer follows). Sign-in and sign-up use `components/auth/AuthShell.jsx` (paper with a teal brand panel on large screens).

### Rules
- **Rhythm:** don't put two bands of the same tone next to each other. Use teal for 2–3 bands per page at most, plus the closing CTA card.
- **Grid:** `bg-grid` only shows in the side margins outside the 80rem content column (none on screens under 1280px). Never put it on cards or content boxes.
- **Colour roles:** teal is the only brand colour. It's used for buttons, links, labels, underlines and highlights.
- **Type:** headings `font-display` (Bricolage Grotesque), body Inter, technical details JetBrains Mono. Nothing smaller than 12px.
- **Surfaces:** solid `bg-card` with a 1px `border-border`. No glass, blur, glow blobs or gradient text.
- **Motion:** scroll reveals only, and no mouse effects. Details are in `.claude/skills/shadcn-redesign/area-rules.md`.
- **Contrast:** every text pair is at least 4.5:1. Check new pairs in the browser.

### Rejected (do not reintroduce)
- **Navy `.theme-ink` bands and a navy footer.** Tried and removed on 2026-12-01: "keep only the teal and white gray".
- **Logo red as a text accent** (`brand-red-ink`, red headline words and labels). Tried and reverted on 2026-12-01: "previous color was good". Red stays for errors only.
- **A grid behind the content column.** It's limited to the side margins.
- **Custom cursor and pointer-tracking effects.**

### Moving a legacy public page onto the system
1. Wrap the page view in `<PublicPage>`.
2. Rebuild each block as a `<Section tone>` with `SectionHeading`.
3. Replace hard-coded `text-white`, `bg-slate-*`, `.glass` and hex values with tokens.
4. Follow the `shadcn-redesign` skill, then `ui-review`.

---

## 1. Color tokens

Defined in `app/globals.css` inside `@theme`, so each becomes a Tailwind utility (`bg-surface-900`, `text-text-secondary`, …).

### Canvas and surfaces
| Token | Utility | Value | Use |
|---|---|---|---|
| `--color-background` / `--color-bg-app` | `bg-background` | `#020617` | Page canvas |
| `--color-surface-900` | `bg-surface-900` | `#0f172a` | Drawers, panels, sticky headers |
| `--color-surface-800` | `bg-surface-800` | `#1e293b` | Secondary blocks, tooltips, hovers |
| `--color-surface-700` | `bg-surface-700` | `#334155` | Inputs, focused borders, menu items |

### Text
| Token | Value | Use |
|---|---|---|
| `--color-foreground` / `--color-text-primary` | `#e2e8f0` | Headings, key values, button labels |
| `--color-text-secondary` | `#9BB8D6` | Paragraphs, metadata |
| `--color-text-muted` | `#B8C7D9` | Table headers, tag text, labels |
| `--color-text-dim` | `#5A7494` | IDs (`PRJ-001`), placeholders, inactive hints |

### Brand and status
| Token | Value | Use |
|---|---|---|
| `--color-brand-teal` | `#2A9D8F` | Primary buttons, links, progress, active states |
| `--color-brand-red` | `#D60000` | Errors, destructive actions, critical priority |
| `--color-brand-blue` | `#3b82f6` | Info pills, milestones |
| `--color-brand-indigo` | `#6366f1` | Metrics. Also the client-area accent |
| `--color-admin-warning` | `#eab308` | Warnings, "Sent / awaiting" |
| `--color-admin-success` | `#10b981` | Paid, completed, online |

### Area accents
| Area | Accent | Hover | Glow |
|---|---|---|---|
| Landing | `--color-landing-accent` `#2A9D8F` | `#228074` | — |
| Admin | `--color-admin-accent` `#2A9D8F` | `#228074` | `rgba(42,157,143,.15)` |
| Client | `--color-client-accent` `#6366f1` | `#4f46e5` | `rgba(99,102,241,.15)` |

### Borders
| Token | Value |
|---|---|
| `--color-border-subtle` | `rgba(255,255,255,0.05)` (default dividers) |
| `--color-border-light` | `rgba(255,255,255,0.1)` (active containers, header borders) |

### Status mapping (use these consistently)
| State | Text | Background |
|---|---|---|
| Live, success, paid | `text-emerald-400` | `bg-emerald-500/10` |
| Draft, inactive | `text-text-muted` | `bg-white/5` |
| Sent, pending | `text-yellow-400` | `bg-yellow-500/10` |
| Danger, void, critical | `text-brand-red` | `bg-brand-red/10` |

---

## 2. Typography

| Role | Font | Loaded via |
|---|---|---|
| Sans (UI and headings) | Inter → system (features `cv05`, `cv08` for a clear l / I) | `next/font/google`, variable `--font-inter` |
| Mono (IDs, code, technical labels) | JetBrains Mono | `--font-jetbrains-mono` |
| Display (large h1/h2 only, ≥ 30px) | Bricolage Grotesque, used via `font-display` | `--font-bricolage` |

Legibility rules: no text smaller than 12px (`text-xs`) anywhere, and use `text-sm` for mono labels on the public site. Large headings need a line-height of at least 1.08 (Inter's descenders collide below that). Space Grotesk and Geist were replaced in 2026-11 because they were hard to read at small sizes.

Scale (Tailwind): hero `text-5xl md:text-7xl font-bold`, page title `text-3xl md:text-4xl`, section `text-2xl`, card title `text-lg font-semibold`, body `text-base`, meta `text-sm`, labels and badges `text-xs uppercase tracking-wider`. Long-form content (blog, case studies) uses `@tailwindcss/typography` (`prose prose-invert`).

## 3. Elevation, radius and effects

| Token | Value |
|---|---|
| `--shadow-premium` | `0 20px 50px rgba(0,0,0,.3)` |
| `--shadow-glow-teal` | `0 0 30px rgba(42,157,143,.2)` |
| `--shadow-glow-red` | `0 0 30px rgba(214,0,0,.2)` |
| Radius (`--radius`, shadcn) | `0.75rem` base, so `rounded-lg` = radius, `rounded-md` = radius − 2px, `rounded-xl` = radius + 4px |
| Glass | `bg-surface-900/60 backdrop-blur-xl border border-border-subtle` |

---

## 4. Component library: shadcn/ui

**Decision:** shadcn/ui is the UI component standard ([ADR-0006](adr/0006-adopt-shadcn-ui.md)). The components are copied into `frontend/components/ui/` as editable `.jsx` source files and built on Radix UI and Tailwind v4.

**Status:** not yet installed. Follow the setup in [13-setup.md §5](13-setup.md#5-shadcnui-setup) and the migration phases in [PRD §8](01-prd.md#8-gaps--roadmap).

### 4.1 Brand tokens → shadcn variables

shadcn components read semantic CSS variables. We set them to the brand palette so that `<Button>` comes out teal, `<Card>` uses our surfaces, and so on. Because the app is dark-only, the same values go on `:root` and `.dark`.

| shadcn variable | Brand value | Existing token |
|---|---|---|
| `--background` | `#020617` | `--color-background` |
| `--foreground` | `#e2e8f0` | `--color-text-primary` |
| `--card` / `--popover` | `#0f172a` | `--color-surface-900` |
| `--card-foreground` / `--popover-foreground` | `#e2e8f0` | |
| `--primary` | `#2A9D8F` | `--color-brand-teal` |
| `--primary-foreground` | `#e2e8f0` | |
| `--secondary` | `#1e293b` | `--color-surface-800` |
| `--secondary-foreground` | `#e2e8f0` | |
| `--muted` | `#1e293b` | `--color-surface-800` |
| `--muted-foreground` | `#9BB8D6` | `--color-text-secondary` |
| `--accent` | `#334155` | `--color-surface-700` |
| `--accent-foreground` | `#e2e8f0` | |
| `--destructive` | `#D60000` | `--color-brand-red` |
| `--border` | `rgba(255,255,255,0.1)` | `--color-border-light` |
| `--input` | `rgba(255,255,255,0.1)` | |
| `--ring` | `#2A9D8F` | brand teal |
| `--chart-1…5` | teal `#2A9D8F`, indigo `#6366f1`, blue `#3b82f6`, amber `#eab308`, emerald `#10b981` | |
| `--sidebar*` | `#0f172a` surface, primary teal | |
| `--radius` | `0.75rem` | |

**Area themes.** shadcn/ui is used in all four areas: the public site, the admin dashboard, the seller dashboard and the client dashboard. They all use the same components. Each area's root layout adds a theme class that sets only the accent variables:

```css
.theme-public, .theme-admin { --primary: #2A9D8F; --ring: #2A9D8F; --sidebar-primary: #2A9D8F; }   /* teal */
.theme-client               { --primary: #6366f1; --ring: #6366f1; --sidebar-primary: #6366f1; }   /* indigo */
.theme-seller               { --primary: #6366f1; --ring: #6366f1; --sidebar-primary: #6366f1; }   /* indigo for now; give sellers their own accent here later */
```

| Area | Applied on | Class |
|---|---|---|
| Public site | Marketing layout wrapper (`components/LayoutWrapper.jsx` for non-dashboard routes) | `theme-public` |
| Admin dashboard | `app/admin/layout` wrapper (not on `/admin/login` or `/admin/register`, which are public) | `theme-admin` |
| Client dashboard | `/dashboard` shell when `active_role = buyer` | `theme-client` |
| Seller dashboard | `/dashboard` shell when `active_role = seller` | `theme-seller` |

The client and seller dashboards share one shell (`components/dashboard/`), so the class switches with the active role and doesn't need a separate layout.

Reference `globals.css` shape (Tailwind v4):

```css
@import "tailwindcss";
@import "tw-animate-css";
@custom-variant dark (&:is(.dark *):not(:is(.theme-light, .theme-light *)));  /* <html> is always .dark; light public pages opt out */

:root, .dark {
  --radius: 0.75rem;
  --background: #020617;  --foreground: #e2e8f0;
  --card: #0f172a;        --card-foreground: #e2e8f0;
  --popover: #0f172a;     --popover-foreground: #e2e8f0;
  --primary: #2A9D8F;     --primary-foreground: #e2e8f0;
  --secondary: #1e293b;   --secondary-foreground: #e2e8f0;
  --muted: #1e293b;       --muted-foreground: #9BB8D6;
  --accent: #334155;      --accent-foreground: #e2e8f0;
  --destructive: #D60000;
  --border: rgba(255,255,255,.1); --input: rgba(255,255,255,.1); --ring: #2A9D8F;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  /* …the rest of shadcn's generated mappings… */
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
}

@theme {
  /* existing brand tokens stay: brand-*, surface-*, text-*, admin-*, client-*, shadows, fonts.
     REMOVE the old hard-coded --color-background / --color-foreground lines here.
     They now come from @theme inline above, so bg-background keeps working. */
}
```

**As implemented (differences from the reference above):**
- `@layer base { * { @apply border-border outline-ring/50; } }` is required. Without it, a bare `border` (used by `Card`, outline `Button`, …) falls back to Tailwind v4's `currentColor` and renders as a bright white line.
- `.theme-public` also sets `--primary-foreground: #020617`. Light text on teal (`#e2e8f0` on `#2A9D8F`) is only about 2.7:1 and fails AA, while navy on teal is about 6.5:1.
- **`.theme-light`** (home page, set on `app/HomeView.jsx`) is a light "paper" palette: background `#FAFAF7`, cards `#FFFFFF`, text `#0B1324`, muted text `#4A5568`, borders `#E2E2DA`, primary `#1D6F66`. Brand teal `#2A9D8F` is only about 3.3:1 on white, so text and buttons use the deeper `#1D6F66` (about 6:1 with white text).
- **`.theme-teal`** is a deep teal band: background `#0E4A44`, cards `#12574F`, muted text `#BFDDD7` (about 7:1), borders white at 16%. Buttons flip to paper (`--primary: #FAFAF7`) with dark teal text, and form errors use `#FFB4A8` (`#D60000` is unreadable on teal). It is the only dark surface on redesigned public pages; the navy `.theme-ink` band was removed. It is used for the navbar and its mobile menu, the footer, the hero terminal card, the Services and Process bands and the closing CTA card. Home rhythm: teal navbar → paper → paper → teal (Services) → muted (Work) → teal (Process) → paper (Dashboard) → muted (Reviews) → paper → teal CTA card → teal footer. Don't put two bands of the same color next to each other.
- **`bg-grid`** (a Tailwind `@utility` in `globals.css`) draws a 32px graph-paper grid in the **side margins only**. A solid strip the width of the content column (`max-w-7xl`, 80rem; override with `--grid-column`) covers the middle in `--grid-fill`, which defaults to the surface `--background`. On `bg-muted` sections add `[--grid-fill:var(--muted)]`. Below 80rem wide the strip covers everything, so phones show no grid. Lines use `--grid-line`: `#E9E9E1` on paper and white at 8% on teal (falls back to `--border`). Don't put it on cards or other content boxes.
- **`brand-ink`** (`text-brand-ink`, `decoration-brand-ink`, …) is the teal that is safe for *text* on the current surface: `#2A9D8F` by default, `#1D6F66` under `.theme-light`, `#9BE6DA` under `.theme-teal`. Use it instead of `text-brand-teal` in themed sections.
- The other public pages are still dark (their legacy components hard-code white text). Move them to `.theme-light` as they are redesigned.
- The site header (`components/Navbar.jsx`), its mobile `Sheet` and the footer use `.theme-teal` on every public page, including the still-dark legacy ones. The header is solid (no translucency).
- `theme-public` is applied by `components/LayoutWrapper.jsx` on every non-dashboard, non-admin route.
- The legacy `.text-primary` / `.text-secondary` / `.text-muted` utilities stay unlayered so older pages don't change. See [07-frontend §6](07-frontend.md#6-shadcnui-conventions).

### 4.2 Component inventory and replacements

Used in every area: Button, Input, Textarea, Label, Select, Checkbox, Switch, Form, Dialog, AlertDialog, DropdownMenu, Tooltip, Sonner, Badge, Card, Avatar, Skeleton. Most-used components by area:

| Area | Most-used components |
|---|---|
| Public site | NavigationMenu + Sheet (navbar, mobile service filters), Card (service, portfolio, blog), Tabs (tiers, All/Saved, pricing toggle), Select (service and seller filters), ToggleGroup (seller skill chips, `spacing={2}`), Accordion (FAQs), Dialog (`marketplace/OrderDialog`, `ShareModal`, `sellers/SellerContactDialog`), Form (order brief, contact, seller contact, start-project, login, register), Carousel (gallery, testimonials) |
| Admin dashboard | Sidebar, Table, Tabs, Sheet (project drawer), Chart, Command (search), Calendar + Popover |
| Seller dashboard | Sidebar, Table, Form (`ServiceEditor`), Card (`SellerEarningsCard`), Tabs; the project page is shared with clients (`/dashboard/projects/[id]`) |
| Client dashboard | Sidebar, Card, Progress, Badge, Tabs (billing), Table (vault, billing), ScrollArea (chat), Dialog (invoice, proposal, cancel or complete project, review), AlertDialog (decline proposal) |

| shadcn component | Replaces / used for |
|---|---|
| `button` | All buttons. Variants: `default` (teal), `destructive`, `outline`, `secondary`, `ghost`, `link` |
| `input`, `textarea`, `label`, `select`, `checkbox`, `switch`, `radio-group` | All forms (login, register, settings, start-project wizard, service editor, CMS) |
| `form` (react-hook-form + zod) | Validated forms. Can reuse the rules in `lib/schemas.js` |
| `dialog` | Dashboard `modals/` (`AdminModal` is gone, 6e); client/seller billing `dashboard/billing/InvoiceDialog.jsx` and `ProposalDialog.jsx` (`dashboard/Modals.jsx` is gone, 3d) |
| `alert-dialog` | `components/admin/ConfirmDialog.jsx` for delete, cancel project, reject proposal (`ConfirmDangerModal` is gone, 6e); the client's decline-proposal confirm in `ProposalDialog` (3d) |
| `sheet` | Admin project drawer, mobile navigation (the unused `SellerProjectDrawer.jsx` is gone, 3f) |
| `dropdown-menu` | `UserAvatarDropdown.jsx` (public navbar + client/seller top bar, 3c), `dashboard/NotificationsMenu.jsx`, row actions |
| `alert` | Form errors (`destructive`). Project variants `success` (emerald) and `warning` (amber) for status notices: `dashboard/BillingNotice.jsx`, `dashboard/SetPasswordNotice.jsx` (3c) |
| `popover` + `calendar` | `components/admin/DateField.jsx` (the old `components/ui/DatePicker.jsx` is gone, 3a) |
| `toggle-group`, `toggle` | Seller directory skill chips (`components/sellers/SellerDirectory.jsx`). Pass `spacing` for separate chips; the default `0` renders a joined segmented bar |
| `tabs` | Admin billing tabs, CMS tabs, client/seller billing (invoices, proposals), service tiers, pricing toggle |
| `table` | Admin projects (list view), clients, leads, invoices, payments, reviews; client vault and billing from `md` up (card lists on phones), invoice line items |
| `card` | Stat cards, project, service and portfolio cards |
| `badge` | Status, stage, priority and tag pills |
| `progress` | Project progress bars |
| `avatar` | User and client avatars |
| `tooltip` | Icon-button hints (`react-tooltip` is uninstalled, 3a) |
| `sonner` | Toasts ("Message sent", "Invoice paid") |
| `accordion` | Service FAQs, pricing FAQ |
| `scroll-area` | Chat bodies, long lists |
| `skeleton` | `DashboardLoadingState.jsx` and loading states |
| `chart` | Wraps the existing **recharts** admin charts with themed colors (`--chart-*`) |
| `sidebar` | Admin sidebar (`components/admin/AppSidebar.jsx`) and the seller/client sidebar (`components/dashboard/Sidebar.jsx`), both inside `components/shell/AppShell.jsx`. Collapses to an icon rail on desktop and becomes a `Sheet` below `lg`, under the site header |
| `command` | Top bar page search in all dashboards (`components/shell/SearchCommand.jsx`, Ctrl/⌘ K) |
| `navigation-menu` | Public `Navbar.jsx` (desktop). `sheet` is used for the mobile menu |
| `carousel` | Service gallery, testimonials |

Stays custom, though built on shadcn primitives where possible: `Hero`, `Cursor`, `ScrollReveal`, `ClientMap` (react-simple-maps or leaflet), the animated marketing sections and the chat message bubbles. Bubbles are neutral, not brand-filled: your own on `bg-accent`, the other side on `bg-muted`, both with a border, and an `Avatar` (size-8) beside every row in the inbox and dashboard chat; replies quote the original with a `border-brand-ink` left rule.

### 4.3 Usage rules

- Compose and extend primitives. Don't fork them. Add brand variants with `cva` inside the component (for example a `glass` variant on `Card`, or a `teal-glow` variant on `Button`).
- Use `cn()` to merge classes. Never concatenate class strings by hand.
- Icons are `lucide-react` at `size-4` inside buttons and `size-5` in navigation.
- Every interactive element needs a visible `focus-visible:ring-2 ring-ring` (shadcn's default).

---

### Interaction rules (all four areas)

- **Pointer cursor on everything clickable**: links, buttons, tabs, switches, checkboxes, radios, dropdown triggers and options, menu items, command/search rows, collapsible triggers, labels that toggle a control, and draggable cards. Disabled controls show `not-allowed`.
  - A global rule in `app/globals.css` (`@layer base`) handles native elements and ARIA roles (`[role="option"]`, `[role="menuitem"]`, `[cmdk-item]` …), so shadcn parts get it for free.
  - Tailwind utilities beat that base rule. Don't put `cursor-default` on anything clickable; the shadcn `select`, `dropdown-menu` and `command` items use `cursor-pointer`. If you add a shadcn component with `cursor-default` on its items, change it.
  - If a plain `div`/`tr`/`li` really has to take an `onClick`, give it `cursor-pointer` plus a keyboard path. Better: make it a `<button>` or `<Link>`. Modal backdrops (click outside to close) are the exception and keep the default cursor.
- **Large click targets**: a collapsible section toggles from anywhere on its header row, not only the chevron (`components/admin/projects/CollapsibleCard`). Rows that open something (an invoice, a proposal) are full-width `<button>`s.

## 5. Motion

**Expressive public site, calm dashboards.** Full per-area rules are in `.claude/skills/shadcn-redesign/area-rules.md`.

| | Public site | Admin, seller and client dashboards |
|---|---|---|
| Reveals | framer-motion fade + translate, stagger | None |
| Transitions | 0.4–0.6 s | ≤ 150 ms |
| Glass and glow | Yes (cards, CTAs) | Not on data views. Allowed on empty states and hero cards only |
| Density | Generous (`py-20+`) | Compact (`p-4 md:p-6`, `text-sm` tables, `h-9` controls) |

- Library: framer-motion 12. Shadcn overlays animate with `tw-animate-css` (`data-[state=open]:animate-in`, …).
- Page and section reveals: fade plus 16–24px translate, 0.4–0.6 s, `easeOut`. Lists stagger at 0.05 s.
- Hover: scale ≤ 1.02, shadow glow. No layout-shifting hovers.
- Respect reduced motion: `useReducedMotion()` from framer-motion. Turn off parallax, particles and the custom cursor when it's on.

## 6. Layout and responsiveness

- Breakpoints: Tailwind defaults (`sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536).
- Container: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`.
- Dashboards: a full-width sticky header (`--header-height`, 3.5rem, set on `:root`) with the logo and sidebar toggle on the left; the sidebar sits below it. A collapsible icon rail on `lg` and up, a `Sheet` drawer below `lg` that starts under the header. Full-height panels size themselves with `calc(100dvh - var(--header-height) - …)` (`dvh` follows the mobile browser toolbars and keyboard). `/dashboard/comms` makes the whole page that height, notices included, so the page never scrolls and the chat header and composer stay on screen. Text inputs in chat use 16px on phones (`text-base md:text-sm`) so iOS doesn't zoom in on focus, and the root `viewport` sets `interactiveWidget: 'resizes-content'`.
- Tables become stacked cards below `md`.
- Touch targets ≥ 44×44 px. No horizontal page scroll at 360 px width.

## 7. Content and voice

- Tone: confident, technical, plain. Example: "We'll reach out within 24 hours."
- Use sentence case for buttons ("Start a project"), and verb-first labels.
- Error messages say what happened and what to do next.
- Money is shown as `$1,250.00`. It's stored in cents in billing.
- Dates use relative wording for activity ("2 hours ago") and absolute dates for deadlines ("Dec 12, 2026").
