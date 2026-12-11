"""Demo mode: the fixed demo accounts and what they may not do.

`seed_demo_data` creates users with ``is_demo=True``. The 1-click buttons on the sign-in page
log visitors in as the three primary ones through ``POST /auth/demo-login/`` (only while
``ENABLE_DEMO_LOGIN`` is on). Many visitors share each account, so:

* the demo admin is read-only: every write it sends is refused (403);
* no demo account can pay, change its password, email or username, turn on 2FA or revoke
  everyone's sessions, since that would charge a card or lock the next visitor out.

The checks run in ``DemoGuardMiddleware`` (every HTTP write) and in the chat sockets.

TODO: Remove before production launch, together with the ENABLE_DEMO_* flags.
"""

import re

# role -> username of the primary demo account for that role
DEMO_ACCOUNTS = {
    "admin": "demo-admin",
    "client": "demo-client",
    "seller": "demo-seller",
}

SAFE_METHODS = ("GET", "HEAD", "OPTIONS")

# Writes the read-only demo admin may still send: signing out and keeping its token fresh.
ADMIN_WRITE_ALLOWLIST = ("/auth/logout/", "/auth/token/refresh/", "/auth/demo-login/")

# Writes no demo account may send.
BLOCKED_FOR_ALL_DEMO = [
    re.compile(r"^/auth/me/$"),                  # email, username, name, avatar
    re.compile(r"^/auth/change-password/$"),
    re.compile(r"^/auth/otp/"),
    re.compile(r"^/auth/sessions/"),            # would sign every other visitor out
    re.compile(r"^/payments/"),
    re.compile(r"^/client/projects/[^/]+/invoices/\d+/(checkout|sync-stripe)/$"),
]

READ_ONLY_MESSAGE = "The demo admin is read-only. Changes are disabled on this account."
BLOCKED_MESSAGE = "This action is disabled on demo accounts."


def is_readonly_demo(user):
    """True for the demo admin (and any other staff demo account)."""
    return bool(getattr(user, "is_demo", False) and getattr(user, "is_staff", False))


def demo_block_reason(user, method, path):
    """Why this request must be refused for a demo user, or None when it may go ahead."""
    if not getattr(user, "is_demo", False) or method.upper() in SAFE_METHODS:
        return None
    if is_readonly_demo(user):
        return None if path in ADMIN_WRITE_ALLOWLIST else READ_ONLY_MESSAGE
    if any(pattern.match(path) for pattern in BLOCKED_FOR_ALL_DEMO):
        return BLOCKED_MESSAGE
    return None
