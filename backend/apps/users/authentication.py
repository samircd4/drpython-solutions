from rest_framework_simplejwt.authentication import JWTAuthentication


class CookieJWTAuthentication(JWTAuthentication):
    """
    Allow SimpleJWT auth via any of:
    - Authorization: Bearer <token>  (standard API calls)
    - admin_session cookie           (same-domain browser sessions)
    - ?token=<jwt>  query parameter  (print pages opened in a new browser tab)

    The query-param fallback is intentionally limited: it only works when
    neither an Authorization header nor the session cookie is present.
    """

    cookie_name = "admin_session"

    def authenticate(self, request):
        # 1. Standard Authorization header
        header = self.get_header(request)
        if header is not None:
            return super().authenticate(request)

        # 2. Session cookie (works when frontend and API share the same domain)
        raw_token = request.COOKIES.get(self.cookie_name)

        # 3. Query-parameter fallback (?token=...) for new-tab print pages
        if not raw_token:
            raw_token = request.query_params.get("token")

        if not raw_token:
            return None

        validated_token = self.get_validated_token(raw_token)
        return self.get_user(validated_token), validated_token
