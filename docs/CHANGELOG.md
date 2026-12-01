# Changelog

All notable changes to this project are recorded here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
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
- Guest checkout creates users with a hardcoded password (see `docs/10-auth-security.md`, R1).
- The `services` app has model changes without a migration.

## [1.0.0] — platform v1 (baseline)

- Public marketing site, service marketplace, portfolio, blog.
- Client dashboard (projects, billing, communications, vault, settings) and seller dashboard.
- Admin dashboard (projects, services, billing, clients, leads, communications, reviews, CMS).
- JWT auth, TOTP 2FA, Google sign-in, session management.
- Stripe Checkout + webhooks. Real-time chat over Django Channels.
- Docker Compose stack (frontend, API, Redis).
