"""
Protected chat attachments (closes known risk R9).

A chat file is never served from /media/. Every message payload carries a signed link,
`/chat/files/<message_id>/?u=<user_id>&exp=<unix>&sig=<hmac>`, made for one viewer and
valid for ATTACHMENT_LINK_SECONDS. The file view checks the signature and that this
viewer can still open the conversation, then hands the file to Nginx
(X-Accel-Redirect, which handles Range requests for video seeking) or, locally,
streams it itself with a small Range handler.

A link needs no cookie, so <img> and <video> load it, but it only works for the user it
was signed for while they still belong to the conversation.

Socket broadcasts serialize a message once for every recipient, so the shared payload
carries no link: each consumer signs it for its own user (`sign_event`) just before
sending.
"""
import mimetypes
import os
import re
import time

from django.conf import settings
from django.core import signing
from django.http import FileResponse, HttpResponse, StreamingHttpResponse
from django.utils.crypto import constant_time_compare
from django.utils.http import content_disposition_header

ATTACHMENT_LINK_SECONDS = 60 * 60  # 1 hour
_SALT = "apps.chat.attachment-link"

# Shown in the browser (image, video, PDF viewer); anything else downloads.
INLINE_TYPES = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "mp4": "video/mp4",
    "mov": "video/quicktime",
    "webm": "video/webm",
    "pdf": "application/pdf",
}
DOWNLOAD_TYPES = {
    "txt": "text/plain; charset=utf-8",
    "csv": "text/csv; charset=utf-8",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "zip": "application/zip",
}
STREAM_CHUNK_BYTES = 64 * 1024


def _signature(message_id, user_id, exp):
    return signing.Signer(salt=_SALT).signature(f"{message_id}:{user_id}:{exp}")


def signed_attachment_url(message_id, user_id, now=None):
    """The file link for `user_id`, valid for ATTACHMENT_LINK_SECONDS. A relative API path."""
    exp = int(now if now is not None else time.time()) + ATTACHMENT_LINK_SECONDS
    sig = _signature(message_id, user_id, exp)
    return f"/chat/files/{message_id}/?u={user_id}&exp={exp}&sig={sig}"


def check_signature(message_id, user_id, exp, sig, now=None):
    """True when the link is genuine and not yet expired."""
    try:
        exp = int(exp)
        user_id = int(user_id)
    except (TypeError, ValueError):
        return False
    current = int(now if now is not None else time.time())
    if exp < current:
        return False
    if exp > current + ATTACHMENT_LINK_SECONDS + 60:
        return False  # no link is ever made further ahead than that
    return constant_time_compare(str(sig or ""), _signature(message_id, user_id, exp))


def sign_message_payload(message, user_id):
    """
    A copy of a serialized chat message whose `attachment` is a link signed for
    `user_id` (None when the message has no file). Payloads without an `id` and
    `attachment_name` (guest messages, notices) are returned unchanged.
    """
    if not isinstance(message, dict) or "attachment_name" not in message or "id" not in message:
        return message
    signed = dict(message)
    signed["attachment"] = (
        signed_attachment_url(message["id"], user_id) if message.get("attachment_name") else None
    )
    return signed


def sign_event(event, user_id):
    """Sign the `message` inside a socket event (if any) for the consumer's user."""
    if isinstance(event, dict) and isinstance(event.get("message"), dict):
        return {**event, "message": sign_message_payload(event["message"], user_id)}
    return event


# ── serving ─────────────────────────────────────────────────────────────────

_RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")


def parse_range(header, size):
    """
    (start, end) for a single `bytes=` range, inclusive; None for no or a multi-part
    range (the whole file is sent); "invalid" when it can't be satisfied.
    """
    if not header:
        return None
    match = _RANGE_RE.match(header.strip())
    if not match:
        return None
    first, last = match.groups()
    if first == "" and last == "":
        return None
    if first == "":  # the last N bytes
        length = int(last)
        if length == 0:
            return "invalid"
        return max(size - length, 0), size - 1
    start = int(first)
    end = int(last) if last else size - 1
    if start >= size or end < start:
        return "invalid"
    return start, min(end, size - 1)


def _content_type(ext):
    return INLINE_TYPES.get(ext) or DOWNLOAD_TYPES.get(ext) or mimetypes.guess_type(f"x.{ext}")[0] or "application/octet-stream"


def _read_range(path, start, length):
    with open(path, "rb") as fh:
        fh.seek(start)
        remaining = length
        while remaining > 0:
            chunk = fh.read(min(STREAM_CHUNK_BYTES, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def attachment_response(message, request, download=False):
    """The response that delivers `message.attachment`, with the right type and disposition."""
    name = message.attachment.name  # chat_attachments/<file>
    filename = os.path.basename(name)
    ext = os.path.splitext(filename)[1].lstrip(".").lower()
    inline = ext in INLINE_TYPES and not download
    headers = {
        "Content-Disposition": content_disposition_header(not inline, filename),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        # A file opened in a tab can never run script on the API origin. (No `sandbox`:
        # Chrome then refuses to show PDFs.)
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
    }

    if getattr(settings, "CHAT_MEDIA_ACCEL", False):
        response = HttpResponse(content_type=_content_type(ext))
        response["X-Accel-Redirect"] = f"{settings.CHAT_MEDIA_ACCEL_PREFIX.rstrip('/')}/{name}"
        for key, value in headers.items():
            response[key] = value
        return response

    path = message.attachment.path
    size = os.path.getsize(path)
    byte_range = parse_range(request.headers.get("Range"), size)
    if byte_range == "invalid":
        response = HttpResponse(status=416)
        response["Content-Range"] = f"bytes */{size}"
        return response
    if byte_range is None:
        response = FileResponse(open(path, "rb"), content_type=_content_type(ext))
        response["Content-Length"] = str(size)
    else:
        start, end = byte_range
        length = end - start + 1
        response = StreamingHttpResponse(_read_range(path, start, length), status=206, content_type=_content_type(ext))
        response["Content-Range"] = f"bytes {start}-{end}/{size}"
        response["Content-Length"] = str(length)
    response["Accept-Ranges"] = "bytes"
    for key, value in headers.items():
        response[key] = value
    return response
