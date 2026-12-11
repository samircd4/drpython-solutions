# Payments (Stripe)

## 1. Concepts

| Object | Meaning | Status flow |
|---|---|---|
| **Proposal** | A scoped offer for a project (markdown body + amount) | `draft → sent → accepted \| rejected` |
| **Invoice** | A bill for a project with line items, numbered `INV-NNNN` | `draft → sent → paid` (or `void`) |
| **InvoiceItem** | Line: quantity × unit amount (cents) | — |
| **Payment** | One payment attempt against an invoice, linked to the Stripe Checkout session id | `pending → succeeded \| failed` (`refunded`) |

All amounts are **integer cents**. The default currency is `usd`.

## 2. Flows

### A. Admin or seller invoice → client pays

```mermaid
sequenceDiagram
    participant Ad as Admin/Seller
    participant API as Django
    participant Cl as Client
    participant S as Stripe
    Ad->>API: POST /admin/projects/{id}/invoices/ (+ items)
    Ad->>API: POST …/invoices/{pk}/send/  (status=sent)
    Cl->>API: POST /client/projects/{id}/invoices/{pk}/checkout/
    API->>S: checkout.Session.create(amount, metadata.invoice_id)
    API->>API: Payment(pending, provider_id=session.id)
    API-->>Cl: {url}
    Cl->>S: pay on hosted page
    S-->>Cl: redirect FRONTEND_BASE_URL/dashboard/billing?checkout=success&invoice=…&sessionId=…
    S->>API: POST /billing/stripe/webhook/ checkout.session.completed
    API->>API: Payment=succeeded, Invoice=paid, paid_at
    API->>API: signal → Project.paid_amount, ClientProfile.lifetime_value
    Cl->>API: POST …/sync-stripe/ (fallback if the webhook is late)
```

Checkout refuses invoices that aren't payable or that total 0, and returns 500 if `STRIPE_SECRET_KEY` isn't set (the marketplace order returns 503).

### B. Marketplace order (public)

`POST /payments/create-session/` with `{service, tier}`, signed in only (a visitor is sent to `/login` first, then back to the service with the package dialog open). Logic lives in `apps/billing/services.py`.
1. Looks up the published service (id or slug) and prices the order from `service.tiers[tier].price`, converted to integer cents. The client never sends a price (R2).
2. Uses the logged-in user (401 signed out, 403 staff, 400 for your own service). There is no guest checkout any more.
3. Creates the `ClientProfile`, a `Project` "{service} ({tier title})" at stage Analysis linked to the service, assigned to the service's seller, with status **`needs_approval`**, and 4 milestones (Initiation, Requirement Analysis, Dev Phase, QA & Delivery).
4. **Deposit rule:** if the tier price is 10000 cents ($100) or more, the invoice is 50% of it. Otherwise it's the full price.
5. Creates the invoice, a pending `Payment` and the Stripe session, logs activity and returns `{url, project_id}`. Stripe returns the buyer to `/dashboard/projects/{id}?checkout=success`, where they write the brief. When the invoice is paid the seller is notified that a new order awaits approval. If the seller declines, the project is cancelled and an admin refunds the payment by hand in Stripe (the activity log says "refund due"). Everything runs in one transaction, so a Stripe error leaves nothing behind (the Stripe error text is logged, not returned).

### C. Proposal acceptance
`POST /client/projects/{id}/proposals/{pk}/respond/ {action: "accept"|"reject"}` sets the status and `accepted_at`. Creating the invoice afterwards is a manual admin step.

### D. Manual reconciliation
Admins can call `mark-paid` or `mark-unpaid` for bank transfers. The financial signals still run.

## 3. Webhook

| | |
|---|---|
| Endpoint | `POST {API}/billing/stripe/webhook/` |
| Verification | `STRIPE_WEBHOOK_SECRET` via `stripe.Webhook.construct_event` |
| Handled events | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` |
| Idempotency | Looks up `Payment` by `provider_id = session.id`. If the payment is missing, it creates one from `metadata.invoice_id`. An invoice that's already paid isn't changed again |

## 4. Configuration

| Variable | Notes |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_…` locally, `sk_live_…` in production |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` from the dashboard endpoint or the Stripe CLI |
| `STRIPE_PAYMENT_METHOD_TYPES` | Comma list, default `card` |
| `FRONTEND_BASE_URL` | Used for the success and cancel redirect URLs |

## 5. Local testing

```bash
# 1. Use test keys in .env (sk_test_…)
# 2. Forward webhooks to the local API
stripe login
stripe listen --forward-to localhost:8000/billing/stripe/webhook/
#    copy the printed whsec_… into STRIPE_WEBHOOK_SECRET and restart the API
# 3. Pay with test card 4242 4242 4242 4242, any future date, any CVC
# 4. Trigger events by hand if you need to
stripe trigger checkout.session.completed
```

## 6. Production setup

1. Stripe Dashboard → Developers → Webhooks → add the endpoint `https://api.drpythonsolutions.com/billing/stripe/webhook/` with the three events above.
2. Put the signing secret in `STRIPE_WEBHOOK_SECRET` and restart the API.
3. Check: a test-mode payment marks the invoice paid within seconds. The admin Payments tab shows `succeeded`.

## 7. Gaps

- Refunds aren't handled (`charge.refunded` → `Payment.refunded`).
- Tax and VAT aren't modeled.
- No payment emails or receipts besides Stripe's own.
- The marketplace price comes from the client (fix: look it up from the service tiers server-side).
