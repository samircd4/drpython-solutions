# Real-time Chat

New to the chat? Start with the plain-language [overview](chat-overview.md): the stack, how a message travels, current features and how to watch the sockets locally.

Django Channels powers two kinds of conversation:

| | Member threads | Guest sessions |
|---|---|---|
| Who | **Support**: a signed-in client or seller ↔ staff. **Direct**: a client ↔ a seller (staff read only) | Anonymous visitor ↔ staff |
| Model | `ChatThread` (`kind` support or direct, [ADR-0014](adr/0014-client-seller-conversations.md)) + `ChatMessage` (with `sender_role`) | `GuestChatSession` (UUID) + `GuestChatMessage` |
| Socket | `/ws/chat/{thread_id}/?token=` | `/ws/guest/?session_id=` (visitor), `/ws/guest-watch/?token=` (staff) |
| Group | `chat_{thread_id}` | Per-session group + a staff watch group |
| Attachments | Yes (`chat_attachments/`, sent through REST, opened only through signed `/chat/files/` links) | No |
| Client UI | `components/chat/messages/MessagesTab.jsx` over `hooks/useMemberChat.js` and the shared `ws/me/` socket (`components/chat/UserSocketProvider.jsx`), with the shared `components/chat/*` | `components/Chatbot.jsx` + `components/chat/` |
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

**Thread kinds.** A member has one **support** thread with the team, shared by the client and seller dashboards; each message records the mode it was sent in (`sender_role` `client` or `seller`). A **direct** thread joins one client and one seller. Only the client can open it, by sending the first message (`POST /client/chat/sellers/{ref}/messages/`); the seller can only answer. Staff can read direct threads (their socket joins without presence or typing; the admin inbox reads them over REST, `GET /admin/direct-conversations/…`, without marking anything read) but write in one only after its client or seller **asks Dr Python Support to join** (`SupportJoinRequest`, phase 8a): the request is `pending` until staff `join`, staff then write over REST (`POST /admin/direct-conversations/{id}/send_message/`, `sender_role` `staff`) and may type, and `resolve` makes them read-only again. Each step posts a `system` notice into the thread. While a request is open every message of the thread also goes to `guest_admin_watch` as `direct_message`, and each change as `direct_support`, so the inbox follows it live. Read state stays one `is_read` flag per message: a staff message is read once either party has read it, and system notices never count as unread. Every send, over REST or the socket, goes through `services.post_message`, which decides who may write and in which role. Endpoints: [09-api.md](09-api.md) (`/client/chat/…`, `/seller/chat/…`).

**Read state.** Each side marks the other side's messages read: in a support thread the member reads `staff` and `system` messages and staff read `client` and `seller` ones; in a direct thread the client and the seller read each other's. Loading history never marks anything read. `POST …/threads/{id}/read/` or the socket's `read_receipt` does, and sends a receipt only when something changed. The admin inbox's history endpoint still marks the member's messages read when staff open the conversation.

1. A client gets `chat_thread_id` (their support thread) from `/auth/me/` (the thread is created on demand).
2. The frontend loads history over REST with `GET /client/communications/messages/` (whole history, or a page with `?limit=&before=`, see [09-api.md](09-api.md)). The admin inbox loads 50 messages at a time (`useInfiniteQuery`; **Load older messages** fetches the page before) and writes socket messages into the newest page (`appendToPages` in `lib/admin-inbox.js`).
3. It opens `ws/chat/{thread_id}/?token=<access>` (the thread id must be numeric). The consumer checks that the user owns the thread or is staff (`4001` anonymous, `4003` not allowed) and joins `chat_{id}`. Staff broadcast `presence: online` to the thread; a member is told whether any staff member is online.
4. Sending `{"message": "…"}` goes through `services.post_message`, the same path as REST: **sender = the socket's user**, refused with an error frame where they may not write (staff in a direct thread), text capped at 5,000 characters, then broadcast to `chat_{id}` and `guest_admin_watch`. Each user may send **20 messages a minute** over sockets. A refused message gets `{"type": "error", "detail": "…"}` back on the sender's socket only. To reply to a message, add `"reply_to": <message id>` (an integer; it must be in the same thread, or the frame gets an error). REST sends take the same `reply_to` form field. Messages carry `sender` and a `reply_to` preview ([09-api.md](09-api.md)).
5. `{"type": "typing", "is_typing": bool}`, `{"type": "presence", "status": "online"|"offline"}` and `{"type": "read_receipt"}` are relayed as `chat_event`. **The server builds these events itself**: `is_typing` must be `true` to count, `status` must be `online` or `offline`, and `is_staff` / `sender_id` always come from the socket's user, so a client can't pose as staff. Any other field, unknown event type or non-JSON frame is ignored. Read receipts set `is_read` on the other side's messages.
6. On disconnect, the consumer broadcasts `typing: false`, and `presence: offline` only when it is true: the user's last socket closed (for staff, the team's last). Closing one of two tabs, or staff moving between threads in the inbox, says nothing.

`ws/chat/{id}/` is the old per-thread socket. Since slice 7c only the admin inbox uses it (with `ws/guest-watch/`); moving the inbox onto `ws/me/` (below) is a possible follow-up. The client side (dashboard, widget, unread dot) uses `ws/me/`; `/client/communications/messages/` and `send_message/` are no longer called by the frontend.

### The per-user socket `ws/me/` (slice 7b)

One socket per signed-in user and tab carries every conversation they take part in: `ws/me/?token=<access>` (`UserSocketConsumer`, `4001` without a valid token). It joins `user_{id}`, and for members also `support_presence`. Every thread event goes to the user groups of the thread's members (the client, and a direct thread's seller), so a page needs no socket per thread and the unread badge, the chat widget and the Messages tab can share one. Staff are accepted (counted for presence) but follow support threads through `ws/guest-watch/` and the open thread's `ws/chat/{id}/`.

| Client → server | Effect |
|---|---|
| `{"type": "message", "thread_id", "text", "reply_to"?, "role"?, "ref"?}` | Through `services.post_message`, like REST. `role` (`client` / `seller`) is the dashboard mode for a support thread. `ref` (a string ≤ 64) is echoed in `sent` / `error` so the tab can match its draft. 20 a minute per user |
| `{"type": "typing", "thread_id", "is_typing"}` | Repeat every 3 s while typing; `false` when the user stops. 60 a minute per user; more are dropped |
| `{"type": "draft", "thread_id", "text"}` | **Live draft (phase 8b).** The member's unsent text in **their own support thread**, sent at most every 600 ms while they type (`useDraftStream`); `""` on send, on clearing the box and on leaving the thread. `services.send_draft` cuts it to 2,000 characters and forwards it **only** to `guest_admin_watch` as `client_draft`: never to the thread's group, the member's other tabs or anyone in a client↔seller conversation (there it is dropped). Not stored. 90 a minute per user; more are dropped |
| `{"type": "read", "thread_id"}` | Same as `POST …/threads/{id}/read/` |
| `{"type": "ping"}` | `{"type": "pong"}`; keeps the presence counters from expiring |

| Server → client | When |
|---|---|
| `{"type": "hello", "user_id", "staff_online", "online_user_ids", "typing": {"interval": 3, "ttl": 6}}` | Once, on connect. `online_user_ids` lists the user's direct-conversation partners who are online |
| `{"type": "message", "thread_id", "message"}` | Any message in one of the user's threads, the user's own included (other tabs). Same message shape as REST |
| `{"type": "sent", "thread_id", "ref", "message_id"}` | To the sending socket only, after its message was saved |
| `{"type": "typing", "thread_id", "is_typing", "expires_in": 6, "sender_id", "is_staff"}` | The other side typing; never echoed to the typist's own tabs. **Drop the indicator after `expires_in` seconds without a repeat**, so a lost "stopped" can't leave it on |
| `{"type": "read", "thread_id", "reader_id", "is_staff"}` | Someone read the other side's messages (also to the reader's other tabs) |
| `{"type": "presence", "user_id", "status"}` | A direct-conversation partner came online or went offline |
| `{"type": "presence", "scope": "support", "status"}` | The team came online (first staff socket) or went offline (last one) |
| `{"type": "error", "detail", "thread_id"?, "ref"?}` | A refused frame: a thread the user can't open ("Conversation not found."), an empty or invalid message, staff writing in a direct thread, the rate limit |

Every frame naming a thread is checked against `services.can_view_thread`. The socket remembers which threads it may use; messages and reads look the thread up again, so a thread deleted meanwhile is refused instead of saved back. Messages sent over REST and `ws/chat/` reach `ws/me/` too, and staff typing on `ws/chat/` reaches the member's `ws/me/`, so old and new sockets can be mixed while the frontend moves over.

### Presence (`apps/chat/presence.py`)

Every authenticated chat socket (`ws/me/`, `ws/chat/`, `ws/guest-watch/`) counts one connection for its user in the cache, with atomic `incr` / `decr`. A user is online while their count is above zero; the team is online while the staff count is. `services.announce_presence` speaks only when a count crosses zero: to the staff inbox (`client_presence`), to the user's direct-conversation partners, and for the team to `support_presence`. Staff silently watching a direct thread aren't counted. `is_online` on admin rows and `staff_online` on `…/chat/support/` read the same counters. Counters are never deleted, only left to expire 24 h after the last connect or ping, so a worker that dies without running its disconnects can leave a user "online" for at most that long.

Attachments go through REST (`POST /client/communications/send_message/` or the admin `send_message`) as multipart. Both call `apps/chat/services.py` (`create_client_message` / `create_chat_message`), which validates the file, saves the message and **broadcasts it** to `chat_{thread_id}` (`chat_message`) and `guest_admin_watch` (`client_message`), so the other side sees it live. The REST response and the WebSocket echo share the message `id`; clients dedupe by id.

- **Allowed:** `png jpg jpeg webp gif pdf txt csv docx xlsx zip`, max **10 MB**, and videos `mp4 mov webm`, max **50 MB** (phase 8c); one file per message. The server checks the real content (Pillow `verify()` for images, an `ftyp` box at byte 4 for MP4/MOV (MOV also accepts the older `moov`, `mdat`, `wide`, `free` and `skip` boxes), the EBML header `1A45DFA3` for WebM, `%PDF-` for PDFs, the zip signature for DOCX/XLSX/ZIP, no NUL bytes in TXT/CSV), not the browser's content type. Text is capped at 5,000 characters.
- **Client and seller throttles:** `chat_message` 30/minute for every REST send and `chat_upload` 30/hour for sends with a file, per user (`apps/chat/throttles.py`, rates in `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`). Until 2026-12-08 every send counted against the upload limit, so a client could send only 30 messages an hour.
- **Payload:** messages include `attachment`, `attachment_name` and `attachment_size` (bytes, `null` if the file is missing). `attachment` is a **signed link** (see below), never a `/media/` path.
- **Protected files (phase 8c, `apps/chat/media.py`).** Each link is `/chat/files/<message_id>/?u=<user_id>&exp=<unix>&sig=<hmac>`, made for one viewer and valid for 1 hour (`django.core.signing`, salt `apps.chat.attachment-link`). `GET` on it needs no cookie or token, so `<img>` and `<video>` can load it, but it answers 403 unless the signature is genuine and unexpired, and the user it names is active and can still open the conversation (`services.can_view_thread`: the thread's members, and staff). `&download=1` asks for a download. Images, videos and PDFs are served inline, other types as downloads, with `Content-Security-Policy: default-src 'none'…` and `nosniff`. The old `/media/chat_attachments/…` path answers 404 (`config/urls.serve_public_media`).
- **Who gets which link.** REST history is signed for the caller (`serialize_history(…, viewer)`); a send's REST reply is signed for the sender. A socket broadcast is shared by every recipient, so it carries `attachment: null`, and each consumer signs it for its own user just before sending (`media.sign_event` in `ChatConsumer.chat_message`, `UserSocketConsumer.chat_event`, `GuestWatchConsumer.guest_event`).
- **Serving.** By default Django streams the file and answers `Range` requests with `206` (video seeking), `416` when unsatisfiable. With `CHAT_MEDIA_ACCEL=True` it returns an empty response with `X-Accel-Redirect: /protected-media/chat_attachments/…` and Nginx serves the file (needs an `internal` location, see [15-deployment.md](15-deployment.md)).
- **In the UI** (`components/chat/MessageAttachment.jsx`): videos play inline (`<video controls preload="metadata" playsInline>`, max 320 px wide) with a Download button; an image opens in a shadcn `Dialog` lightbox with a Download button; other files are a download chip. A link that fails to load (expired after an hour on an open page) falls back to the chip with "Reopen the chat to refresh the link". While a message with a file is sending, its chip shows a spinner and "Uploading <size>…".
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
- **Live drafts (phase 8b):** `client_draft` frames land in `queryKeys.admin.chat.draft(threadId)` (`useClientDraft`); each clears after 8 s without an update or when the member's message arrives. The open support conversation shows the text as a muted, italic "… is typing…" bubble under the last message, in place of the typing dots. Members are not told in the UI (owner decision, 2026-12-09); the privacy note is in [10-auth-security.md](10-auth-security.md).
- Client and seller: `useChatUnread(mode)` in `hooks/useMemberChat.js` (support `unread_count` + each conversation's), refetched whenever `ws/me/` delivers a message or a read receipt.
- Thread list payloads include `unread_count`, `last_message` and `is_online`. `/admin/clients/`, `/admin/sellers/`, `/admin/communications/` and `/admin/guest-communications/` compute them as subquery annotations (`apps/chat/selectors.py`), so a list costs the same number of queries for 5 rows or 500. Listing never creates a thread; `chat_thread_id` stays `null` until the first message. The visitor list carries no messages; the open session loads them from `GET /admin/guest-communications/{id}/`.

## 5. Scaling and operations

| Concern | Guidance |
|---|---|
| Multiple workers | Redis layer is required. Sticky sessions aren't needed |
| Reverse proxy | Must forward `Upgrade` and `Connection` headers for `/ws/` (see [15-deployment.md](15-deployment.md)) |
| Timeouts | Set the proxy read timeout ≥ 1 h for idle sockets, or add client pings |
| Reconnects | Every chat socket in the dashboards goes through `hooks/useReconnectingSocket.js`: retries after 2 s, 4 s, 8 s, 16 s, then every 30 s with no limit, and at once on `online` or when the tab becomes visible again. `4003` and `4004` are final. After a reconnect the hook's caller refetches what it may have missed (the thread history; for the inbox watch socket, the three lists and the open visitor). While a socket is down the pane shows **Reconnecting…** (`ConnectionNotice` in `components/chat/ChatPaneParts.jsx`). The shared `ws/me/` socket and the public widget's guest socket use the same hook, so a signed-in widget gets a fresh token on every attempt (it used to retry forever with the token it started with, and the dashboard's unread dot opened a socket that never reconnected) |
| Token expiry | The access token in the socket URL is checked only at connect time. Each attempt takes its token from `getFreshAccessToken()` (`lib/api.js`), which refreshes one that expires within 30 s. If the refresh fails the socket stops (`closed`) and the pane asks for a reload |
| Rate limits and presence | Counted in the Django cache (`services.hit_rate_limit`, `presence.py`'s `presence:user:{id}` and `presence:staff`). With `DEBUG=False` that is Redis (`REDIS_CACHE_URL`), shared by every worker. Presence counters change with atomic `incr` / `decr` (until 2026-12-08 the staff list was read-modified-written and a member's flag was deleted by whichever of their sockets closed first) |
| Client IP | Guest limits key on the IP read like DRF's throttles: with `DRF_NUM_PROXIES` set, the address the last proxy appended to `X-Forwarded-For` |

## 6. Gaps

- No push or email notification when staff are offline.
- Guest chat is rate-limited but has no spam filtering (content or CAPTCHA).
- The JWT in `?token=` shows up in the uvicorn and proxy access logs (R5).
- A file link expires after an hour, so a conversation left open longer needs reopening before its images or videos load again.
