"""User business logic."""

from zoneinfo import available_timezones

from rest_framework.exceptions import ValidationError

_VALID_TIMEZONES = None


def set_user_timezone(user, name):
    """Store the browser-reported IANA timezone on every profile the user has (client and/or seller).

    Returns the list of profiles that changed. Unknown names are rejected, so the field only ever
    holds something `Intl.DateTimeFormat` can render.
    """
    global _VALID_TIMEZONES
    if _VALID_TIMEZONES is None:
        _VALID_TIMEZONES = available_timezones()
    name = (name or "").strip()
    if name not in _VALID_TIMEZONES:
        raise ValidationError({"timezone": ["Unknown timezone."]})

    changed = []
    for attr in ("client_profile", "seller_profile"):
        profile = getattr(user, attr, None) if hasattr(user, attr) else None
        if profile is not None and profile.timezone != name:
            profile.timezone = name
            profile.save(update_fields=["timezone"])
            changed.append(attr)
    return changed
