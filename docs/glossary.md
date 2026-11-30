# Glossary

| Term | Meaning |
|---|---|
| **Active role** | Which mode a dual-role user is in right now (`buyer` or `seller`). It decides which dashboard tabs show |
| **Activity log** | The time-ordered events on a project (`ActivityLog`), shown to client and admin |
| **Admin / staff** | A user with `is_staff=True`. Has full access to `/admin` and `/admin/...` endpoints |
| **Buyer / client** | A customer who buys services and owns projects. Has a `ClientProfile` (`CLT-NNN`) |
| **Command center** | The admin home page `/admin` with KPIs, charts, map and activity |
| **Deposit** | For marketplace orders of $100 or more, the first invoice is 50% of the price |
| **Guest session** | An anonymous chat conversation from the website widget, keyed by UUID |
| **Guest watch** | The staff WebSocket (`ws/guest-watch/`) that streams all guest activity |
| **Invoice** | A bill (`INV-NNNN`) made of line items, paid through Stripe Checkout or marked paid by hand |
| **Lead** | An enquiry from the contact form or Start-a-Project wizard (`LDR-NNNN`) before it becomes a client |
| **Lifetime value (LTV)** | Total of a client's paid invoices. Recalculated by a signal |
| **Milestone** | A checklist item on a project. Completed milestones drive `progress` |
| **MRR** | In this app: the total of invoices paid in the current month |
| **Portfolio item** | A public case study (`PF-NNN`) |
| **Proposal** | A priced scope document sent to a client to accept or reject |
| **Seller** | A team member or partner who lists services and delivers projects. Has a `SellerProfile` (`SLR-NNN`) |
| **Service** | A productized offering in the marketplace (`SVC-NNN`) with Basic, Standard and Premium tiers |
| **shadcn/ui** | A copy-in component collection (Radix + Tailwind) used as the project's UI primitives |
| **Stage** | Delivery phase: Analysis → Architecture → Dev → QA → Staging → Complete |
| **Status (project)** | Business state: active, on hold, cancelled, completed |
| **Thread** | The single chat channel between one client and the agency (`ChatThread`) |
| **Tier** | A pricing package within a service (name, price, delivery days, revisions, features) |
| **Vault** | The client dashboard tab listing every deliverable file across projects |
