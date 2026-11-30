# ADR-0007: Stripe Checkout for payments

- **Status:** Accepted (as-built)
- **Date:** 2026-11-30

## Context
Clients pay invoices and marketplace orders online. The agency must not handle card data (PCI scope) and needs reliable reconciliation.

## Decision
Use **Stripe Checkout** (hosted page). The API creates a session per invoice and stores a `Payment(pending)` keyed by the session id. A signed webhook (`checkout.session.*`) marks the payment and invoice paid. A client-triggered `sync-stripe` endpoint is the fallback. Amounts are stored in integer cents.

## Consequences
- ✅ No card data touches our servers. Wallets and other methods can be turned on with `STRIPE_PAYMENT_METHOD_TYPES`.
- ✅ Idempotent reconciliation by session id.
- ⚠️ Depends on webhook delivery, which is why the sync endpoint exists.
- ⚠️ Refunds, tax and seller payouts (Stripe Connect) aren't implemented yet.

## Alternatives considered
- **Stripe Elements (embedded)**: more control over the UI, but more PCI and front-end work.
- **PayPal / Paddle**: weaker developer experience, or merchant-of-record fees.
