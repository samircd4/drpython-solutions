# Real-time Chat

Django Channels powers two kinds of conversation:

| | Client threads | Guest sessions |
|---|---|---|
| Who | Logged-in client ↔ staff | Anonymous visitor ↔ staff |
| Model | `ChatThread` (one per client user) + `ChatMessage` | `GuestChatSession` (UUID) + `GuestChatMessage` |
| Socket | `/ws/chat/{thread_id}/?token=` | `/ws/guest/?session_id=` (visitor), `/ws/guest-watch/?token=` (staff) |
| Group | `chat_{thread_id}` | Per-session group + a staff watch group |
| Attachments | Yes (`chat_attachments/`, through REST) | No |
| Client UI | `components/dashboard/Communications.jsx`, `ChatBody/Footer/Header` | `components/Chatbot.jsx` + `components/chat/` |
| Admin UI | `components/admin/inbox/*` over `hooks/useAdminInbox.js`, `/admin/communications` | same inbox, "Visitors" tab |

## 1. Infrastructure

```
browser ──ws──> uvicorn (ASGI) ──> AllowedHostsOriginValidator ──> JWTAuthMiddleware ──> URLRouter(apps/chat/routing.py)
                                                                                        ├─ ChatConsumer
                                                                                        ├─ GuestChatConsumer
                                                                                        └─ GuestWatchConsumer
consumers ──group_send──> channel layer ──> every consumer in the group
```

- **Channel layer**: `InMemoryChannelLayer` when `DEBUG=True` (single process, development only), `RedisPubSubChannelLayer` at `REDIS_URL` otherwise. With more than one uvicorn worker or container you **must** use Redis.
- **Origin check**: `AllowedHostsOriginValidator` rejects sockets from origins not in `ALLOWED_HOSTS`.
- **URL building (frontend)**: `getWebSocketUrl(threadId)` in `lib/api.js` turns the API base URL into `ws://` or `wss://`.

## 2. Client thread lifecycle

1. A client gets `chat_thread_id` from `/auth/me/` (the thread is created on demand).
2. The frontend loads history over REST with `GET /client/communications/messages/`.
3. It opens `ws/chat/{thread_id}/?token=<access>`. The consumer checks that the user owns the thread or is staff, joins `chat_{id}` and broadcasts `presence: online`.
4. Sending `{"message": "…"}` saves a `ChatMessage` with **sender = the socket's user** (client-supplied sender ids are ignored) and broadcasts `chat_message` to the group. Staff watchers are also notified.
5. `{"type": "typing", "is_typing": bool}` and `{"type": "read_receipt"}` are relayed as `chat_event`. Read receipts set `is_read`.
6. On disconnect, the consumer broadcasts `presence: offline` and `typing: false`.

Attachments go through REST (`POST /client/communications/send_message/` or the admin `send_message`) as multipart. Both call `apps/chat/services.py` (`create_client_message` / `create_chat_message`), which validates the file, saves the message and **broadcasts it** to `chat_{thread_id}` (`chat_message`) and `guest_admin_watch` (`client_message`), so the other side sees it live. The REST response and the WebSocket echo share the message `id`; clients dedupe by id.

- **Allowed:** `png jpg jpeg webp gif pdf txt csv docx xlsx zip`, max **10 MB**, one file per message. The server checks the real content (Pillow `verify()` for images, `%PDF-` for PDFs, the zip signature for DOCX/XLSX/ZIP, no NUL bytes in TXT/CSV), not the browser's content type. Text is capped at 5,000 characters.
- **Client throttle:** `ScopedRateThrottle` scope `chat_upload`, 30/hour per user (`REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`). Set in `ClientChatViewSet.get_throttles` because the client routes use explicit `as_view()`.
- **Payload:** messages now include `attachment` (media URL), `attachment_name` and `attachment_size` (bytes, `null` if the file is missing).
- **Guests can't attach files** (owner decision 2026-12-02). `GuestChatMessage` has no attachment field; the widget's paperclip links guests to sign-in.

## 3. Guest lifecycle

1. The widget creates or reuses a UUID (kept in the browser) and connects to `ws/guest/?session_id=<uuid>`. A missing id closes the socket with `4001`.
2. On connect the server sends `{"type": "history", "messages": [...]}`, marks the session online and notifies staff watchers.
3. `{"type": "identify", "name", "email", "page"}` fills in the session details.
4. `{"message": "…"}` saves a `GuestChatMessage(from_guest=True)` and notifies watchers.
5. Staff reply from the inbox: `POST /admin/guest-communications/{id}/reply/` or over `ws/guest-watch/`. The guest sees it live.
6. Housekeeping: `uv run manage.py prune_guest_chats --days 30`. Schedule it daily (cron) in production.

## 4. Unread counters

- Admin: `hooks/useAdminUnread.js` for the sidebar (threads + guests). The inbox keeps its lists live from `ws/guest-watch/` through `hooks/useAdminInbox.js`.
- Client: `hooks/useBuyerCommsUnread.js`.
- Thread list payloads include `unread_count`, `last_message` and `is_online`.

## 5. Scaling and operations

| Concern | Guidance |
|---|---|
| Multiple workers | Redis layer is required. Sticky sessions aren't needed |
| Reverse proxy | Must forward `Upgrade` and `Connection` headers for `/ws/` (see [15-deployment.md](15-deployment.md)) |
| Timeouts | Set the proxy read timeout ≥ 1 h for idle sockets, or add client pings |
| Reconnects | The client should reconnect with backoff and fetch history over REST after reconnecting |
| Token expiry | The access token in the socket URL is checked only at connect time. Reconnect with a fresh token after a refresh |

## 6. Gaps

- No push or email notification when staff are offline.
- Guest messages have no rate limiting or spam protection.
- Attachments are served from `/media/chat_attachments/` without access control (see R9).
