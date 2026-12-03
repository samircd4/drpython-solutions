"""
Chat business logic: attachment validation, message creation and real-time
broadcast for messages that arrive over REST (file uploads) instead of the
WebSocket.
"""
import os
import re
from urllib.parse import urlsplit

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email as django_validate_email
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import ChatThread, ChatMessage, GuestChatMessage, GuestChatSession
from .serializers import ChatMessageSerializer

MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024  # 10 MB

IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
ZIP_BASED_EXTENSIONS = {"docx", "xlsx", "zip"}
TEXT_EXTENSIONS = {"txt", "csv"}
ALLOWED_EXTENSIONS = IMAGE_EXTENSIONS | ZIP_BASED_EXTENSIONS | TEXT_EXTENSIONS | {"pdf"}

MAX_TEXT_LENGTH = 5000


def _extension(name):
    _, ext = os.path.splitext(name or "")
    return ext.lstrip(".").lower()


def _read_head(file, size=8):
    file.seek(0)
    head = file.read(size)
    file.seek(0)
    return head


def validate_chat_attachment(file):
    """
    Allow-list check for a chat upload. Checks size, extension and the file's
    real content (magic bytes / Pillow), never just the client-sent content type.
    Raises ValidationError with a user-facing message.
    """
    if file is None:
        return

    if file.size > MAX_ATTACHMENT_BYTES:
        raise ValidationError({"attachment": "File is larger than 10 MB."})

    ext = _extension(file.name)
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError({
            "attachment": "This file type isn't allowed. Send an image, PDF, TXT, CSV, DOCX, XLSX or ZIP file."
        })

    if ext in IMAGE_EXTENSIONS:
        from PIL import Image, UnidentifiedImageError
        try:
            file.seek(0)
            with Image.open(file) as img:
                img.verify()
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
            raise ValidationError({"attachment": "This image file is damaged or not a real image."})
        finally:
            file.seek(0)
    elif ext == "pdf":
        if not _read_head(file, 5).startswith(b"%PDF-"):
            raise ValidationError({"attachment": "This file isn't a valid PDF."})
    elif ext in ZIP_BASED_EXTENSIONS:
        if not _read_head(file, 4).startswith(b"PK\x03\x04"):
            raise ValidationError({"attachment": f"This file isn't a valid .{ext} file."})
    elif ext in TEXT_EXTENSIONS:
        if b"\x00" in _read_head(file, 4096):
            raise ValidationError({"attachment": f"This file isn't a valid .{ext} file."})


def _clean_text(text):
    text = (text or "").strip()
    if len(text) > MAX_TEXT_LENGTH:
        raise ValidationError({"text": f"Message is longer than {MAX_TEXT_LENGTH} characters."})
    return text


def _broadcast(thread, serialized):
    """Send a saved message to the thread's WebSocket group and the admin watch group."""
    channel_layer = get_channel_layer()
    if not channel_layer:
        return
    async_to_sync(channel_layer.group_send)(
        f"chat_{thread.pk}",
        {"type": "chat_message", "message": serialized},
    )
    async_to_sync(channel_layer.group_send)(
        "guest_admin_watch",
        {
            "type": "guest_event",
            "event": {
                "type": "client_message",
                "client_id": thread.client_id,
                "message": serialized,
            },
        },
    )


def _resolve_reply_to(thread, reply_to):
    """
    The message being replied to, or None. `reply_to` is a message id (an int from
    the socket, a string from a multipart form). It must belong to `thread`, so a
    reply can never quote another conversation.
    """
    if reply_to in (None, ""):
        return None
    if isinstance(reply_to, bool):
        raise ValidationError({"reply_to": "Not a valid message id."})
    try:
        reply_id = int(reply_to)
    except (TypeError, ValueError):
        raise ValidationError({"reply_to": "Not a valid message id."})
    original = (
        ChatMessage.objects.select_related("sender")
        .filter(pk=reply_id, thread=thread)
        .first()
    )
    if original is None:
        raise ValidationError({"reply_to": "That message isn't in this conversation."})
    return original


def create_chat_message(thread, sender, text, attachment=None, reply_to=None):
    """
    Validate, save and broadcast a message in `thread` from `sender`, optionally
    replying to an earlier message (`reply_to`, a message id in the same thread).
    The caller is responsible for making sure `sender` may write to `thread`.
    Returns the serialized message.
    """
    text = _clean_text(text)
    validate_chat_attachment(attachment)
    if not text and not attachment:
        raise ValidationError({"detail": "Cannot send an empty message."})
    original = _resolve_reply_to(thread, reply_to)

    message = ChatMessage.objects.create(
        thread=thread, sender=sender, text=text, attachment=attachment, reply_to=original
    )
    thread.save()  # touch updated_at so the thread floats to the top

    serialized = ChatMessageSerializer(message).data
    _broadcast(thread, serialized)
    return serialized


def create_client_message(user, text, attachment=None, reply_to=None):
    """A client sends a message into their own thread (created on demand)."""
    thread, _ = ChatThread.objects.get_or_create(client=user)
    return create_chat_message(thread, user, text, attachment, reply_to)


# ── Guest (visitor) chat ─────────────────────────────────────────────────────

def guest_message_data(message):
    """The wire shape of a guest message, shared by the sockets and the reply view."""
    return {
        "id": message.id,
        "text": message.text,
        "from_guest": message.from_guest,
        "timestamp": message.created_at.isoformat(),
        "is_read": message.is_read,
    }


def create_guest_message(session, text, from_guest):
    """
    Validate and save a guest-session message (visitor or staff reply).
    Broadcasting stays with the caller, because the socket and the REST reply
    notify different groups. Returns the saved GuestChatMessage.
    """
    text = _clean_text(text)
    if not text:
        raise ValidationError({"detail": "Cannot send an empty message."})
    message = GuestChatMessage.objects.create(session=session, text=text, from_guest=from_guest)
    GuestChatSession.objects.filter(pk=session.pk).update(updated_at=timezone.now())
    return message


# Letters, then letters or simple punctuation: no digits, underscores or markup.
COUNTRY_NAME_RE = re.compile(r"^[^\W\d_](?:[^\W\d_]|[ .,'()&-])*$", re.UNICODE)


def clean_guest_identity(name="", email="", page="", tz="", country=""):
    """
    Return the visitor details that are safe to store: name trimmed to the column,
    email only if it is a valid address, page only if it is an http(s) URL, timezone
    only if it is a real IANA zone, country only if it looks like a country name.
    Anything invalid is dropped rather than rejected, so the chat keeps working.
    """
    cleaned = {}
    name = str(name or "").strip()[:GuestChatSession._meta.get_field("name").max_length]
    if name:
        cleaned["name"] = name
    email = str(email or "").strip()
    if email:
        try:
            django_validate_email(email)
            cleaned["email"] = email[:254]
        except DjangoValidationError:
            pass
    page = str(page or "").strip()
    if page and urlsplit(page).scheme in ("http", "https"):
        cleaned["page_url"] = page[:GuestChatSession._meta.get_field("page_url").max_length]
    tz = str(tz or "").strip()
    if tz and len(tz) <= GuestChatSession._meta.get_field("timezone").max_length:
        from apps.chat.selectors import _valid_timezone

        if _valid_timezone(tz):
            cleaned["timezone"] = tz
    country = str(country or "").strip()
    if country and len(country) <= GuestChatSession._meta.get_field("country").max_length and COUNTRY_NAME_RE.match(country):
        cleaned["country"] = country
    return cleaned


# ── Rate limits for the sockets ──────────────────────────────────────────────
# REST views use DRF throttles; the consumers use these. Counters live in the
# Django cache, so they are shared between workers once CACHES points at Redis.

WS_MESSAGES_PER_MINUTE = 20        # signed-in client, seller or staff, per user
GUEST_MESSAGES_PER_MINUTE = 10     # anonymous visitor, per IP
GUEST_SESSIONS_PER_HOUR = 10       # new visitor sessions, per IP
GUEST_IDENTIFY_PER_MINUTE = 30     # visitor detail updates (page changes), per session


def hit_rate_limit(key, limit, window_seconds):
    """
    Count one hit against `key` in a fixed window. Returns True when the hit
    goes over `limit`, so the caller should refuse it.
    """
    cache_key = f"chat_rl:{key}"
    if cache.add(cache_key, 1, timeout=window_seconds):
        return False
    try:
        count = cache.incr(cache_key)
    except ValueError:  # expired between add() and incr()
        cache.set(cache_key, 1, timeout=window_seconds)
        return False
    return count > limit


def client_ip_from_scope(scope):
    """
    The visitor's IP for a WebSocket scope, read the same way DRF throttles read it:
    with NUM_PROXIES set, trust only the address the last proxy appended to
    X-Forwarded-For, so a spoofed header can't dodge the limits.
    """
    remote = (scope.get("client") or [None])[0] or ""
    num_proxies = settings.REST_FRAMEWORK.get("NUM_PROXIES")
    headers = dict(scope.get("headers") or [])
    xff = headers.get(b"x-forwarded-for", b"").decode("latin-1")
    if num_proxies and xff:
        addrs = [a.strip() for a in xff.split(",") if a.strip()]
        if addrs:
            return addrs[-min(num_proxies, len(addrs))]
    return remote or "unknown"
