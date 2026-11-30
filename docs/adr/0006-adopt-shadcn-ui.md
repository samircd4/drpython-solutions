# ADR-0006: Adopt shadcn/ui as the UI component standard

- **Status:** Accepted. Implementation pending (migration phases 1–5)
- **Date:** 2026-11-30

## Context
The UI was hand-built with Tailwind utilities. The result:
- Several custom versions of the same primitives: `AdminModal`, `ConfirmDangerModal`, dashboard `modals/`, `UserAvatarDropdown`, `NotificationDropdown`, `components/ui/DatePicker.jsx`, plus `react-tooltip`.
- Inconsistent keyboard, focus and ARIA behavior across those components (NFR-9 accessibility).
- New screens are slow to build because each one recreates its dialogs, menus and form controls.

We need accessible, consistent primitives that still fit the custom dark, glassmorphism brand and Tailwind v4.

## Decision
Adopt **shadcn/ui** as the source of UI primitives:
- Components are generated into `frontend/components/ui/` as `.jsx` (`components.json`: `tsx: false`, `rsc: true`, `cssVariables: true`, `iconLibrary: lucide`).
- **Scope: every UI surface.** The public marketing site, the admin dashboard, the seller dashboard and the client dashboard all use the same `components/ui/` primitives.
- Theme through shadcn CSS variables mapped to the brand palette in `app/globals.css` ([06-design.md §4.1](../06-design.md#41-brand-tokens--shadcn-variables)). The app is dark-first. Each area sets its accent with a wrapper class: `theme-public` and `theme-admin` are teal, `theme-client` and `theme-seller` are indigo.
- Class merging through `cn()` in `lib/utils/`.
- Keep framer-motion for page and section motion. shadcn overlays use `tw-animate-css`.
- Roll out in phases: foundation → admin dashboard → client dashboard → seller dashboard → public site ([PRD §8](../01-prd.md#8-gaps--roadmap)).

## Consequences
- ✅ Radix gives accessible behavior (focus traps, ARIA, keyboard) by default.
- ✅ We own the code. There's no runtime library lock-in, and the components can be restyled freely to match the brand.
- ✅ Works with Tailwind v4 and React 19. Fits the existing `lucide-react` and `recharts` (through shadcn `chart`).
- ⚠️ Adds dependencies: `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css` and Radix packages.
- ⚠️ Upstream fixes aren't automatic. Updating a component means re-running `add --overwrite` and checking the diff.
- ⚠️ The CLI's npm install needs `legacy-peer-deps=true` (`.npmrc`) in this repo.
- ⚠️ During migration there are two styles of components. New work must use shadcn, and old components are replaced phase by phase.

## Alternatives considered
| Option | Why not |
|---|---|
| **MUI** | Heavy runtime and its own styling engine that fights Tailwind. Hard to make look like the brand |
| **Chakra UI / Mantine** | Runtime theming systems that duplicate Tailwind tokens |
| **Headless UI / Radix only** | Unstyled. We'd still have to build and maintain every styled component ourselves |
| **Keep custom components** | That's the inconsistency and accessibility debt we're trying to remove |
