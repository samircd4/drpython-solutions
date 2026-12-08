# Real-time Chat

Django Channels powers two kinds of conversation:

| | Member threads | Guest sessions |
|---|---|---|
| Who | **Support**: a signed-in client or seller ↔ staff. **Direct**: a client ↔ a seller (staff read only) | Anonymous visitor ↔ staff |
| Model | `ChatThread` (`kind` support or direct, [ADR-0014](adr/0014-client-seller-conversations.md)) + `ChatMessage` (with `sender_role`) | `GuestChatSession` (UUID) + `GuestChatMessage` |
| Socket | `/ws/chat/{thread_id}/?token=` | `/ws/guest/?session_id=` (visitor), `/ws/guest-watch/?token=` (staff) |
| Group | `chat_{thread_id}` | Per-session group + a staff watch group |
| Attachments | Yes (`chat_attachments/`, through REST) | No |
| Client UI | `components/dashboard/Communications.jsx` over `hooks/useClientChat.js`, with the shared `components/chat/*` | `components/Chatbot.jsx` + `components/chat/` |
| Admin UI | `components/admin/inbox/*` over `hooks/useAdminInbox.js`, `/admin/communications` | same inbox, "Visitors" tab |

## 1. Infrastructure

```
browser ──ws──> uvicorn (ASGI) ──> AllowedHostsOriginValidator ──> JWTAuthMiddleware ──> URLRouter(apps/chat/routing.py)
                                                                                        ├─ ChatConsumer
                                                                                        ├─ GuestChatConsumer
                                                                                        ├─ GuestWatchConsumer
                                                                                        └─ NotFoundConsumer (any other path: closes with 4004)
consumers ──group_send──> channel layer ──> every consumer in the group
```

- **Channel layer**: `InMemoryChannelLayer` when `DEBUG=True` (single process, development only), `RedisPubSubChannelLayer` at `REDIS_URL` otherwise. With more than one uvicorn worker or container you **must** use Redis.
- **Origin check**: `AllowedHostsOriginValidator` rejects sockets from origins not in `ALLOWED_HOSTS`.
- **URL building (frontend)**: `getWebSocketUrl(threadId)` in `lib/api.js` turns the API base URL into `ws://` or `wss://`.

## 2. Client thread lifecycle

**Thread kinds.** A member has one **support** thread with the team, shared by the client and seller dashboards; each message records the mode it was sent in (`sender_role` `client` or `seller`). A **direct** thread joins one client and one seller. Only the client can open it, by sending the first message (`POST /client/chat/sellers/{ref}/messages/`); the seller can only answer. Staff can read direct threads (their socket joins without presence or typing) but can't write in them. Every send, over REST or the socket, goes through `services.post_message`, which decides who may write and in which role. Endpoints: [09-api.md](09-api.md) (`/client/chat/…`, `/seller/chat/…`).

**Read state.** Each side marks the other side's messages read: in a support thread the member reads `staff` and `system` messages and staff read `client` and `seller` ones; in a direct thread the client and the seller read each other's. Loading history never marks anything read. `POST …/threads/{id}/read/` or the socket's `read_receipt` does, and sends a receipt only when something changed. The admin inbox's history endpoint still marks the member's messages read when staff open the conversation.

1. A client gets `chat_thread_id` (their support thread) from `/auth/me/` (the thread is created on demand).
2. The frontend loads history over REST with `GET /client/communications/messages/` (whole history, or a page with `?limit=&before=`, see [09-api.md](09-api.md)). The admin inbox loads 50 messages at a time (`useInfiniteQuery`; **Load older messages** fetches the page before) and writes socket messages into the newest page (`appendToPages` in `lib/admin-inbox.js`).
3. It opens `ws/chat/{thread_id}/?token=<access>` (the thread id must be numeric). The consumer checks that the user owns the thread or is staff (`4001` anonymous, `4003` not allowed), joins `chat_{id}` and broadcasts `presence: online`.
4. Sending `{"message": "…"}` goes through `services.post_message`, the same path as REST: **sender = the socket's user**, refused with an error frame where they may not write (staff in a direct thread), text capped at 5,000 characters, then broadcast to `chat_{id}` and `guest_admin_watch`. Each user may send **20 messages a minute** over sockets. A refused message gets `{"type": "error", "detail": "…"}` back on the sender's socket only. To reply to a message, add `"reply_to": <message id>` (an integer; it must be in the same thread, or the frame gets an error). REST sends take the same `reply_to` form field. Messages carry `sender` and a `reply_to` preview ([09-api.md](09-api.md)).
5. `{"type": "typing", "is_typing": bool}`, `{"type": "presence", "status": "online"|"offline"}` and `{"type": "read_receipt"}` are relayed as `chat_event`. **The server builds these events itself**: `is_typing` must be `true` to count, `status` must be `online` or `offline`, and `is_staff` / `sender_id` always come from the socket's user, so a client can't pose as staff. Any other field, unknown event type or non-JSON frame is ignored. Read receipts set `is_read` on the other side's messages.
6. On disconnect, the consumer broadcasts `presence: offline` and `typing: false`.

Attachments go through REST (`POST /client/communications/send_message/` or the admin `send_message`) as multipart. Both call `apps/chat/services.py` (`create_client_message` / `create_chat_message`), which validates the file, saves the message and **broadcasts it** to `chat_{thread_id}` (`chat_message`) and `guest_admin_watch` (`client_message`), so the other side sees it live. The REST response and the WebSocket echo share the message `id`; clients dedupe by id.

- **Allowed:** `png jpg jpeg webp gif pdf txt csv docx xlsx zip`, max **10 MB**, one file per message. The server checks the real content (Pillow `verify()` for images, `%PDF-` for PDFs, the zip signature for DOCX/XLSX/ZIP, no NUL bytes in TXT/CSV), not the browser's content type. Text is capped at 5,000 characters.
- **Client and seller throttles:** `chat_message` 30/minute for every REST send and `chat_upload` 30/hour for sends with a file, per user (`apps/chat/throttles.py`, rates in `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`). Until 2026-12-08 every send counted against the upload limit, so a client could send only 30 messages an hour.
- **Payload:** messages now include `attachment` (media URL), `attachment_name` and `attachment_size` (bytes, `null` if the file is missing).
- **Guests can't attach files** (owner decision 2026-12-02). `GuestChatMessage` has no attachment field; the widget's paperclip links guests to sign-in.

## 3. Guest lifecycle

1. The widget creates or reuses a UUID (kept in the browser) and connects to `ws/guest/?session_id=<uuid>`. A missing id or one that isn't a UUID closes the socket with `4001`. **One IP may start 10 new sessions an hour**; past that a new session is refused with `4029` (returning to an existing session always works).
2. On connect the server sends `{"type": "history", "messages": [...]}`, marks the session online and notifies staff watchers.
3. `{"type": "identify", "name", "email", "page", "timezone", "country"}` fills in the session details (`services.clean_guest_identity`): the name is cut to 120 characters, an invalid email is dropped, the page is kept only if it is an `http(s)` URL, the timezone only if it is a real IANA zone, and the country only if it looks like a name (letters and simple punctuation, no markup, digits or underscores). Any field may be left out. **30 updates a minute per session**; more are dropped, because each one writes to the database and goes to every staff member. The widget sends the full page URL and the browser's timezone on connect and on every page change, and the country (`lib/geo.js`, an IP lookup) only after the visitor opens the chat, once per browser session. Fields that changed are sent to staff watchers as `{"type": "identify", "session_id", …changed fields}`, so the inbox's visitor card follows the visitor from page to page. (Before, the widget sent only the path, `/services`, so no page was ever stored.)
4. `{"message": "…"}` saves a `GuestChatMessage(from_guest=True)` through `services.create_guest_message` (5,000-character cap) and notifies watchers. **10 messages a minute per IP**; refused messages get a `{"type": "error"}` frame. Typing events carry only `session_id` and `is_typing`.
5. Staff reply from the inbox: `POST /admin/guest-communications/{id}/reply/` (same 5,000-character cap; a malformed session id is a 404) or over `ws/guest-watch/`. The guest sees it live.
6. Housekeeping: `uv run manage.py prune_guest_chats --days 30`. Schedule it daily (cron) in production.

## 4. Unread counters

- Admin: `hooks/useAdminUnread.js` for the sidebar (threads + guests). The inbox keeps its lists live from `ws/guest-watch/` through `hooks/useAdminInbox.js`.
- Client: `hooks/useBuyerCommsUnread.js`.
- Thread list payloads include `unread_count`, `last_message` and `is_online`. `/admin/clients/`, `/admin/sellers/`, `/admin/communications/` and `/admin/guest-communications/` compute them as subquery annotations (`apps/chat/selectors.py`), so a list costs the same number of queries for 5 rows or 500. Listing never creates a thread; `chat_thread_id` stays `null` until the first message. The visitor list carries no messages; the open session loads them from `GET /admin/guest-communications/{id}/`.

## 5. Scaling and operations

| Concern | Guidance |
|---|---|
| Multiple workers | Redis layer is required. Sticky sessions aren't needed |
| Reverse proxy | Must forward `Upgrade` and `Connection` headers for `/ws/` (see [15-deployment.md](15-deployment.md)) |
| Timeouts | Set the proxy read timeout ≥ 1 h for idle sockets, or add client pings |
| Reconnects | Every chat socket in the dashboards goes through `hooks/useReconnectingSocket.js`: retries after 2 s, 4 s, 8 s, 16 s, then every 30 s with no limit, and at once on `online` or when the tab becomes visible again. `4003` and `4004` are final. After a reconnect the hook's caller refetches what it may have missed (the thread history; for the inbox watch socket, the three lists and the open visitor). While a socket is down the pane shows **Reconnecting…** (`ConnectionNotice` in `components/chat/ChatPaneParts.jsx`). The public widget (`Chatbot.jsx`) still has its own reconnect code |
| Token expiry | The access token in the socket URL is checked only at connect time. Each attempt takes its token from `getFreshAccessToken()` (`lib/api.js`), which refreshes one that expires within 30 s. If the refresh fails the socket stops (`closed`) and the pane asks for a reload |
| Rate limits and presence | Counted in the Django cache (`services.hit_rate_limit`, `user_online_*`, `active_staff_users`). With `DEBUG=False` that is Redis (`REDIS_CACHE_URL`), shared by every worker. The staff presence list is read-modified-written, so two staff connecting at the same instant on different workers can briefly miscount |
| Client IP | Guest limits key on the IP read like DRF's throttles: with `DRF_NUM_PROXIES` set, the address the last proxy appended to `X-Forwarded-For` |

## 6. Gaps

- No push or email notification when staff are offline.
- Guest chat is rate-limited but has no spam filtering (content or CAPTCHA).
- The JWT in `?token=` shows up in the uvicorn and proxy access logs (R5).
- Attachments are served from `/media/chat_attachments/` without access control (see R9).
