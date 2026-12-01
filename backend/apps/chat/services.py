"""
Chat business logic: attachment validation, message creation and real-time
broadcast for messages that arrive over REST (file uploads) instead of the
WebSocket.
"""
import os

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from rest_framework.exceptions import ValidationError

from .models import ChatThread, ChatMessage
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


def create_chat_message(thread, sender, text, attachment=None):
    """
    Validate, save and broadcast a message in `thread` from `sender`.
    The caller is responsible for making sure `sender` may write to `thread`.
    Returns the serialized message.
    """
    text = _clean_text(text)
    validate_chat_attachment(attachment)
    if not text and not attachment:
        raise ValidationError({"detail": "Cannot send an empty message."})

    message = ChatMessage.objects.create(
        thread=thread, sender=sender, text=text, attachment=attachment
    )
    thread.save()  # touch updated_at so the thread floats to the top

    serialized = ChatMessageSerializer(message).data
    _broadcast(thread, serialized)
    return serialized


def create_client_message(user, text, attachment=None):
    """A client sends a message into their own thread (created on demand)."""
    thread, _ = ChatThread.objects.get_or_create(client=user)
    return create_chat_message(thread, user, text, attachment)
