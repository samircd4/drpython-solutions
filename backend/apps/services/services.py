"""Service listing business logic: review workflow, image uploads and validation of the editor's JSON fields."""
import re
import uuid
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.storage import default_storage
from django.core.validators import URLValidator
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.cms.services import validate_cms_image

from .models import Service

TIER_KEYS = ("basic", "standard", "premium")
MAX_GALLERY_IMAGES = 12
MAX_TIER_PRICE = Decimal("1000000")
MAX_REVISIONS = 100

# field → (max items, max characters per item)
LIST_LIMITS = {
    "features": (20, 150),
    "badges": (6, 40),
    "tier_features": (20, 150),
}
MAX_FAQS = 20
MAX_ROADMAP_STEPS = 12


def save_service_image(file):
    """Validate and store an upload as services/YYYY/MM/<uuid>.<ext>. Returns the storage URL.

    Same rules as CMS images (R13): the type comes from the bytes (JPEG, PNG, WebP or GIF),
    5 MB at most, and the client's filename is never used.
    """
    ext = validate_cms_image(file)
    now = timezone.now()
    path = default_storage.save(f"services/{now:%Y/%m}/{uuid.uuid4().hex}.{ext}", file)
    return default_storage.url(path)


# A path on this site: "/media/services/…" from an upload, or "/images/…" from the frontend's public
# folder (the seeded listings). Not "//host/…" (protocol-relative, i.e. another site) and no "..".
_SITE_IMAGE_PATH = re.compile(r"^/(?!/)[A-Za-z0-9._~%+/-]+$")
_http_url = URLValidator(schemes=["http", "https"])
IMAGE_REF_ERROR = "This image can't be used. Upload it again or remove it."


def clean_image_ref(value):
    """A cover or gallery image: an http(s) URL or a path on this site. Anything else (javascript:, data:,
    blob:, //other-host) is refused. Returns the trimmed value; "" stays "" (no cover)."""
    value = (value or "").strip()
    if not value:
        return ""
    if len(value) > 500:
        raise ValidationError("Keep image URLs under 500 characters.")
    if _SITE_IMAGE_PATH.match(value) and ".." not in value:
        return value
    try:
        _http_url(value)
    except DjangoValidationError:
        raise ValidationError(IMAGE_REF_ERROR)
    return value


def _text(value, max_len, label, required=False):
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ValidationError(f"{label} must be text.")
    value = value.strip()
    if required and not value:
        raise ValidationError(f"{label} can't be empty.")
    if len(value) > max_len:
        raise ValidationError(f"Keep {label.lower()} under {max_len} characters.")
    return value


def clean_string_list(value, kind, label):
    """A list of short, non-empty, unique strings (highlights, badges, tier features)."""
    max_items, max_len = LIST_LIMITS[kind]
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValidationError(f"{label} must be a list.")
    if len(value) > max_items:
        raise ValidationError(f"Add at most {max_items} {label.lower()}.")
    out = []
    for item in value:
        text = _text(item, max_len, f"Each of the {label.lower()}", required=True)
        if text not in out:
            out.append(text)
    return out


def clean_faqs(value):
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValidationError("FAQs must be a list.")
    if len(value) > MAX_FAQS:
        raise ValidationError(f"Add at most {MAX_FAQS} questions.")
    out = []
    for item in value:
        if not isinstance(item, dict):
            raise ValidationError("Each FAQ needs a question and an answer.")
        out.append({
            "q": _text(item.get("q"), 300, "The question", required=True),
            "a": _text(item.get("a"), 3000, "The answer", required=True),
        })
    return out


def clean_roadmap(value):
    """Steps are renumbered 1..n in the order given; any `step` sent is ignored."""
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValidationError("The roadmap must be a list.")
    if len(value) > MAX_ROADMAP_STEPS:
        raise ValidationError(f"Add at most {MAX_ROADMAP_STEPS} roadmap steps.")
    out = []
    for i, item in enumerate(value, start=1):
        if not isinstance(item, dict):
            raise ValidationError("Each roadmap step needs a title.")
        out.append({
            "step": i,
            "title": _text(item.get("title"), 150, "The step title", required=True),
            "desc": _text(item.get("desc"), 1000, "The step description"),
        })
    return out


def _price(value):
    """Dollars as sent by the editor → a JSON number (int when whole). Must be > 0."""
    if isinstance(value, bool):
        raise ValidationError("Enter a price.")
    try:
        price = Decimal(str(value).strip())
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError("Enter a price.")
    if not price.is_finite() or price <= 0:
        raise ValidationError("The price must be more than $0.")
    if price > MAX_TIER_PRICE:
        raise ValidationError("The price must be $1,000,000 or less.")
    if price != price.quantize(Decimal("0.01")):
        raise ValidationError("Use at most 2 decimal places.")
    return int(price) if price == price.to_integral_value() else float(price)


def _revisions(value):
    if value in (None, ""):
        return 0
    if isinstance(value, bool):
        raise ValidationError("Revisions must be a whole number.")
    try:
        n = int(str(value).strip())
    except (TypeError, ValueError):
        raise ValidationError("Revisions must be a whole number.")
    if n < 0 or n > MAX_REVISIONS:
        raise ValidationError(f"Revisions must be between 0 and {MAX_REVISIONS}.")
    return n


def clean_tiers(value):
    """{basic|standard|premium: {...}} with at least one package.

    Stored keys: name, description, delivery_time, revisions, price (dollars, as a number;
    checkout converts to cents in apps.billing.services.resolve_tier_price), features.
    Errors are keyed by tier, then field, so the editor can put them on the right input.
    """
    if not isinstance(value, dict):
        raise ValidationError("Packages must be an object keyed by basic, standard and premium.")
    unknown = set(value) - set(TIER_KEYS)
    if unknown:
        raise ValidationError(f"Unknown package: {', '.join(sorted(unknown))}.")
    if not value:
        raise ValidationError("Offer at least one package.")

    out, errors = {}, {}
    for key in TIER_KEYS:
        if key not in value:
            continue
        tier = value[key]
        if not isinstance(tier, dict):
            errors[key] = {"non_field_errors": ["Each package must be an object."]}
            continue
        tier_errors, clean = {}, {}
        checks = {
            "name": lambda t: _text(t.get("name") or t.get("title"), 60, "The package name", required=True),
            "description": lambda t: _text(t.get("description") or t.get("desc"), 500, "The description"),
            "delivery_time": lambda t: _text(
                t.get("delivery_time") or t.get("delivery"), 100, "The delivery time", required=True
            ),
            "revisions": lambda t: _revisions(t.get("revisions")),
            "price": lambda t: _price(t.get("price")),
            "features": lambda t: clean_string_list(t.get("features"), "tier_features", "Package features"),
        }
        for field, check in checks.items():
            try:
                clean[field] = check(tier)
            except ValidationError as exc:
                detail = exc.detail if isinstance(exc.detail, list) else [exc.detail]
                tier_errors[field] = [str(d) for d in detail]
        if tier_errors:
            errors[key] = tier_errors
        else:
            out[key] = clean
    if errors:
        raise ValidationError(errors)
    return out


# ─── Review workflow ──────────────────────────────────────────────────────────
# A seller's listing is hidden from the marketplace until staff approve it, and goes back
# to review when the seller changes its content. Staff listings are approved on save.

def create_seller_service(serializer, user):
    """Save a new listing for `user` as pending review (not published until approved)."""
    return serializer.save(
        seller_user=user,
        seller_profile=getattr(user, "seller_profile", None),
        seller_name=user.get_full_name() or user.username,
        approval_status=Service.Approval.PENDING,
        is_published=False,
        submitted_at=timezone.now(),
        review_note="",
    )


def update_seller_service(serializer):
    """Save a seller's edit. Any content change sends the listing back to review."""
    service = serializer.instance
    changed = any(getattr(service, field) != value for field, value in serializer.validated_data.items())
    if not changed:
        return serializer.save()
    return serializer.save(
        approval_status=Service.Approval.PENDING,
        submitted_at=timezone.now(),
        review_note="",
    )


def create_staff_service(serializer, user):
    """Staff listings skip review."""
    return serializer.save(
        approval_status=Service.Approval.APPROVED,
        reviewed_by=user,
        reviewed_at=timezone.now(),
    )


def review_service(service, *, reviewer, decision, note=""):
    """Approve (and publish) a listing, or send it back to the seller with a note."""
    note = (note or "").strip()
    if decision == "approve":
        service.approval_status = Service.Approval.APPROVED
        service.is_published = True
        service.review_note = ""
    elif decision == "reject":
        if not note:
            raise ValidationError({"note": ["Tell the seller what to change."]})
        if len(note) > 2000:
            raise ValidationError({"note": ["Keep the note under 2,000 characters."]})
        service.approval_status = Service.Approval.REJECTED
        service.is_published = False
        service.review_note = note
    else:
        raise ValidationError({"decision": ["Use approve or reject."]})
    service.reviewed_by = reviewer
    service.reviewed_at = timezone.now()
    service.save(update_fields=[
        "approval_status", "is_published", "review_note", "reviewed_by", "reviewed_at", "updated_at",
    ])
    return service
