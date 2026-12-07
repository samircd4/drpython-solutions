---
name: shadcn-redesign
description: Redesign or build any UI screen or component with shadcn/ui (new-york) in this project — use for "redesign", "migrate to shadcn", "convert/rebuild this page/component", "new page", or any UI work under frontend/app (public marketing pages, app/admin/**, app/dashboard/** seller or client tabs) and frontend/components/**.
---

# shadcn redesign

This is a **full redesign**: rebuild screens freely with shadcn/ui new-york, keeping the **dark navy + teal brand**. The public site is **expressive**. The dashboards are **calm and dense**.

References: [design system](../../../docs/06-design.md), [frontend conventions](../../../docs/07-frontend.md#6-shadcnui-conventions), [features](../../../docs/05-features.md), [area rules](area-rules.md).

## Steps

1. **Find the area** and read its rules in `area-rules.md`:
   | Area | Paths | Theme class |
   |---|---|---|
   | Public | marketing routes in `app/`, `/admin/login`, `/admin/register`, `components/*.jsx` sections | `theme-public` |
   | Admin | `app/admin/**`, `components/admin/**` | `theme-admin` |
   | Seller | `/dashboard/{projects,services,portfolio,blog}` in seller mode, `/dashboard/services/**`, `components/dashboard/Seller*`, `components/services/ServiceForm.jsx` | `theme-seller` |
   | Client | other `/dashboard/**` tabs, `components/dashboard/**` | `theme-client` |

2. **Inventory before deleting.** Read the current component(s) and write down a short list of the following. Every item must still work after the redesign:
   - data loaded and mutated (endpoints, hooks)
   - user actions (buttons, forms, keyboard shortcuts)
   - states (loading, empty, error, permission-denied)
   - routes and query params it reads or writes

3. **Foundation check.** `frontend/components.json` must exist and the theme variables must be in `app/globals.css`. If they're missing, stop and do the foundation first ([setup §5](../../../docs/13-setup.md#5-shadcnui-setup)).

4. **Add primitives** you need (never hand-roll them):
   ```bash
   cd frontend && npx shadcn@latest add <component...>
   ```
   Check the inventory in [06-design §4.2](../../../docs/06-design.md#42-component-inventory-and-replacements).

5. **Build.**
   - Compose primitives in a feature component (`components/<area>/…`). Generated files in `components/ui/` should only get small, commented changes or `cva` variants.
   - Use tokens only: `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, the brand tokens (`brand-teal`, `surface-*`, `text-*`). **No raw hex, no `text-white`.**
   - Use `cn()` from `@/lib/utils` for conditional classes.
   - Icons: `lucide-react`.
   - Data: use the `data-fetching` skill (TanStack Query). Forms: use the `forms` skill.
   - Every screen has loading (`Skeleton`), empty and error states.
   - Mobile first. It must work at 360 px. Dashboards switch the Sidebar to a `Sheet` below `lg`.

6. **Remove what was replaced.** Delete old custom components once nothing imports them (`components/ui/DatePicker.jsx`, `react-tooltip` usages, the old `dashboard/Modals.jsx` modals, …). Grep to confirm there are no imports left.

7. **Verify.** Run `npm run lint && npm run build`, then follow the `ui-review` skill. Then use `docs-sync`, which updates 05 and 07, plus 06 if tokens or variants changed.

## Don'ts
- Don't change API contracts as part of a UI task. If the backend has to change, switch to `fullstack-feature`.
- Don't put glow or glass effects on dense data views (tables, forms) in dashboards.
- Don't add new npm UI libraries.
