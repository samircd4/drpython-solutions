"""CMS business logic: image uploads, comment moderation, tag merging and seller tag names."""
import uuid

from django.core.files.storage import default_storage
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import BlogComment, TechTag

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
# Pillow format name → stored extension. Anything else (SVG, HTML renamed .png, …) is refused.
ALLOWED_IMAGE_FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp", "GIF": "gif"}
MAX_GALLERY_IMAGES = 12
# Sellers name their own tags (see resolve_tag_names); keep each post's list short.
MAX_TAGS_PER_ENTRY = 10
MAX_TAG_LENGTH = 50


def validate_cms_image(file):
    """Return the extension to store `file` under, or raise ValidationError.

    The type comes from the file's bytes (Pillow), never from its name or Content-Type.
    """
    if file is None:
        raise ValidationError({"file": "Choose an image to upload."})
    if file.size > MAX_IMAGE_BYTES:
        raise ValidationError({"file": "Images must be 5 MB or smaller."})

    from PIL import Image, UnidentifiedImageError

    try:
        file.seek(0)
        with Image.open(file) as img:
            fmt = img.format
            img.verify()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise ValidationError({"file": "This file isn't a valid image."})
    finally:
        file.seek(0)

    ext = ALLOWED_IMAGE_FORMATS.get(fmt)
    if not ext:
        raise ValidationError({"file": "Use a JPEG, PNG, WebP or GIF image."})
    return ext


def save_cms_image(file):
    """Validate and store an upload as cms/YYYY/MM/<uuid>.<ext>. Returns the storage URL."""
    ext = validate_cms_image(file)
    now = timezone.now()
    path = default_storage.save(f"cms/{now:%Y/%m}/{uuid.uuid4().hex}.{ext}", file)
    return default_storage.url(path)


def set_comment_approved(comment: BlogComment, approved: bool) -> BlogComment:
    comment.is_approved = bool(approved)
    comment.save(update_fields=["is_approved"])
    return comment


@transaction.atomic
def merge_tags(source: TechTag, target: TechTag) -> TechTag:
    """Move every portfolio item and blog post from `source` to `target`, then delete `source`."""
    if source.pk == target.pk:
        raise ValidationError({"into": "Pick a different tag to merge into."})
    for item in source.portfolio_items.all():
        item.tags.add(target)
    for post in source.blog_posts.all():
        post.tags.add(target)
    source.delete()
    return target


@transaction.atomic
def resolve_tag_names(names) -> list[TechTag]:
    """Tags for these names, in order. A name matches an existing tag case-insensitively
    ("django" reuses "Django"); a name with no match becomes a new tag. Blank names and
    repeats are dropped."""
    tags, seen = [], set()
    for raw in names:
        name = " ".join(str(raw).split())
        if not name or name.lower() in seen:
            continue
        seen.add(name.lower())
        tag = TechTag.objects.filter(name__iexact=name).first()
        if tag is None:
            tag, _ = TechTag.objects.get_or_create(name=name)
        tags.append(tag)
    return tags
