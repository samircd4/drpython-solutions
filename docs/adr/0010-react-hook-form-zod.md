# ADR-0010: react-hook-form + zod for forms

- **Status:** Accepted. Implementation pending (with the shadcn redesign)
- **Date:** 2026-11-30

## Context
Forms (login, register, settings, start-project wizard, service editor, CMS, invoices) use controlled `useState` inputs and ad-hoc validation in `lib/schemas.js`. Server (DRF) field errors are shown inconsistently.

## Decision
All forms use shadcn's **`Form`** component with **react-hook-form** and **zod** (`@hookform/resolvers/zod`):
- Schemas live in `lib/schemas/<domain>.js`, migrated from `lib/schemas.js`.
- DRF 400 bodies (`err.data` from `request()`) are mapped onto fields with `setError`.
- Submits go through TanStack Query mutations.
- Dynamic lists use `useFieldArray`.

Conventions: `.claude/skills/forms/SKILL.md`.

## Consequences
- ✅ Fewer re-renders, one consistent validation and error UX, accessible labels and messages through shadcn `Form`.
- ✅ Schemas can be unit-tested with Vitest.
- ⚠️ Three new dependencies, and every existing form needs rewriting (planned as part of the full redesign anyway).

## Alternatives considered
- **Formik + Yup**: older and heavier.
- **Plain controlled inputs**: no dependencies, but the inconsistency stays.
