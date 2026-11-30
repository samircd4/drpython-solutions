# Design System

The visual language for the whole platform. It replaces `frontend/COLOR_GUIDE.md` as the reference. Where the two differ, `frontend/app/globals.css` is correct, and this page matches it.

**Principles**
1. **Dark-first, calm contrast.** Deep navy canvas, off-white text, never pure white text.
2. **Brand teal leads, red warns.** Teal is for primary actions and progress. Red is for danger and critical states only.
3. **Layered depth.** Canvas → surface → elevated surface, separated by subtle borders and glass blur.
4. **Accessible by default.** Interactive parts come from Radix-based shadcn/ui primitives, with visible focus rings and contrast ≥ 4.5:1.
5. **Motion with purpose.** framer-motion for reveals and transitions. Respect `prefers-reduced-motion`.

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
| Sans (UI and headings) | Space Grotesk → Inter → system | `next/font/google`, variable `--font-space-grotesk` |
| Mono (IDs, code) | Geist Mono | `--font-geist-mono` |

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
@custom-variant dark (&:is(.dark *));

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

### 4.2 Component inventory and replacements

Used in every area: Button, Input, Textarea, Label, Select, Checkbox, Switch, Form, Dialog, AlertDialog, DropdownMenu, Tooltip, Sonner, Badge, Card, Avatar, Skeleton. Most-used components by area:

| Area | Most-used components |
|---|---|
| Public site | NavigationMenu + Sheet (navbar), Card (service, portfolio, blog), Tabs (tiers, pricing toggle), Accordion (FAQs), Dialog (`OrderModal`, `ShareModal`), Form (contact, start-project, login, register), Carousel (gallery, testimonials) |
| Admin dashboard | Sidebar, Table, Tabs, Sheet (project drawer), Chart, Command (search), Calendar + Popover |
| Seller dashboard | Sidebar, Table, Sheet (`SellerProjectDrawer`), Form (`ServiceForm`), Card (`SellerEarningsCard`), Tabs |
| Client dashboard | Sidebar, Card, Progress, Badge, Tabs, ScrollArea (chat), Dialog (cancel or complete project, review) |

| shadcn component | Replaces / used for |
|---|---|
| `button` | All buttons. Variants: `default` (teal), `destructive`, `outline`, `secondary`, `ghost`, `link` |
| `input`, `textarea`, `label`, `select`, `checkbox`, `switch`, `radio-group` | All forms (login, register, settings, start-project wizard, service editor, CMS) |
| `form` (react-hook-form + zod) | Validated forms. Can reuse the rules in `lib/schemas.js` |
| `dialog` | `components/AdminModal.jsx`, dashboard `modals/` |
| `alert-dialog` | `components/ConfirmDangerModal.jsx` (delete, cancel project, reject proposal) |
| `sheet` | Admin project drawer, `SellerProjectDrawer.jsx`, mobile navigation |
| `dropdown-menu` | `UserAvatarDropdown.jsx`, `NotificationDropdown.jsx`, row actions |
| `popover` + `calendar` | `components/ui/DatePicker.jsx` |
| `tabs` | Admin billing tabs, CMS tabs, service tiers, pricing toggle |
| `table` | Admin projects (list view), clients, leads, invoices, payments, reviews |
| `card` | Stat cards, project, service and portfolio cards |
| `badge` | Status, stage, priority and tag pills |
| `progress` | Project progress bars |
| `avatar` | User and client avatars |
| `tooltip` | Replaces the `react-tooltip` dependency |
| `sonner` | Toasts ("Message sent", "Invoice paid") |
| `accordion` | Service FAQs, pricing FAQ |
| `scroll-area` | Chat bodies, long lists |
| `skeleton` | `DashboardLoadingState.jsx` and loading states |
| `chart` | Wraps the existing **recharts** admin charts with themed colors (`--chart-*`) |
| `sidebar` | Admin and dashboard sidebars (`components/admin/Sidebar.jsx`, `components/dashboard/Sidebar.jsx`) |
| `command` | Admin global search (optional) |
| `navigation-menu` | Public `Navbar.jsx` (desktop). `sheet` is used for the mobile menu |
| `carousel` | Service gallery, testimonials |

Stays custom, though built on shadcn primitives where possible: `Hero`, `Cursor`, `ScrollReveal`, `ClientMap` (react-simple-maps or leaflet), the animated marketing sections and the chat message bubbles.

### 4.3 Usage rules

- Compose and extend primitives. Don't fork them. Add brand variants with `cva` inside the component (for example a `glass` variant on `Card`, or a `teal-glow` variant on `Button`).
- Use `cn()` to merge classes. Never concatenate class strings by hand.
- Icons are `lucide-react` at `size-4` inside buttons and `size-5` in navigation.
- Every interactive element needs a visible `focus-visible:ring-2 ring-ring` (shadcn's default).

---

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
- Dashboards: a collapsible sidebar on `lg` and up, a `Sheet` drawer below `lg`.
- Tables become stacked cards below `md`.
- Touch targets ≥ 44×44 px. No horizontal page scroll at 360 px width.

## 7. Content and voice

- Tone: confident, technical, plain. Example: "We'll reach out within 24 hours."
- Use sentence case for buttons ("Start a project"), and verb-first labels.
- Error messages say what happened and what to do next.
- Money is shown as `$1,250.00`. It's stored in cents in billing.
- Dates use relative wording for activity ("2 hours ago") and absolute dates for deadlines ("Dec 12, 2026").
