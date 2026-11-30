# ADR-0004: Django Channels + Redis for real-time chat

- **Status:** Accepted (as-built)
- **Date:** 2026-11-30

## Context
Clients and anonymous visitors need live chat with staff, including presence, typing and read receipts, and messages must be stored with the rest of the domain data.

## Decision
Use Django Channels consumers (`ChatConsumer`, `GuestChatConsumer`, `GuestWatchConsumer`) behind `JWTAuthMiddleware`. Use `InMemoryChannelLayer` when `DEBUG=True` and `RedisPubSubChannelLayer` in production.

## Consequences
- ✅ One codebase and one auth model for REST and WebSockets. Messages live in the same database.
- ✅ No Redis needed for local development.
- ⚠️ Production with more than one process needs Redis, and the reverse proxy must support WebSocket upgrades.
- ⚠️ The access token is checked only at connect time. Long sessions must reconnect after a refresh.

## Alternatives considered
- **Third-party chat (Intercom, Crisp)**: quick, but costs money, and the data lives outside the platform.
- **Polling**: simple, but laggy and wasteful.
- **Socket.IO on Node**: a second backend runtime.
