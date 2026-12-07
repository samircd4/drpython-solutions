# Architecture

## 1. System context

```mermaid
flowchart LR
    V[Visitor / Guest] -->|HTTPS| FE
    C[Client / Seller / Admin] -->|HTTPS| FE
    FE[Next.js frontend<br/>drpythonsolutions.com] -->|REST + JWT| API
    C -.->|WebSocket wss://| API
    V -.->|Guest WebSocket| API
    API[Django ASGI API<br/>api.drpythonsolutions.com] --> DB[(PostgreSQL 16)]
    API --> R[(Redis<br/>channel layer)]
    API --> M[/media files/]
    API <-->|Checkout + webhooks| S[Stripe]
    FE -->|Google Identity| G[Google OAuth]
    API -->|verify ID token| G
```

The browser talks to the API **directly**: `lib/api.js` prefixes every call with `NEXT_PUBLIC_API_BASE_URL`, and WebSockets connect straight to the API host. The Next.js server renders pages and runs the `/admin/*` route guard (`proxy.js`), which checks the session with `GET /auth/me/` over the Docker network (`API_INTERNAL_URL`). It does not proxy API traffic.

## 2. Containers (Docker Compose)

```mermaid
flowchart TB
    subgraph compose [docker-compose.yml]
      FEc[agency_frontend<br/>node:20-alpine<br/>next standalone :3000]
      APIc[agency_api<br/>python:3.13-slim<br/>uvicorn config.asgi :8000]
      Rc[agency_redis<br/>redis:7-alpine :6379]
      DBc[agency_db<br/>postgres:16-alpine<br/>no published port]
    end
    FEc --> APIc --> Rc
    APIc --> DBc --- pg[(named volume pgdata)]
    APIc --- vol[(./backend mounted at /app<br/>media/)]
```

| Container | Image / build | Port | Notes |
|---|---|---|---|
| `agency_frontend` | `frontend/Dockerfile` (multi-stage: deps → build → runner, `output: 'standalone'`) | 3000 | `NEXT_PUBLIC_*` passed as build args |
| `agency_api` | `backend/Dockerfile` (uv sync, then `migrate` + `uvicorn`: `--reload` when `DJANGO_DEBUG` is true, else `--workers ${UVICORN_WORKERS:-1}`) | 8000 | Source code mounted for hot reload. `/app/.venv` is an anonymous volume |
| `agency_redis` | `redis:7-alpine` | 6379 | Used only when `DJANGO_DEBUG=False` |
| `agency_db` | `postgres:16-alpine` | none (Compose network only) | Data in the named volume `pgdata`. Healthcheck `pg_isready`; the API waits for it. The password is `POSTGRES_PASSWORD` in `.env`; the API connects to host `db` (`POSTGRES_HOST`) |

## 3. Backend components

```mermaid
flowchart LR
    subgraph Django [config/]
      URLS[urls.py<br/>API root, docs, admin] --> users & services & projects & billing & chat & cms & leads
      ASGI[asgi.py<br/>ProtocolTypeRouter]
    end
    ASGI -->|http| URLS
    ASGI -->|websocket| MW[AllowedHostsOriginValidator<br/>→ JWTAuthMiddleware] --> chat
    billing -.signals.-> projects & users
    projects --> services
    services --> users
    cms --> users
```

| App | Responsibility |
|---|---|
| `users` | Custom user, client and seller profiles, JWT, 2FA, Google auth, sessions, roles, seller dashboard endpoints (`seller_views.py`) |
| `services` | Categories, services (tiers, FAQs, roadmap), reviews, favorites, admin ViewSet, image upload |
| `projects` | Projects, milestones, files, notes, activity log, reviews, admin stats and activity |
| `billing` | Proposals, invoices, line items, payments, Stripe checkout and webhook, print views, financial signals |
| `chat` | Client threads and messages, guest sessions, WebSocket consumers, JWT WS middleware |
| `cms` | Portfolio items, blog posts, comments, likes, tech tags |
| `leads` | Public lead capture, admin triage and conversion |

Shared code: `apps/permissions.py` (`IsStaffUser`, `IsOwnerOrStaff`, `IsPublic`) and `apps/utils.py` (`generate_custom_id`).

## 4. Frontend components

```mermaid
flowchart LR
    Pages[app/** pages<br/>public · dashboard · admin] --> Hooks[hooks/*<br/>useDashboard, useDashboardBilling…]
    Pages --> Comp[components/*<br/>feature components]
    Comp --> UI[components/ui/*<br/>shadcn primitives]
    Hooks --> API[lib/api.js<br/>api.* methods → request() + token refresh]
    API -->|fetch| Backend[(Django API)]
    Comp -->|getWebSocketUrl| WS[(ws/chat, ws/guest)]
    Proxy[proxy.js<br/>/admin/* staff guard via /auth/me/] --> Pages
```

See [07-frontend.md](07-frontend.md).

## 5. Request flow (REST)

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as lib/api.js
    participant D as Django (DRF)
    B->>A: api.getClientProjects()
    A->>D: GET {API_BASE}/client/projects/<br/>Authorization: Bearer <access>
    D->>D: CookieJWTAuthentication<br/>(header → admin_session cookie → ?token=)
    alt token valid
        D-->>A: 200 JSON
    else token expired
        D-->>A: 401
        A->>D: POST /auth/token/refresh/ {refresh}
        D-->>A: {access}
        A->>D: retry original request
        D-->>A: 200 JSON
    end
    A-->>B: data
```

## 6. Auth flow

1. `POST /auth/token/` with `username`, `password` (+ `otp` if 2FA is on) returns `access`, `refresh` and `user`.
2. The frontend stores `access_token` and `refresh_token` in `localStorage` and mirrors the access token into the `admin_session` cookie (read by `proxy.js` and by `CookieJWTAuthentication`).
3. The refresh token is also saved server-side in `users.RefreshToken` with its user agent and IP, which powers **Active Sessions**.
4. Google sign-in: the frontend gets a Google ID token and sends `POST /auth/google/ {credential}`. The backend verifies it with `GOOGLE_CLIENT_ID` and returns the same JWT payload.

Details: [10-auth-security.md](10-auth-security.md).

## 7. WebSocket flow

```mermaid
sequenceDiagram
    participant Cl as Client browser
    participant WS as ChatConsumer
    participant L as Channel layer (Redis)
    participant Ad as Admin browser
    Cl->>WS: connect wss://api/ws/chat/{thread_id}/?token=JWT
    WS->>WS: JWTAuthMiddleware → scope.user
    WS->>L: group_add chat_{thread_id}
    Ad->>WS: connect same thread
    Cl->>WS: {"message":"Hi"}
    WS->>WS: persist ChatMessage
    WS->>L: group_send chat_message
    L-->>Ad: message event
    L-->>Cl: message event (echo)
```

Guest visitors use `ws/guest/` (UUID session, no auth). Admins watch all guest sessions on `ws/guest-watch/`. See [12-realtime-chat.md](12-realtime-chat.md).

## 8. Payment flow

Invoice or marketplace order → Stripe Checkout session → redirect to Stripe → webhook `checkout.session.completed` → `Payment` set to succeeded → `Invoice` set to paid → signal recalculates project and client totals. See [11-payments.md](11-payments.md).

## 9. Environments

| | Local (no Docker) | Local Docker | Production |
|---|---|---|---|
| Frontend | `npm run dev` :3000 | standalone build :3000 | https://drpythonsolutions.com |
| API | `uv run manage.py runserver` :8000 | uvicorn :8000 | https://api.drpythonsolutions.com |
| Channel layer | InMemory (`DEBUG=True`) | InMemory or Redis, depending on `DJANGO_DEBUG` | Redis |
| Database | SQLite fallback (no `DATABASE_URL`) | PostgreSQL 16 (`agency_db`) | PostgreSQL 16 (`agency_db`) |
