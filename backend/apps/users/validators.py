import re

from django.core.exceptions import ValidationError

# Mirrors PASSWORD_RULES in frontend/lib/schemas/auth.js (length is MinimumLengthValidator).
_RULES = [
    (re.compile(r"[A-Z]"), "password_no_upper", "one capital letter"),
    (re.compile(r"[a-z]"), "password_no_lower", "one small letter"),
    (re.compile(r"\d"), "password_no_number", "one number"),
    (re.compile(r"[^A-Za-z0-9\s]"), "password_no_symbol", "one symbol"),
]


class PasswordCompositionValidator:
    """Requires a capital letter, a small letter, a number and a symbol."""

    def validate(self, password, user=None):
        missing = [label for pattern, _code, label in _RULES if not pattern.search(password or "")]
        if missing:
            raise ValidationError(
                "Your password needs " + ", ".join(missing) + ".",
                code="password_composition",
            )

    def get_help_text(self):
        return "Your password must contain a capital letter, a small letter, a number and a symbol."
