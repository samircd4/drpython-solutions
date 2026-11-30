"""
JWT Authentication Middleware for Django Channels WebSocket connections.

Clients must supply a valid JWT access token either via:
  - A `?token=<jwt>` query parameter in the WebSocket URL  (simplest for browser clients)
  - An `Authorization: Bearer <jwt>` header (for non-browser clients)

The resolved user is written to scope['user'] so that the consumer can
check authentication and ownership without any additional DB calls.
"""

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.tokens import UntypedToken
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from django.contrib.auth import get_user_model

User = get_user_model()


@database_sync_to_async
def get_user_from_token(token_key):
    """Validate the JWT and return the corresponding User, or AnonymousUser on failure."""
    try:
        UntypedToken(token_key)   # raises TokenError / InvalidToken if bad
    except (InvalidToken, TokenError):
        return AnonymousUser()

    try:
        from rest_framework_simplejwt.authentication import JWTAuthentication
        validated_token = JWTAuthentication().get_validated_token(token_key)
        user = JWTAuthentication().get_user(validated_token)
        return user
    except Exception:
        return AnonymousUser()


class JWTAuthMiddleware(BaseMiddleware):
    """
    Channels middleware that authenticates WebSocket connections via JWT.
    The resolved user is placed on scope['user'].
    """

    async def __call__(self, scope, receive, send):
        # 1. Try to extract the token from the query string (?token=...)
        query_string = scope.get("query_string", b"").decode()
        query_params = parse_qs(query_string)
        token_key = None

        if "token" in query_params:
            token_key = query_params["token"][0]

        # 2. Fallback: Authorization header from the WebSocket upgrade request
        if not token_key:
            headers = dict(scope.get("headers", []))
            auth_header = headers.get(b"authorization", b"").decode()
            if auth_header.lower().startswith("bearer "):
                token_key = auth_header.split(" ", 1)[1]

        # 3. Resolve the user (AnonymousUser if token absent or invalid)
        if token_key:
            scope["user"] = await get_user_from_token(token_key)
            print(f"[JWTAuthMiddleware] Resolved user: {scope['user']} (authenticated: {getattr(scope['user'], 'is_authenticated', False)})")
        else:
            scope["user"] = AnonymousUser()
            print("[JWTAuthMiddleware] No token found in WebSocket upgrade request")

        return await super().__call__(scope, receive, send)
