# Area rules

All areas share `components/ui/` and the dark navy brand (`--background #020617`, surfaces `#0f172a` / `#1e293b` / `#334155`, text `#e2e8f0`). They differ in accent, density and motion.

## Public site — `theme-public` (expressive)
- **Accent:** teal `#2A9D8F`.
- **Layout:** `max-w-7xl` container, generous section spacing (`py-20 md:py-28`), large type (hero `text-5xl md:text-7xl`).
- **Surfaces:** glass cards (`bg-card/60 backdrop-blur-xl border-border`), `shadow-glow-teal` on hover for CTAs and feature cards.
- **Motion:** framer-motion reveals (fade + 16–24 px, 0.4–0.6 s, stagger 0.05 s), hover scale ≤ 1.02. The hero may use particles and gradients. Everything turns off with `useReducedMotion()`.
- **Components:** NavigationMenu + Sheet (navbar), Card, Tabs (tiers, pricing toggle), Accordion (FAQs), Carousel (gallery, testimonials), Dialog (`OrderModal`, `ShareModal`), Form (contact, start-project wizard, login, register), Badge, Avatar.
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
- **Patterns:** `Table` for services, portfolio, blog and projects. `SellerProjectDrawer` → `Sheet` with `Tabs` (milestones, files, proposals, invoices). `ServiceForm` → multi-section `Form` with dynamic field arrays (features, roadmap, FAQs, tiers). The earnings `Card` has a small chart.
- **Motion:** ≤ 150 ms.

## Shared requirements
- Visible `focus-visible` rings, keyboard-reachable everything, touch targets ≥ 44 px.
- Contrast ≥ 4.5:1 for text.
- Status colors per 06-design §1 (emerald = paid or success, yellow = sent or pending, brand-red = danger, muted = draft).
