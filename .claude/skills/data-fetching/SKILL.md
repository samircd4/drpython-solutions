---
name: data-fetching
description: Fetch or mutate backend data in the Next.js frontend of this project with TanStack Query over the lib/api.js `api` object — query keys, hooks, invalidation, optimistic updates, migrating the old custom hooks (useProjectsData, useBillingData, useDashboard, useAdminDashboard...). Use whenever frontend code reads or writes API data.
---

# Data fetching (TanStack Query)

## Rules
1. **All server state** goes through TanStack Query. Don't `useEffect(fetch)` and don't keep server data in `useState`.
2. **Transport is the `api` object** in `frontend/lib/api.js` (`api.getClientProjects()`, `api.markAdminInvoicePaid(id)`, …). Every method calls the internal `request()`, which adds the auth header, prefixes `API_BASE_URL`, refreshes the token on an expired-token 401, and throws `Error` with `.status` and `.data`. Never call `fetch` directly for API calls.
3. **New endpoint → new named method** on `api`, using the existing naming pattern (`get<Audience><Thing>`, `create…`, `update…`, `delete…`). Check first that one doesn't already exist (there are ~150). Paths have **no `/api/` prefix**:
   ```js
   async getClientThings(projectId) {
       return request(`/client/projects/${projectId}/things/`);
   },
   async createAdminThing(projectId, body) {
       return request(`/admin/projects/${projectId}/things/`, { method: "POST", body: JSON.stringify(body) });
   },
   ```
   For uploads, pass a `FormData` body. `request()` then leaves out the JSON content type.
4. **Query keys** come only from the factory in `frontend/lib/query-keys.js`, and the audience is the first segment:
   ```js
   export const queryKeys = {
     me: ["me"],
     public: { services: (f) => ["public", "services", f], service: (id) => ["public", "service", id] },
     client: { projects: ["client", "projects"], project: (id) => ["client", "projects", id],
               invoices: (pid) => ["client", "projects", pid, "invoices"] },
     seller: { stats: ["seller", "stats"], projects: ["seller", "projects"] },
     admin:  { stats: ["admin", "stats"], projects: (f) => ["admin", "projects", f], leads: (f) => ["admin", "leads", f] },
   };
   ```
   Never mix audiences in one key. On logout, call `queryClient.clear()`.
5. **Hooks** live in `frontend/hooks/use<Thing>.js` and wrap `useQuery`/`useMutation`. Components don't call `useQuery` with inline keys.
6. **Mutations** invalidate the narrowest keys they affect. Use optimistic updates only for toggles (favorites, milestone done, likes), and roll back on error.
7. **Real-time** (chat): WebSocket events update the cache with `queryClient.setQueryData` instead of refetching.

## Setup (one time, part of foundation)
```bash
cd frontend && npm install @tanstack/react-query @tanstack/react-query-devtools --legacy-peer-deps
```
`frontend/app/providers.jsx` (`"use client"`) creates `new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } })` and wraps the children. Devtools are dev-only. Wrap `children` in `app/layout.jsx` with `<Providers>`.

## Migrating an old hook
1. Read the old hook (`hooks/useProjectsData.js`, etc.) and list what it returns.
2. Rebuild it with `useQuery`/`useMutation` and **the same return shape**, so the components still work. Then simplify the callers.
3. Remove the old `useEffect`/`useState` fetching code.
4. Add a Vitest test with a `QueryClientProvider` wrapper (`write-tests`).

## Server components
Public read-only pages (blog, portfolio, service detail) can fetch on the server for SEO. This is the one exception to "no raw fetch": use `fetch(`${API_BASE_URL}/public/...`)` with Next caching options, because `request()` reads `localStorage` and `document` and is meant for the browser (check the Next 16 docs in `node_modules/next/dist/docs/`). TanStack Query is only for client components.

## Lint legacy list
`frontend/eslint.config.mjs` downgrades `react-hooks/set-state-in-effect` to a warning for the old fetch-in-`useEffect` files. When you migrate one of them to TanStack Query, remove it from that list in the same change, and `npm run lint` must still pass with 0 errors.
