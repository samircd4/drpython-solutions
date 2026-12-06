# Area rules

All areas share `components/ui/`. The dashboards use the dark navy brand (`--background #020617`, surfaces `#0f172a` / `#1e293b` / `#334155`, text `#e2e8f0`). Public pages use the locked paper + teal system (below). They differ in accent, density and motion.

## Public site — `theme-public` (expressive)
- **LOCKED: public design system v1** (docs/06-design.md "Public design system v1", ADR-0012). Every public page uses it, with no new colours or surfaces and no navy or red accents. Build pages from `components/site/`: `<PublicPage>` root, then `<Section tone="paper|muted|teal">` blocks with `SectionHeading` and `Reveal`. If a request conflicts with the lock, ask the owner before deviating.
- **Accent:** teal `#2A9D8F`.
- **Layout:** `max-w-7xl` container, generous section spacing (`py-20 md:py-28`), large type (hero `text-5xl md:text-7xl`).
- **Palette:** redesigned public pages use the light `.theme-light` palette with `.theme-teal` bands for rhythm, and no navy (see 06-design §4.1). Use `text-brand-ink` for teal text, never `text-brand-teal` on light. Alternate section backgrounds: `bg-background` (paper), `bg-muted` (light grey), `.theme-teal` (deep teal). The navbar and footer are `.theme-teal`. Never put two bands of the same color next to each other.
- **Type:** `font-display` (Bricolage Grotesque) for large h1/h2 only. Body and UI text is Inter, technical labels JetBrains Mono. Nothing smaller than 12px.
- **Surfaces:** solid `bg-card` with a 1px `border-border`; no backdrop-blur. `shadow-glow-teal` only on the primary CTA hover. (Set by the 2026-11 home redesign; it replaces the older glass-card guidance.)
- **Look:** must not read as a generic AI template. Avoid gradient text, glowing blobs or orbs, `Sparkles` icons, emoji, identical icon-card grids, a pill badge above every heading, centering everything, and vague copy ("unlock", "seamless", "cutting-edge"). Prefer editorial left-aligned asymmetric layouts, mono type for technical details, real artefacts (screenshots, job output, real portfolio items and reviews), and specific copy. Never invent testimonials or stats. Reference: `components/home/` (built on `components/site/`).
- **Motion:** scroll-triggered framer-motion reveals only (fade + 16 px, 0.5 s, stagger 0.05 s), via `components/site/Reveal.jsx`. **No mouse effects**: no custom cursor, spotlight, tilt, magnetic buttons or pointer parallax. Hover = color, border or shadow change, scale ≤ 1.02. Under reduced motion, reveals are instant. Always render the same element on server and client (swapping elements breaks hydration and leaves content at `opacity: 0`).
- **Components:** NavigationMenu + Sheet (navbar), Card, Tabs (tiers, pricing toggle), Accordion (FAQs), Carousel (gallery, testimonials), Dialog (`marketplace/OrderDialog`, `ShareModal`), Form (contact, start-project wizard, login, register), Badge, Avatar.
- **SEO:** keep pages server-rendered where they are now. Mark only interactive parts `"use client"`. Keep `JsonLd`.

## Admin dashboard — `theme-admin` (calm, dense)
- **Accent:** teal.
- **Layout:** shadcn `Sidebar` (collapsible) + top bar (search, notifications, avatar menu). Content `p-4 md:p-6`, `gap-4`.
- **Data:** `Table` with sorting, filtering and pagination. Row actions in a `DropdownMenu`. Detail and edit in a `Sheet` (right side), destructive actions in an `AlertDialog`.
- **Charts:** shadcn `chart` around recharts, colors `--chart-1..5`.
- **Motion:** ≤ 150 ms transitions only. No reveal animations, no glow on data.
- **Density:** `text-sm` tables, `h-9` controls, badges for status, stage and priority (see the status mapping in 06-design §1).

## Client dashboard — `theme-client` (calm, friendly)
- **Accent:** indigo `#6366f1`.
- **Layout:** the same shell as seller (`components/dashboard/`). Sidebar tabs: Projects, Billing, Comms, Vault, Settings.
- **Patterns:** project `Card`s with `Progress`, stage pipeline (custom, built from primitives), invoice list with a "Pay now" primary button, chat in a `ScrollArea`, settings in `Tabs` + `Form`.
- **Motion:** ≤ 150 ms. A subtle skeleton → content fade is fine.
- **Tone:** plain language. Every empty state has a next step ("Start a project").

## Seller dashboard — `theme-seller` (calm, dense)
- **Accent:** indigo, the same as client for now. Change it only in the `.theme-seller` CSS rule.
- **Shell:** same as client. The class switches with `active_role`.
- **Patterns:** `Table` for services, portfolio, blog and projects. `SellerProjectDrawer` → `Sheet` with `Tabs` (milestones, files, proposals, invoices). `ServiceEditor` (shared with admin) is a multi-section `Form`: package `Tabs`, `useFieldArray` for FAQs and roadmap, `StringListField` for highlights and package features. The earnings `Card` has a small chart.
- **Motion:** ≤ 150 ms.

## Shared requirements
- Visible `focus-visible` rings, keyboard-reachable everything, touch targets ≥ 44 px.
- Contrast ≥ 4.5:1 for text.
- Status colors per 06-design §1 (emerald = paid or success, yellow = sent or pending, brand-red = danger, muted = draft).
