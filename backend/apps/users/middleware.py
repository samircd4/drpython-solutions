"""Demo-account guard for every HTTP write (see apps/users/demo.py).

A middleware rather than a DRF authentication or permission class, because many views set their
own ``authentication_classes``. Reads (GET/HEAD/OPTIONS) pass straight through with no extra
work; a write decodes the caller's JWT (Authorization header, then the admin_session cookie, then
?token=, the same order as CookieJWTAuthentication) and refuses it when demo rules say so.

TODO: Remove before production launch, together with the ENABLE_DEMO_* flags.
"""

from django.http import JsonResponse
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

from .demo import SAFE_METHODS, demo_block_reason

_jwt = JWTAuthentication()


def _raw_token(request):
    header = request.META.get("HTTP_AUTHORIZATION", "")
    parts = header.split()
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1]
    return request.COOKIES.get("admin_session") or request.GET.get("token")


def _token_user(request):
    raw = _raw_token(request)
    if not raw:
        return None
    try:
        return _jwt.get_user(_jwt.get_validated_token(raw))
    except (InvalidToken, TokenError, Exception):  # a bad token is the view's problem, not ours
        return None


class DemoGuardMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method.upper() not in SAFE_METHODS:
            for user in (_token_user(request), getattr(request, "user", None)):
                reason = demo_block_reason(user, request.method, request.path_info) if user else None
                if reason:
                    return JsonResponse({"detail": reason, "code": "demo_read_only"}, status=403)
        return self.get_response(request)
