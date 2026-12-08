# ADR-0014: Client↔seller conversations next to the support thread

- **Status:** Accepted
- **Date:** 2026-12-08

## Context
Chat had one thread per user, always with the Dr Python team. Clients had no way to talk to a seller directly: the seller profile's **Contact** button created a lead for staff. The owner wants two tabs in the dashboard's Messages area: clients see **Sellers** and **Dr Python Support**, sellers see **Clients** and **Dr Python Support**. Lists show only conversations that already have messages. A seller must not be able to contact a client before the client writes.

The thread code also assumed "not staff" meant "the client". That broke once anyone else wrote in a thread: a seller's "project complete" action posted a notice into the client's thread under the seller's name, and the client saw it as their own message.

## Decision
- **One `ChatThread` model with a `kind`.** `support`: a member and the team, at most one per user (partial unique constraint). `direct`: one client and one seller, at most one per pair, never with oneself (constraints). `client` is the member (support) or the client (direct); `seller` is set only for direct threads. Existing threads became support threads.
- **Each message records its sender's role:** `client`, `seller`, `staff` or `system` (`ChatMessage.sender_role`). The UIs and the read logic use the role instead of `sender.is_staff`. System notices have no sender.
- **One shared support thread per user**, in both dashboard modes. Each message keeps the mode it was sent in, so staff can tell a seller question from a client question by the same person.
- **Only a client can open a direct conversation**, and only by sending the first message: `POST /client/chat/sellers/{ref}/messages/`. Sellers have no equivalent endpoint, and `services.sending_role` lets a seller write only in a thread a client started. A client may write to a seller whose profile is public, to the seller of one of their projects, or to one they already talk to. An account with only a seller profile gets a client profile when it writes as a client.
- **Staff can read direct conversations but not write in them.** Their socket joins silently: no presence, no typing. The dashboards tell users that conversations may be reviewed to resolve disputes.
- **Reading never marks messages read.** Only an explicit `POST …/read/` (or the socket's `read_receipt`) does, from the conversation that is on screen.
- **Notices:** each message in a direct conversation notifies the other side through `apps.notifications` (one unread notice per conversation), and opening the conversation reads it.
- Endpoints follow the audience namespaces: `/client/chat/…` and `/seller/chat/…`, served by one view class with a `role`.

## Consequences
- ✅ One table and one message pipeline (`services.post_message`) for REST and the socket, with one place that decides who may write.
- ✅ Existing support threads, sockets and the admin inbox keep working; the admin inbox stays on support threads.
- ✅ Background loads (the unread badge, the site widget) no longer mark messages read.
- ⚠️ `client` now means "the member" on a support thread, which may be a seller. The name is kept to avoid a wide rename.
- ⚠️ Staff reading direct conversations is a privacy trade-off, accepted by the owner for disputes; users are told.

## Alternatives considered
- **A separate model for client↔seller conversations**: duplicate message, attachment, reply and read code.
- **A generic participants table**: more flexible than two fixed sides, but nothing here needs group chats.
- **Separate support threads per mode**: the owner chose one shared thread with the role shown on each message.
