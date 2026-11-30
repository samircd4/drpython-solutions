---
name: ui-review
description: Review a redesigned or new UI screen in this project before calling it done — Playwright screenshots at desktop and mobile, accessibility, token usage, area accent, responsiveness, reduced motion. Use after any shadcn-redesign work, or when asked to "review/check/audit the UI" of a page.
---

# UI review

## 1. Run the app
- Preferred: `cd frontend && npm run dev` (HMR) with the API in Docker (`docker compose up -d drpython_backend redis`). Run the dev server in the background.
- Log in with a test account for the area under review (staff for admin, buyer for client, seller-mode user for seller).

## 2. Screenshots (Playwright MCP)
Load the tools with ToolSearch `select:mcp__playwright__browser_navigate,mcp__playwright__browser_resize,mcp__playwright__browser_take_screenshot,mcp__playwright__browser_snapshot,mcp__playwright__browser_press_key,mcp__playwright__browser_evaluate,mcp__playwright__browser_console_messages`.

For each changed route:
1. `browser_resize` to 1440×900 → navigate → screenshot.
2. `browser_resize` to 360×800 → screenshot. Run `browser_evaluate` with `document.documentElement.scrollWidth > innerWidth`, which must be `false`.
3. Check each state you can reach: loading, empty, error, and an open dialog or sheet.
4. `browser_console_messages`: no errors or React warnings.

## 3. Keyboard and accessibility
- Tab through the page with `browser_press_key` Tab and confirm a visible focus ring and logical order. Esc must close dialogs and sheets, and focus must return to the trigger.
- `browser_snapshot`: every control has an accessible name, images have alt text, and headings are in order.
- For a full WCAG pass, also use the `design:accessibility-review` skill.

## 4. Code audit (changed files)
```bash
cd frontend
git diff --name-only | grep -E '\.(jsx|js|css)$' | xargs grep -nE '#[0-9a-fA-F]{3,8}\b|text-white|bg-white\b|style=\{\{' || echo "clean"
```
- No raw hex, `text-white` or inline styles (except dynamic values like widths).
- Primitives are imported from `@/components/ui/*`. Old custom modals and dropdowns aren't used.
- The area theme class is applied and the accent is right (teal for public and admin, indigo for client and seller).
- Reduced motion: framer-motion components respect `useReducedMotion()`. Dashboards use only ≤ 150 ms transitions.

## 5. Report
Summarize per route: screenshot findings, a11y issues, audit hits, and what you fixed. Show the final screenshots. Don't claim "done" while there are console errors or horizontal scroll.
