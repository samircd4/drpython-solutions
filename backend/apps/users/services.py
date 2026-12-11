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


# ─── Public seller profiles ──────────────────────────────────────────────────

import re

from django.db.models import Avg, Count, F, FloatField, ExpressionWrapper
from django.utils.text import slugify

SLUG_MAX_LENGTH = 60
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
# Words a seller slug may not take: they would shadow routes or look official.
RESERVED_SELLER_SLUGS = frozenset({
    "new", "edit", "me", "admin", "api", "search", "skills", "facets", "sellers", "seller",
    "dashboard", "settings", "login", "logout", "staff", "support", "drpython", "dr-python",
})
MAX_SKILLS = 15
MAX_SKILL_LENGTH = 40
MAX_LANGUAGES = 8
LANGUAGE_LEVELS = ("basic", "conversational", "fluent", "native")


def generate_unique_seller_slug(base, exclude_pk=None):
    """A free slug built from `base` (display name or username), with -2, -3… on clashes."""
    from apps.users.models import SellerProfile

    root = slugify(base or "")[: SLUG_MAX_LENGTH - 4].strip("-") or "seller"
    if root in RESERVED_SELLER_SLUGS:
        root = f"{root}-seller"
    candidate, n = root, 2
    taken = SellerProfile.objects.exclude(pk=exclude_pk) if exclude_pk else SellerProfile.objects.all()
    while taken.filter(slug=candidate).exists():
        candidate = f"{root}-{n}"
        n += 1
    return candidate


def validate_seller_slug(value, profile):
    """Format, reserved words and uniqueness for a slug the seller typed."""
    from apps.users.models import SellerProfile

    slug = (value or "").strip().lower()
    if not (3 <= len(slug) <= SLUG_MAX_LENGTH) or not SLUG_RE.match(slug):
        raise ValidationError({"slug": [
            f"Use 3–{SLUG_MAX_LENGTH} lowercase letters, numbers and single hyphens."
        ]})
    if slug in RESERVED_SELLER_SLUGS:
        raise ValidationError({"slug": ["That address is reserved."]})
    if SellerProfile.objects.filter(slug=slug).exclude(pk=profile.pk).exists():
        raise ValidationError({"slug": ["That address is already taken."]})
    return slug


def clean_skills(skills):
    if not isinstance(skills, list):
        raise ValidationError({"skills": ["Send a list of skills."]})
    cleaned, seen = [], set()
    for raw in skills:
        if not isinstance(raw, str):
            raise ValidationError({"skills": ["Each skill must be text."]})
        skill = " ".join(raw.split())
        if not skill:
            continue
        if len(skill) > MAX_SKILL_LENGTH:
            raise ValidationError({"skills": [f"Keep each skill under {MAX_SKILL_LENGTH} characters."]})
        if skill.lower() not in seen:
            seen.add(skill.lower())
            cleaned.append(skill)
    if len(cleaned) > MAX_SKILLS:
        raise ValidationError({"skills": [f"Add at most {MAX_SKILLS} skills."]})
    return cleaned


def clean_languages(languages):
    if not isinstance(languages, list):
        raise ValidationError({"languages": ["Send a list of languages."]})
    cleaned, seen = [], set()
    for row in languages:
        if not isinstance(row, dict):
            raise ValidationError({"languages": ["Each language needs a name and a level."]})
        name = " ".join(str(row.get("name") or "").split())
        level = str(row.get("level") or "").strip().lower()
        if not name or len(name) > 40:
            raise ValidationError({"languages": ["Each language needs a name under 40 characters."]})
        if level not in LANGUAGE_LEVELS:
            raise ValidationError({"languages": [f"Level must be one of: {', '.join(LANGUAGE_LEVELS)}."]})
        if name.lower() not in seen:
            seen.add(name.lower())
            cleaned.append({"name": name, "level": level})
    if len(cleaned) > MAX_LANGUAGES:
        raise ValidationError({"languages": [f"Add at most {MAX_LANGUAGES} languages."]})
    return cleaned


def seller_visibility(profile):
    """(is_visible, reason) — why a profile is or isn't on /sellers/<slug>, for the seller's editor."""
    if profile.hidden_by_staff:
        return False, "hidden_by_staff"
    if profile.status != "active":
        return False, f"status_{profile.status}"
    if not profile.user.is_active:
        return False, "account_inactive"
    if not profile.is_public:
        return False, "not_public"
    if not profile.slug:
        return False, "no_slug"
    return True, None


def is_publicly_visible(profile):
    return profile is not None and seller_visibility(profile)[0]


def public_seller_slug(profile):
    """The slug to link to, or None when the profile isn't public (callers render plain text)."""
    return profile.slug if is_publicly_visible(profile) else None


def seller_reviews_queryset(profile):
    from apps.projects.models import ProjectReview

    return ProjectReview.objects.filter(project__assigned_to=profile.user_id)


def recompute_seller_rating(profile):
    """Store the average ProjectReview score and count for projects assigned to this seller."""
    from apps.users.models import SellerProfile

    avg_expr = ExpressionWrapper(
        (F("rating_communication") + F("rating_quality") + F("rating_timeliness")) / 3.0,
        output_field=FloatField(),
    )
    agg = seller_reviews_queryset(profile).aggregate(avg=Avg(avg_expr), n=Count("id"))
    rating = round(agg["avg"], 1) if agg["n"] else 0
    SellerProfile.objects.filter(pk=profile.pk).update(rating=rating, reviews_count=agg["n"])
    profile.rating, profile.reviews_count = rating, agg["n"]
    return profile


def recompute_rating_for_user(user_id):
    from apps.users.models import SellerProfile

    profile = SellerProfile.objects.filter(user_id=user_id).first() if user_id else None
    if profile:
        recompute_seller_rating(profile)


def completed_projects_count(profile):
    from apps.projects.models import Project

    return Project.objects.filter(assigned_to=profile.user_id, stage="Complete").count()


def live_services_count(profile):
    from apps.services.models import Service

    return Service.objects.live().filter(seller_profile=profile).count()


def mask_reviewer_name(user):
    """'Sarah K.' — first name and last initial, falling back to 'Client'."""
    if not user:
        return "Client"
    first = (user.first_name or "").strip()
    last = (user.last_name or "").strip()
    if first:
        return f"{first} {last[0].upper()}." if last else first
    return "Client"


# ── Sign-in ──────────────────────────────────────────────────────────────────────────


def client_ip(request):
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def resolve_login_username(identifier):
    """The sign-in box takes a username or an email; return the username to authenticate."""
    from .models import CustomUser

    identifier = (identifier or "").strip()
    if "@" in identifier:
        match = CustomUser.objects.filter(email__iexact=identifier).values_list("username", flat=True)
        # Emails are unique, but never guess between two case-variants.
        if len(match[:2]) == 1:
            return match[0]
    return identifier


def issue_tokens(request, user):
    """Access + refresh JWTs for ``user`` (same claims as /auth/token/), with the refresh
    token recorded for the active-sessions list. Returns the /auth/token/ response body."""
    from django.contrib.auth.models import update_last_login
    from django.utils import timezone as dj_timezone

    from .models import RefreshToken
    from .serializers import CustomTokenObtainPairSerializer, UserMeSerializer

    refresh = CustomTokenObtainPairSerializer.get_token(user)
    RefreshToken.objects.create(
        user=user,
        token=str(refresh),
        user_agent=request.META.get("HTTP_USER_AGENT", ""),
        ip_address=client_ip(request),
        expires_at=dj_timezone.datetime.fromtimestamp(refresh["exp"], tz=dj_timezone.UTC),
    )
    update_last_login(None, user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "user": UserMeSerializer(user).data,
    }
