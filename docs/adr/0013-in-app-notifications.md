# ADR-0013: In-app notifications fired from status changes, polled by the dashboard

- **Status:** Accepted
- **Date:** 2026-12-07

## Context
The client and seller dashboards had a bell with hard-coded placeholder items. Clients and sellers had no way to learn that an invoice arrived, a proposal was answered or a project moved, short of opening each tab. Invoice and proposal status changes happen in about a dozen places: admin views (per project and global), seller views, the client's respond view, the Stripe webhook and the Stripe sync view.

## Decision
- A `Notification` row per recipient and **role** (`buyer` / `seller`), so a user with both roles sees each dashboard's notices only there. Endpoints follow the audience namespaces: `/client/notifications/…` and `/seller/notifications/…`.
- `apps/notifications/services.py` holds `notify()` and one helper per event that decides who is told. Staff are never notified there, and nobody is told about their own action.
- **Billing and milestone events fire from model signals** on status transitions (`pre_save` remembers the old value). This is a deliberate exception to "explicit calls from services" ([ADR-0011](0011-services-layer.md)): those statuses change in many views that aren't on the services layer yet, and a missed call site would silently drop notices. Project and review events, which already go through `apps/projects/services.py`, call the helpers explicitly.
- A notice is written in a savepoint and failures are logged, so it can never undo or break the change it reports (a payment, the Stripe webhook).
- The frontend polls the unread count every 60 s and on focus (TanStack Query); the list loads when the menu opens.

## Consequences
- ✅ Every path that sends, pays or answers a document is covered, including Stripe.
- ✅ No new infrastructure.
- ⚠️ Up to a minute's delay. A push over the existing Channels setup ([ADR-0004](0004-channels-redis-realtime.md)) can replace polling later without changing the model or the endpoints.
- ⚠️ `QuerySet.update()` skips signals. Nothing changes those statuses that way today; code that does must call the service helper itself.

## Alternatives considered
- **Explicit calls at every call site**: about a dozen places to keep in step, easy to miss one.
- **Counts derived in the frontend** (unpaid invoices, pending proposals): no history and no project or review events.
- **WebSocket push now**: more moving parts for a first version.
