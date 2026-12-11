from rest_framework_simplejwt.authentication import JWTAuthentication


class CookieJWTAuthentication(JWTAuthentication):
    """
    Allow SimpleJWT auth via either of:
    - Authorization: Bearer <token>  (standard API calls)
    - admin_session cookie           (same-domain browser sessions)

    A token in the URL (?token=) is never accepted over HTTP: URLs end up in logs, history and
    Referer headers. Invoice PDFs are fetched with the header like any other call. (WebSockets
    still take ?token=, in apps.chat.middleware, because browsers can't set headers on them.)
    """

    cookie_name = "admin_session"

    def authenticate(self, request):
        # 1. Standard Authorization header
        header = self.get_header(request)
        if header is not None:
            return super().authenticate(request)

        # 2. Session cookie (works when frontend and API share the same domain)
        raw_token = request.COOKIES.get(self.cookie_name)
        if not raw_token:
            return None

        validated_token = self.get_validated_token(raw_token)
        return self.get_user(validated_token), validated_token
