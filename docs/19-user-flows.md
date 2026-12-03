# End-to-End User Flows

## 1. Visitor orders a productized service

```mermaid
sequenceDiagram
    actor V as Visitor
    participant FE as Next.js
    participant API as Django
    participant S as Stripe
    V->>FE: /services → /services/SVC-001
    FE->>API: GET /public/services/SVC-001/
    V->>FE: choose tier → Continue (OrderDialog: brief → review and pay)
    FE->>API: POST /public/services/SVC-001/order/ {tier,client_name,client_email,notes} (lead, best effort)
    FE->>API: POST /payments/create-session/ {service,tier,name,email,requirements,deadline}
    API->>API: price from Service.tiers (cents), never from the client
    API->>API: user + ClientProfile, Project PRJ-xxx (Analysis) + 4 milestones
    API->>API: Invoice (50% deposit if ≥ $100) + Payment(pending)
    API->>S: create Checkout session
    API-->>FE: {url}
    FE->>S: redirect
    V->>S: pay
    S->>API: webhook checkout.session.completed → invoice paid
    S-->>FE: /dashboard/billing?checkout=success
```
Result: the client has a project with stage **Analysis**, a paid deposit invoice, and the admin sees a new project and activity entry.

## 2. Visitor briefs a custom project (wizard → lead → project)

1. `/start-project`: 4 steps (kind of work → budget and timeline → name, email, company and description → review). Timeline and company go into the lead description.
2. `POST /public/leads/` creates `LDR-NNNN` with status **New**. The visitor sees "We'll reach out within 24 hours."
3. An admin opens `/admin/leads` (unread badge), sets **Reviewed → Contacted → Quote Sent**.
4. The admin clicks **Convert**: `POST /admin/leads/{id}/convert/` creates the client and `PRJ-NNN`, and sets the lead to **Converted**.
5. The admin adds a proposal: `POST /admin/projects/{id}/proposals/`, then `…/send/`.
6. The client accepts in `/dashboard/billing`: `…/proposals/{pk}/respond/ {action: "accept"}`.
7. The admin creates and sends an invoice. The client pays (flow 3).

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
    QA --> Complete: seller or admin completes (seller confirms first)
    Complete --> QA: admin reopens
    Complete --> [*]
    note right of Dev: milestones ticked → progress %\nfiles uploaded → Vault\nnotes → activity log
```
`status` runs alongside the stage: `active`, `on_hold`, `cancelled` or `completed`. Stage `Complete` and status `completed` always change together. Admins can move any project to any stage and set any status (a completed card dragged out of Complete reopens as active); sellers can't move a closed project. Once the project is completed, the client can submit a **review** (3 ratings + comment + portfolio consent). The admin moderates it in `/admin/reviews` and can turn the project into a portfolio item in `/admin/cms`.

## 5. Real-time chat (client ↔ admin)

1. The client opens `/dashboard/comms`. History loads 50 messages at a time from `GET /client/communications/messages/?limit=50`.
2. The socket connects to `ws/chat/{thread_id}/?token=…`, joins the group and broadcasts presence.
3. The admin sees the thread in `/admin/communications` with an online dot and unread count.
4. Messages, typing and read receipts flow both ways right away. Attachments go over REST and are broadcast to the thread, so they also appear live (widget, `/dashboard/comms` and `/admin/communications` all render them).
5. Either side can **reply** to a message: the reply is sent with `reply_to` and shows a quote of the original on both sides.

## 6. Guest chat

1. A visitor opens the widget. It connects to `ws/guest/?session_id=<uuid>` and receives history.
2. It optionally sends `identify` with name, email and the current page.
3. The admin's `/admin/communications` watch socket shows the new session live, and the admin replies.
4. Sessions older than 30 days are removed by `prune_guest_chats`.

## 7. Admin publishes a service

1. `/admin/services/new`: fill in basics, flags, descriptions, images (upload through `/admin/services/upload-image/`), badges, features, roadmap, FAQs and tiers.
2. `POST /admin/services/` creates `SVC-NNN` with a slug.
3. With `is_published` on, it appears at `/services`. With `is_featured` on, it also appears on the home page.

Sellers do the same from `/dashboard/services/new` (`/seller/services/`).

## 8. Becoming a seller

1. In settings, the user clicks **Become a seller**: `POST /auth/become-seller/` creates `SLR-NNN` and sets `user_role` to `seller` or `both`.
2. Switching the role (`POST /auth/switch-role/ {active_role: "seller"}`) shows the seller tabs: projects, services, portfolio and blog.

## 9. Account security

- 2FA: Settings → Security → generate (QR code) → scan → verify the code → login now asks for the code.
- Sessions: Settings → Security → Active sessions → revoke one or all others.
- Google: "Continue with Google" on `/admin/login` → `POST /auth/google/`.
