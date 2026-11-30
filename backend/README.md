## Stripe payments (Checkout)

This project includes an MVP Stripe Checkout flow for client invoice payments.

### Environment variables

- `STRIPE_SECRET_KEY` (required): Stripe secret API key (starts with `sk_...`)
- `STRIPE_WEBHOOK_SECRET` (required for webhooks): Stripe webhook signing secret (starts with `whsec_...`)
- `FRONTEND_BASE_URL` (optional): Defaults to `http://localhost:3000`
- `STRIPE_PAYMENT_METHOD_TYPES` (optional): Comma-separated list, default `card` (example: `card,us_bank_account`)

### Endpoints

- Client starts checkout: `POST /api/client/projects/<project_id>/invoices/<invoice_id>/checkout/` → returns `{ "url": "https://checkout.stripe.com/..." }`
- Stripe webhook: `POST /api/billing/stripe/webhook/` → marks invoice `paid` when `checkout.session.completed` fires
