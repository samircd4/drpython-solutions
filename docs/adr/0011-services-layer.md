# ADR-0011: Business logic in a per-app `services.py` layer

- **Status:** Accepted. Applies to new and touched code
- **Date:** 2026-11-30

## Context
Business logic lives inside DRF views. For example, `PublicPaymentSessionCreateView` creates users, profiles, projects, milestones, invoices, payments and Stripe sessions in one method. The admin, seller and client views each carry similar logic (invoices, proposals, milestones), so the copies drift apart and are hard to test or secure in one place.

## Decision
Each app gets `apps/<app>/services.py` with plain functions that hold the business rules:
- Functions take keyword arguments (`actor`, ids, validated data), run inside `transaction.atomic` when they write more than one record, and return model instances.
- Prices and amounts are computed from database records, in cents.
- Views stay thin: permission, owner-filtered queryset, serializer validation, then a call to the service.
- Admin, seller and client views share the same service functions.
- Existing views are refactored when they're next touched. There's no big-bang rewrite.

Template: `.claude/skills/fullstack-feature/templates.md`.

## Consequences
- ✅ One place to apply and test rules such as the deposit rule, invoice state changes and security fixes (R1, R2).
- ✅ Service functions can be unit-tested without HTTP.
- ⚠️ During the transition some logic stays in views. Refactor it as you touch it.

## Alternatives considered
- **Fat models**: fine for single-model rules, but awkward for cross-app workflows.
- **Keep the logic in views**: the duplication between admin, seller and client stays.
