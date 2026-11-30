# ADR-0003: Next.js App Router frontend

- **Status:** Accepted (as-built)
- **Date:** 2026-11-30

## Context
The public site needs strong SEO and fast first paint. The dashboards need rich interactivity. One frontend should serve the marketing pages and three dashboards (client, seller, admin).

## Decision
Use Next.js (now 16.2) App Router with React 19, JavaScript (not TypeScript), Tailwind CSS v4 and `output: 'standalone'` for small Docker images. The API is called directly from the browser through `lib/api.js`. `proxy.js` (the Next 16 replacement for middleware) guards `/admin/*`.

## Consequences
- ✅ Server rendering for SEO. One codebase for every audience.
- ✅ Standalone output runs as a single `node server.js`.
- ⚠️ `NEXT_PUBLIC_*` values are fixed at build time, so each environment needs its own build.
- ⚠️ Next 16 breaks older conventions. Contributors must check the bundled docs (`node_modules/next/dist/docs/`).
- ⚠️ No TypeScript means fewer compile-time guarantees. Consider adopting it gradually.

## Alternatives considered
- **Vite SPA**: simpler, but weak SEO for the marketing site.
- **Django templates**: one stack, but a weaker interactive dashboard experience.
