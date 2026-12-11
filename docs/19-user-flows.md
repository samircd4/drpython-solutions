# End-to-End User Flows

## 1. Client orders a productized service

```mermaid
sequenceDiagram
    actor V as Visitor
    actor SL as Seller
    participant FE as Next.js
    participant API as Django
    participant S as Stripe
    V->>FE: /services → /services/SVC-001
    FE->>API: GET /public/services/SVC-001/
    V->>FE: choose tier → Continue
    FE-->>V: signed out → /login?from=/services/SVC-001?order=standard → back, dialog reopens
    V->>FE: OrderDialog step 1, Payment
    FE->>API: POST /payments/create-session/ {service,tier}
    API->>API: price from Service.tiers (cents), never from the client
    API->>API: ClientProfile, Project PRJ-xxx (Analysis, service, seller, needs_approval) + 4 milestones
    API->>API: Invoice (50% deposit if ≥ $100) + Payment(pending)
    API->>S: create Checkout session
    API-->>FE: {url, project_id}
    FE->>S: redirect
    V->>S: pay
    S->>API: webhook checkout.session.completed → invoice paid → seller notified
    S-->>FE: /dashboard/projects/PRJ-xxx?checkout=success
    V->>FE: write the brief (PATCH /client/projects/PRJ-xxx/)
    SL->>FE: Approve order (POST /seller/projects/PRJ-xxx/approve/) → active
```
Result: the project is linked to the service and its seller, with a paid deposit invoice. It stays **needs approval** until the seller approves it (→ active) or declines it with a reason (→ cancelled; an admin refunds the payment in Stripe). Unpaid orders don't show up for the seller.

## 2. Visitor briefs a custom project (wizard → lead → project)

A **signed-in client** skips the lead: the same wizard sends `POST /client/projects/` and gets a project in **needs approval** with no seller. An admin opens it, picks a seller and approves it (`POST /admin/projects/{id}/approve/ {assigned_to}`), or declines it with a reason. A visitor's brief follows the steps below.

1. `/start-project`: 4 steps (kind of work → budget and timeline → name, email, company and description → review). Timeline and company go into the lead description.
2. `POST /public/leads/` creates `LDR-NNNN` with status **New**. The visitor sees "We'll reach out within 24 hours."
3. An admin opens `/admin/leads` (unread badge), sets **Reviewed → Contacted → Quote Sent**.
4. The admin clicks **Convert**: `POST /admin/leads/{id}/convert/` creates the client and `PRJ-NNN`, and sets the lead to **Converted**.
5. The admin adds a proposal: `POST /admin/projects/{id}/proposals/`, then `…/send/`.
6. The client accepts in `/dashboard/billing`: `…/proposals/{pk}/respond/ {action: "accept"}`.
7. The admin creates and sends an invoice. The client pays (flow 3).

## 2b. Visitor contacts a seller from their profile

1. `/sellers` lists public profiles (search, skill, level, sort; filters in the URL). A seller's name on a service card, service page, blog post or case study also links to the profile while it's public.
2. `/sellers/<slug>`: **Contact <name>** opens a dialog (name, email, subject, message, optional budget; prefilled when signed in).
3. `POST /public/sellers/{slug}/contact/` creates `LDR-NNNN` with `seller` set (throttled with the other public lead forms). The dialog shows "Message sent".
4. The seller sees it under **Profile enquiries** in `/dashboard/profile` (`GET /seller/leads/`) and replies by email; staff see it in `/admin/leads` and can take it through flow 2 from step 3.

## 3. Admin invoices and the client pays

```mermaid
sequenceDiagram
    actor Ad as Admin
    actor Cl as Client
    participant API as Django
    participant S as Stripe
    Ad->>API: POST /admin/projects/PRJ-001/invoices/ + items
    Ad->>API: POST …/invoices/12/send/
    Cl->>API: GET /client/projects/PRJ-001/invoices/
    Cl->>API: POST …/invoices/12/checkout/
    API-->>Cl: Stripe URL
    Cl->>S: pay
    S->>API: webhook → Payment succeeded, Invoice paid
    API->>API: signal → Project.paid_amount, ClientProfile.lifetime_value
    Cl->>API: POST …/invoices/12/sync-stripe/ (on return, as a safety net)
```

## 4. Project delivery lifecycle

```mermaid
stateDiagram-v2
    [*] --> Analysis
    Analysis --> Architecture
    Architecture --> Dev
    Dev --> QA
    QA --> Complete: client accepts the delivery, or an admin completes
    Complete --> QA: admin reopens
    Complete --> [*]
    note right of Dev: milestones ticked → progress %\nfiles uploaded → Vault\nnotes → activity log
```
`status` runs alongside the stage: `needs_approval` → `active` (↔ `on_hold`) → `delivered` → `completed`, or `cancelled`. Stage `Complete` and status `completed` always change together. The seller approves or declines a paid order and marks an active project **delivered**; the client then **accepts the delivery**, which completes it. Admins can approve (assigning a seller), decline, move any project to any stage and set any status (a completed card dragged out of Complete reopens as active). Sellers can't complete a project themselves, change status while it needs approval, or move a closed project. Once the project is completed, the client can submit a **review** (3 ratings + comment + portfolio consent). The admin moderates it in `/admin/reviews` and can turn the project into a portfolio item in `/admin/cms`.

## 5. Real-time chat (members, sellers and the team)

1. A signed-in client or seller has one socket per tab, `ws/me/?token=…` (`UserSocketProvider`), shared by the sidebar's unread dot, the site's chat widget and `/dashboard/comms`.
2. **Support.** In **Dr Python Support** (or the widget) they write to the team: the first message creates the thread (`POST /{mode}/chat/support/messages/`). The admin sees it in `/admin/communications` with an online dot and unread count, and answers there; each of the member's messages is tagged **Client** or **Seller**, the mode they wrote in.
3. **A client writes to a seller.** **Message** on a seller profile, service page or project opens `/dashboard/comms?seller=…`. If they already talk, that conversation opens; otherwise the first message starts it (`POST /client/chat/sellers/{ref}/messages/`) and the seller gets a notice. The seller answers from **Clients** in seller mode; sellers can't start conversations. A visitor who isn't signed in gets the Contact form instead (a lead).
4. History loads 50 messages at a time (`GET /{mode}/chat/threads/{id}/messages/?limit=50`). New messages, typing (repeated every 3 s, dropped after 6 s without a repeat), read receipts and online status arrive over `ws/me/` on every open tab. Opening a conversation marks it read; loading history doesn't. Attachments go over REST and are broadcast like any message.
5. Either side can **reply** to a message: the reply is sent with `reply_to` and shows a quote of the original on both sides.
6. Staff can read client↔seller conversations; both sides see that conversations may be reviewed to resolve disputes. Either side can **ask Dr Python Support to join** (optional reason); staff see "Needs support", join, write to both as Dr Python Support, and mark it resolved, after which they are read-only again. Every step leaves a notice in the conversation.

## 6. Guest chat

1. A visitor opens the widget. It connects to `ws/guest/?session_id=<uuid>` and receives history.
2. It optionally sends `identify` with name, email and the current page.
3. The admin's `/admin/communications` watch socket shows the new session live, and the admin replies.
4. Sessions older than 30 days are removed by `prune_guest_chats`.

## 7. Admin publishes a service

1. `/admin/services/new`, step by step (each Next checks the step): overview → packages (at least one, each with a price) → details (highlights, FAQ, roadmap) → images (uploaded from the computer through `/admin/services/upload-image/`) → review, where staff set Published, Featured and badges and click **Create service**.
2. `POST /admin/services/` validates the packages and lists, and creates `SVC-NNN` with a slug, already approved.
3. With `is_published` on, it appears at `/services`. `is_featured` is stored and filterable (`/public/services/?featured=true`); no public page uses it yet.

## 7b. Seller submits a service for review

1. `/dashboard/services/new`: the same five steps (images through `/seller/services/upload-image/`), without Published, Featured or badges. **Submit for review** posts to `/seller/services/`.
2. The listing is saved with `approval_status=pending`, `is_published=false` and `submitted_at`; it belongs to the signed-in seller and is hidden from `/services`. The seller sees *Pending review*.
3. Staff see it in `/admin/services` (filter *Pending review*), open **Review**, and either:
   - **Approve and publish** → `POST /admin/services/{id}/review/ {decision: "approve"}`: approved and published, live at `/services`; or
   - **Request changes** → `{decision: "reject", note}`: *Changes requested*, still hidden; the seller sees the note on the listing and in the editor.
4. When the seller saves changes (to a rejected or an approved listing), it goes back to *Pending review* and is hidden until approved again.

## 8. Becoming a seller

1. In settings, the user clicks **Become a seller**: `POST /auth/become-seller/` creates `SLR-NNN` and sets `user_role` to `seller` or `both`.
2. Switching the role (`POST /auth/switch-role/ {active_role: "seller"}`) shows the seller tabs: projects, services, portfolio and blog.

## 9. Account security

- 2FA: Settings → Security → generate (QR code) → scan → verify the code → login now asks for the code.
- Sessions: Settings → Security → Active sessions → revoke one or all others.
- Google: "Continue with Google" on `/admin/login` → `POST /auth/google/`.
