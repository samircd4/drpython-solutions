# Chat: how it works (overview)

A plain-language tour of the chat feature: the stack, how a message travels, what users can do today, and how to see it running. For every frame, endpoint and limit, see the full reference, [12-realtime-chat.md](12-realtime-chat.md). For why client↔seller chat is designed the way it is, see [ADR-0014](adr/0014-client-seller-conversations.md).

## 1. The stack

| Layer | What we use | Where |
|---|---|---|
| Transport | Native browser **WebSocket** (no Socket.IO, no polling library) | `frontend/lib/api.js` builds the URLs |
| ASGI server | **uvicorn** (`uvicorn[standard]`, which includes the `websockets` library). There is no daphne and no separate socket server: the same uvicorn process serves the REST API and the sockets on port 8000 | `backend/Dockerfile` (CMD) |
| Socket framework | **Django Channels 4** (`AsyncWebsocketConsumer`) | `backend/apps/chat/consumers.py`, `routing.py` |
| Routing | `ProtocolTypeRouter`: `http` goes to Django, `websocket` goes through `AllowedHostsOriginValidator` → `JWTAuthMiddleware` → `URLRouter` | `backend/config/asgi.py` |
| Auth | The same **SimpleJWT access token** as the REST API, passed as `?token=` (browsers can't set headers on a WebSocket) | `backend/apps/chat/middleware.py` |
| Fan-out between sockets | **Channel layer**: `InMemoryChannelLayer` when `DEBUG=True`, `RedisPubSubChannelLayer` (Redis db 1) when `DEBUG=False` | `backend/config/settings.py` |
| Presence and socket rate limits | **Django cache**: in-process memory when `DEBUG=True`, Redis (db 2) when `DEBUG=False` | `backend/apps/chat/presence.py`, `services.py` |
| Storage | **PostgreSQL** (`ChatThread`, `ChatMessage`, `GuestChatSession`, `GuestChatMessage`) | `backend/apps/chat/models.py` |
| Attachments | Uploaded over **REST** (multipart), then broadcast over the socket | `backend/apps/chat/services.py` |
| Frontend state | **TanStack Query** caches history and lists; the socket writes new messages into that cache | `hooks/useMemberChat.js`, `hooks/useAdminInbox.js` |
| Reconnects | `hooks/useReconnectingSocket.js` (back-off 2 s → 30 s, fresh token each try) | frontend |

## 2. "I can't see any wss connection in Docker"

This is expected locally. There are three reasons:

1. **It's `ws://`, not `wss://`, in development.** The socket URL is the API URL with `http` swapped for `ws` and `https` for `wss`. Locally `NEXT_PUBLIC_API_BASE_URL` is `http://localhost:8000`, so the browser opens `ws://localhost:8000/ws/me/`. `wss://` only appears in production, where Nginx terminates TLS for `api.drpythonsolutions.com` and forwards `/ws/` to uvicorn ([15-deployment.md](15-deployment.md) §3).
2. **There is no separate socket container.** Sockets run inside `agency_api` (the `drpython_backend` service), next to the REST API, on the same port 8000.
3. **Redis is idle in development.** The container runs with `DJANGO_DEBUG=True`, which picks the in-memory channel layer and cache. So `agency_redis` carries no chat traffic locally, and `redis-cli monitor` shows nothing. Redis is used when `DEBUG=False` (production), where it is required as soon as there is more than one uvicorn worker.

### Where to see the sockets

- **Browser:** DevTools → Network → filter **WS** (or "Socket"). Click `me/?token=…` and open **Messages** to watch frames such as `hello`, `message`, `typing` and `ping`/`pong` live.
- **API logs:** `docker logs -f agency_api | grep WebSocket`. Each connection logs a line like `"WebSocket /ws/me/?token=… [accepted]"` (or `[rejected]`).
- **Redis (production only):** `docker exec -it agency_redis redis-cli -n 1 monitor` shows channel layer traffic once `DEBUG=False`.

> The access log prints the JWT from `?token=` in full. That is known risk R5 ([10-auth-security.md](10-auth-security.md)): don't paste these log lines anywhere public.

## 3. How a message travels

```
 Client's browser                         agency_api (uvicorn + Channels)                    Seller's browser
 ────────────────                         ───────────────────────────────                    ────────────────
 ws://…/ws/me/?token=JWT  ──connect──►  JWTAuthMiddleware: token → user
                                        UserSocketConsumer joins group "user_<id>"
                          ◄──hello────  { staff_online, online_user_ids, typing timing }

 { type: "message",       ──────────►  services.post_message()
   thread_id, text, ref }                ├─ may this user write here, in which role?
                                         ├─ rate limit (20/min), 5,000-char cap
                                         ├─ save ChatMessage in PostgreSQL
                                         └─ group_send to "user_<id>" of every member ──►  { type: "message", … }
                          ◄──sent─────  { ref, message_id } (only to the sending tab)
```

Key ideas:

- **One socket per tab for members.** `ws/me/` carries every conversation the user is in. The Messages tab, the sidebar unread count and the site chat widget share it through `components/chat/UserSocketProvider.jsx`.
- **One write path.** REST sends, `ws/me/` and the older `ws/chat/{id}/` all call `services.post_message`, so the rules (who may write, role, limits) live in one place and every path broadcasts the same way.
- **History comes from REST, live updates from the socket.** A page loads messages with TanStack Query, then socket frames are written into the same cache. Messages are deduplicated by `id`, and after a reconnect the page refetches what it might have missed.
- **The server never trusts identity fields from the browser.** Sender, `is_staff` and role come from the authenticated socket user, never from the frame.

### The four socket endpoints

| Path | Who | Used by |
|---|---|---|
| `ws/me/?token=` | Any signed-in user | Client and seller dashboards, unread badge, chat widget for signed-in users |
| `ws/chat/{thread_id}/?token=` | Thread member or staff | Admin inbox (the open conversation) |
| `ws/guest-watch/?token=` | Staff only | Admin inbox: live visitor list, new member messages, presence |
| `ws/guest/?session_id=<uuid>` | Anonymous visitor | Public site chat widget |

Any other `/ws/` path is closed with code `4004`. Other close codes: `4001` (not signed in or bad session id), `4003` (not allowed in this thread), `4029` (too many new guest sessions from one IP).

## 4. Current features

### Clients and sellers (`/dashboard/comms`)
- **Two tabs:** **Sellers** (in client mode) or **Clients** (in seller mode), and **Dr Python Support**.
- **Client↔seller conversations:** a client starts one with the **Message** button on a seller profile, service page or project page. Sellers can reply but can't start a conversation. Users are told that Dr Python may review these conversations to resolve disputes. Either of them can **ask Dr Python Support to join** (with an optional reason); staff then join, write to both, and mark it resolved.
- **Support thread:** one per member, shared by client and seller mode. Each message records which mode it was sent from.
- Live delivery across tabs and devices, **typing indicator** (a heartbeat that expires, so it can't get stuck), **read receipts**, **online presence** for the conversation partner and the support team.
- **Replies** to a specific message (quoted preview).
- **File attachments:** png, jpg, jpeg, webp, gif, pdf, txt, csv, docx, xlsx, zip, up to 10 MB, and videos (mp4, mov, webm) up to 50 MB, content checked on the server. Videos play in the chat, images open full size in a lightbox, and every file has a Download button.
- **Private files:** only the two people in a conversation (or the member, in a support chat) and staff can open its files, through links that are made for one person and expire after an hour.
- **Unread counts** in the sidebar, per conversation and for support, updated live.
- **Reconnecting…** notice and automatic reconnect with a fresh token.

### Visitors (site chat widget)
- Anonymous chat with the team, no account needed. The session is kept in the browser.
- History is restored on return. Name and email are optional.
- The team sees the visitor's current page, timezone and country as they move around the site.
- Visitors can't send files; the paperclip invites them to sign in.

### Staff (`/admin/communications`)
- One inbox with **Members**, **Visitors** and **Direct** tabs.
- Reply to members and visitors live, with **Client** / **Seller** tags on support messages.
- **Direct** tab: client↔seller conversations for disputes. Read-only (nothing marked read, each access logged) until the client or seller asks support to join: then the row shows **Needs support**, staff can **Join**, write as Dr Python Support, and **Mark resolved**.
- Online dots, unread counts in the sidebar, older messages loaded 50 at a time.

### Safety and limits
- Origin check against `ALLOWED_HOSTS`, JWT on every authenticated socket, ownership checked on every frame that names a thread.
- Rate limits: 20 socket messages a minute per user, 30 REST messages a minute, 30 uploads an hour, and for guests 10 messages a minute and 10 new sessions an hour per IP.
- `uv run manage.py prune_guest_chats --days 30` cleans up old guest chats (daily cron in production).

## 5. Known gaps

- No email or push notification when the other side is offline.
- Guest chat has rate limits but no spam filter or CAPTCHA.
- The JWT in `?token=` appears in access logs (R5).
- A file link expires after an hour; a chat left open longer needs reopening before its pictures and videos load again.
- The admin inbox still uses `ws/chat/{id}/` + `ws/guest-watch/`; moving it to `ws/me/` is a possible follow-up.
