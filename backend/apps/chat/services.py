"""
Chat business logic: attachment validation, message creation and real-time
broadcast for messages that arrive over REST (file uploads) instead of the
WebSocket.
"""
import logging
import os
import re
from urllib.parse import urlsplit

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email as django_validate_email
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from . import presence
from .media import sign_message_payload
from .models import (
    MEMBER_ROLES,
    TEAM_ROLES,
    ChatMessage,
    ChatThread,
    GuestChatMessage,
    GuestChatSession,
    SupportJoinRequest,
)
from .serializers import ChatMessageSerializer

logger = logging.getLogger(__name__)

MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024  # 10 MB, every file but a video
MAX_VIDEO_BYTES = 50 * 1024 * 1024  # 50 MB

IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
VIDEO_EXTENSIONS = {"mp4", "mov", "webm"}
ZIP_BASED_EXTENSIONS = {"docx", "xlsx", "zip"}
TEXT_EXTENSIONS = {"txt", "csv"}
ALLOWED_EXTENSIONS = IMAGE_EXTENSIONS | VIDEO_EXTENSIONS | ZIP_BASED_EXTENSIONS | TEXT_EXTENSIONS | {"pdf"}

# The first box of an MP4/MOV file is `ftyp`; old QuickTime files may start with one
# of the others. Its type sits at bytes 4-8, after the box size.
ISO_MEDIA_BOXES = {b"ftyp"}
QUICKTIME_BOXES = {b"ftyp", b"moov", b"mdat", b"wide", b"free", b"skip"}
EBML_MAGIC = bytes.fromhex("1a45dfa3")  # WebM (Matroska)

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

    ext = _extension(file.name)
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError({
            "attachment": "This file type isn't allowed. Send an image, video (MP4, MOV, WebM), PDF, TXT, CSV, "
            "DOCX, XLSX or ZIP file."
        })

    if ext in VIDEO_EXTENSIONS:
        if file.size > MAX_VIDEO_BYTES:
            raise ValidationError({"attachment": "Video is larger than 50 MB."})
    elif file.size > MAX_ATTACHMENT_BYTES:
        raise ValidationError({"attachment": "File is larger than 10 MB."})

    if ext in VIDEO_EXTENSIONS:
        head = _read_head(file, 8)
        if ext == "webm":
            valid = head.startswith(EBML_MAGIC)
        else:
            valid = len(head) == 8 and head[4:8] in (QUICKTIME_BOXES if ext == "mov" else ISO_MEDIA_BOXES)
        if not valid:
            raise ValidationError({"attachment": f"This file isn't a valid .{ext} video."})
    elif ext in IMAGE_EXTENSIONS:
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


Kind = ChatThread.Kind
Role = ChatMessage.Role


def _send_to_groups(*events):
    """group_send each (group, message) pair; a no-op without a channel layer."""
    channel_layer = get_channel_layer()
    if not channel_layer:
        return
    for group, message in events:
        async_to_sync(channel_layer.group_send)(group, message)


# ── Real-time fan-out ────────────────────────────────────────────────────────
# Each signed-in user has one socket, ws/me/, in the group user_<id>; events of a
# thread go to the user groups of its members (the client, and the seller of a direct
# thread). Staff still follow support threads through guest_admin_watch, and the
# per-thread ws/chat/<id>/ sockets (group chat_<id>) keep their old frames until the
# dashboard and the admin inbox move to ws/me/.

TYPING_INTERVAL_SECONDS = 3   # a typing client repeats {"type": "typing", "is_typing": true} this often
TYPING_TTL_SECONDS = 6        # and a receiver drops the indicator after this long without one
SUPPORT_PRESENCE_GROUP = "support_presence"  # every member's ws/me/: hears when the team comes online


def user_group(user_id):
    return f"user_{user_id}"


def thread_member_ids(thread):
    """The users a thread belongs to (staff aside): the client, and a direct thread's seller."""
    return [thread.client_id] + ([thread.seller_id] if thread.kind == Kind.DIRECT else [])


def _to_members(thread, event, exclude=None):
    """(group, message) pairs carrying `event` to the members' ws/me/ sockets."""
    return [
        (user_group(uid), {"type": "chat_event", "event": event})
        for uid in thread_member_ids(thread)
        if uid != exclude
    ]


def send_typing(thread, user, is_typing):
    """
    `user` is typing in `thread` (or stopped). Over ws/me/ the frame carries
    `expires_in`: a typing client repeats the event every TYPING_INTERVAL_SECONDS, so
    a receiver that hears nothing for TYPING_TTL_SECONDS clears the indicator even if
    the "stopped" event never comes. Staff type only where they may write: support
    threads, and a direct conversation that Dr Python Support has joined.
    """
    if user.is_staff and thread.kind != Kind.SUPPORT and not support_has_joined(thread):
        return
    sender = {"is_staff": user.is_staff, "sender_id": user.pk}
    events = [(f"chat_{thread.pk}", {"type": "chat_event", "event": {"type": "typing", "is_typing": is_typing, **sender}})]
    events += _to_members(
        thread,
        {"type": "typing", "thread_id": thread.pk, "is_typing": is_typing, "expires_in": TYPING_TTL_SECONDS, **sender},
        exclude=user.pk,
    )
    if thread.kind == Kind.SUPPORT and not user.is_staff:
        events.append((
            "guest_admin_watch",
            {"type": "guest_event", "event": {"type": "client_typing", "client_id": user.pk, "is_typing": is_typing}},
        ))
    _send_to_groups(*events)


DRAFT_MAX_CHARS = 2000  # a live draft is cut to this length before it reaches staff


def send_draft(thread, user, text):
    """
    Forward a member's unsent text in their own support thread to the staff inbox
    (`ws/guest-watch/`) as {"type": "client_draft", "thread_id", "client_id", "text"};
    an empty text clears it. Owner decision (phase 8b): only support threads, never a
    client↔seller conversation, and never to the thread's own group or the member's
    other tabs. Drafts are not stored. Returns whether it was sent.
    """
    if user.is_staff or thread.kind != Kind.SUPPORT or thread.client_id != user.pk:
        return False
    text = text[:DRAFT_MAX_CHARS] if isinstance(text, str) else ""
    _send_to_groups((
        "guest_admin_watch",
        {
            "type": "guest_event",
            "event": {"type": "client_draft", "thread_id": thread.pk, "client_id": user.pk, "text": text},
        },
    ))
    return True


def direct_partner_ids(user):
    """Everyone `user` has a client↔seller conversation with, on either side."""
    rows = ChatThread.objects.filter(Q(client=user) | Q(seller=user), kind=Kind.DIRECT).values_list(
        "client_id", "seller_id"
    )
    return {seller_id if client_id == user.pk else client_id for client_id, seller_id in rows}


def announce_presence(user, online=None, team_online=None):
    """
    Tell others that `user` came online or went offline (`online` True / False; None
    means no change), and, for staff, that the team as a whole did (`team_online`).
    Called only when presence.connect/disconnect report a change, so one tab of
    several closing says nothing.
    - a member: the staff inbox, and the ws/me/ of everyone they have a direct
      conversation with ({"type": "presence", "user_id", "status"});
    - the team: every member's ws/me/ ({"type": "presence", "scope": "support", "status"}).
    """
    status = {True: "online", False: "offline"}
    events = []
    if online is not None and not user.is_staff:
        events.append((
            "guest_admin_watch",
            {"type": "guest_event", "event": {"type": "client_presence", "client_id": user.pk, "status": status[online]}},
        ))
        event = {"type": "presence", "user_id": user.pk, "status": status[online]}
        events += [(user_group(uid), {"type": "chat_event", "event": event}) for uid in direct_partner_ids(user)]
    if team_online is not None:
        events.append((
            SUPPORT_PRESENCE_GROUP,
            {"type": "chat_event", "event": {"type": "presence", "scope": "support", "status": status[team_online]}},
        ))
    _send_to_groups(*events)


def _broadcast(thread, serialized):
    """
    Send a saved message to the thread's WebSocket groups. Support messages also go to
    the staff inbox. A direct (client and seller) conversation goes there only while a
    support request on it is open, as `direct_message`: staff follow it live then.
    """
    events = [(f"chat_{thread.pk}", {"type": "chat_message", "message": serialized})]
    # The sender's own user group too: their other tabs show the message.
    events += _to_members(thread, {"type": "message", "thread_id": thread.pk, "message": serialized})
    if thread.kind == Kind.SUPPORT:
        events.append((
            "guest_admin_watch",
            {
                "type": "guest_event",
                "event": {"type": "client_message", "client_id": thread.client_id, "message": serialized},
            },
        ))
    elif open_support_request(thread) is not None:
        events.append((
            "guest_admin_watch",
            {"type": "guest_event", "event": {"type": "direct_message", "thread_id": thread.pk, "message": serialized}},
        ))
    _send_to_groups(*events)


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


def create_chat_message(thread, sender, text, attachment=None, reply_to=None, role=None):
    """
    Validate, save and broadcast a message in `thread` from `sender` (None for a
    system notice), optionally replying to an earlier message (`reply_to`, a message
    id in the same thread). `role` is the capacity it is sent in; left out, it comes
    from the sender and thread (models.default_sender_role).
    The caller is responsible for making sure `sender` may write to `thread`
    (post_message does this). Returns the serialized message, its file link signed
    for the sender.
    """
    text = _clean_text(text)
    validate_chat_attachment(attachment)
    if not text and not attachment:
        raise ValidationError({"detail": "Cannot send an empty message."})
    original = _resolve_reply_to(thread, reply_to)

    message = ChatMessage.objects.create(
        thread=thread, sender=sender, sender_role=role or "", text=text, attachment=attachment, reply_to=original
    )
    thread.save()  # touch updated_at so the thread floats to the top

    # Shared by every recipient, so it carries no file link: each socket consumer
    # signs one for its own user. The sender's copy (the REST reply) is signed here.
    serialized = ChatMessageSerializer(message).data
    _broadcast(thread, serialized)
    return sign_message_payload(serialized, sender.pk) if sender else serialized


# ── Threads and who may use them ─────────────────────────────────────────────

def support_thread_for(user, create=False):
    """The user's support thread with the team, or None. Only sending (or create=True) makes one."""
    if create:
        try:
            with transaction.atomic():
                return ChatThread.objects.get_or_create(client=user, kind=Kind.SUPPORT)[0]
        except IntegrityError:  # created by a parallel request
            pass
    return ChatThread.objects.filter(client=user, kind=Kind.SUPPORT).first()


def is_seller(user):
    return hasattr(user, "seller_profile")


def can_view_thread(user, thread):
    """Staff read every thread; a member reads their support thread and their direct ones."""
    if user.is_staff:
        return True
    if thread.kind == Kind.SUPPORT:
        return thread.client_id == user.pk
    return user.pk in (thread.client_id, thread.seller_id)


def member_threads(user, role):
    """
    The threads `user` may open in dashboard mode `role` ("client" or "seller"): their
    support thread, plus the direct threads where they are the client or the seller.
    """
    side = Q(kind=Kind.DIRECT, client=user) if role == Role.CLIENT else Q(kind=Kind.DIRECT, seller=user)
    return ChatThread.objects.filter(Q(kind=Kind.SUPPORT, client=user) | side)


def sending_role(user, thread, requested_role=None):
    """
    The role `user` writes in `thread`, or PermissionDenied / NotFound:
    - staff write in support threads, and in a direct thread only while Dr Python
      Support has joined it (a support request with status "joined");
    - in a direct thread the client writes as client and the seller as seller, so a
      seller can only answer a conversation that a client started;
    - in their support thread a member writes in their dashboard mode (`requested_role`),
      and "seller" needs a seller profile.
    """
    if user.is_staff:
        if thread.kind != Kind.SUPPORT and not support_has_joined(thread):
            raise PermissionDenied("Staff can read this conversation but not reply in it. Join it first when support is requested.")
        return Role.STAFF
    if not can_view_thread(user, thread):
        raise NotFound("Conversation not found.")
    if thread.kind == Kind.DIRECT:
        return Role.CLIENT if user.pk == thread.client_id else Role.SELLER
    if requested_role == Role.SELLER:
        if not is_seller(user):
            raise PermissionDenied("Only sellers can write as a seller.")
        return Role.SELLER
    if requested_role == Role.CLIENT:
        return Role.CLIENT
    return None  # unknown mode: models.default_sender_role decides


def post_message(thread, user, text, attachment=None, reply_to=None, role=None):
    """
    Every message a person sends goes through here (REST and the socket): check that
    `user` may write in `thread`, save, broadcast, and notify the other side of a
    direct conversation. `role` is the dashboard mode for a support thread.
    """
    sending_as = sending_role(user, thread, role)
    message = create_chat_message(thread, user, text, attachment, reply_to, role=sending_as)
    if thread.kind == Kind.DIRECT:
        _notify_other_side(thread, user, message)
    return message


def _notify_other_side(thread, sender, message):
    from apps.notifications import services as notifications

    if sender.is_staff:
        recipients = [(thread.client, notifications.Role.BUYER), (thread.seller, notifications.Role.SELLER)]
        name = SUPPORT_NAME
    elif sender.pk == thread.client_id:
        recipients, name = [(thread.seller, notifications.Role.SELLER)], display_name(sender)
    else:
        recipients, name = [(thread.client, notifications.Role.BUYER)], seller_display_name(sender)
    for recipient, notice_role in recipients:
        notifications.chat_message(thread, recipient, notice_role, name, message.get("text"))


# ── Client and seller conversations ──────────────────────────────────────────

def display_name(user):
    """How one party appears to the other: "Sarah K.", or the username without a first name."""
    first = (user.first_name or "").strip()
    last = (user.last_name or "").strip()
    if first:
        return f"{first} {last[0].upper()}." if last else first
    return user.username


def seller_display_name(user):
    profile = getattr(user, "seller_profile", None)
    return (getattr(profile, "display_name", "") or "").strip() or display_name(user)


def find_seller_profile(ref):
    """A seller profile by its SLR- id or its public slug, or NotFound."""
    from apps.users.models import SellerProfile

    ref = str(ref or "").strip()
    profiles = SellerProfile.objects.select_related("user")
    profile = profiles.filter(pk=ref).first() if ref.upper().startswith("SLR-") else None
    if profile is None and ref:
        profile = profiles.filter(slug=ref).first()
    if profile is None:
        raise NotFound("Seller not found.")
    return profile


def direct_thread(client_user, seller_user):
    return ChatThread.objects.filter(kind=Kind.DIRECT, client=client_user, seller=seller_user).first()


def contactable_seller(client_user, ref):
    """
    The seller profile `client_user` may message, or NotFound / ValidationError. A client
    may write to a seller whose profile is public, to the seller of one of their projects,
    or to one they already have a conversation with. Nobody can message themselves.
    """
    from apps.projects.models import Project
    from apps.users.models import SellerProfile

    profile = find_seller_profile(ref)
    seller_user = profile.user
    if seller_user is None:
        raise NotFound("Seller not found.")
    if seller_user.pk == client_user.pk:
        raise ValidationError({"detail": "You can't message yourself."})
    if (
        SellerProfile.objects.public().filter(pk=profile.pk).exists()
        or Project.objects.filter(client__user=client_user, assigned_to=seller_user).exists()
        or direct_thread(client_user, seller_user) is not None
    ):
        return profile
    raise NotFound("Seller not found.")


def start_direct_message(client_user, seller_ref, text, attachment=None, reply_to=None):
    """
    A client writes to a seller: the conversation is created with the first message, so
    a failed message leaves no empty thread behind. Only clients reach this; sellers have
    no way to open a conversation. Returns (thread, serialized message).
    """
    from apps.users.models import ClientProfile

    if client_user.is_staff:
        raise PermissionDenied("Staff can't message sellers from here.")
    seller_user = contactable_seller(client_user, seller_ref).user
    with transaction.atomic():
        # Writing as a client: an account with only a seller profile gets a client profile.
        ClientProfile.objects.get_or_create(user=client_user)
        thread = direct_thread(client_user, seller_user)
        if thread is None:
            try:
                with transaction.atomic():
                    thread = ChatThread.objects.create(kind=Kind.DIRECT, client=client_user, seller=seller_user)
            except IntegrityError:  # the client's other tab started it a moment ago
                thread = direct_thread(client_user, seller_user)
        message = post_message(thread, client_user, text, attachment, reply_to)
    return thread, message


# ── Asking Dr Python Support to join a client↔seller conversation ────────────
# Either party asks (optionally saying why); staff see it in the inbox's Direct tab,
# join, write as "Dr Python Support", and mark it resolved, which makes them read-only
# again. Every step leaves a system notice in the conversation, so both parties see it.

SUPPORT_NAME = "Dr Python Support"
SupportStatus = SupportJoinRequest.Status


def open_support_request(thread):
    """The pending or joined support request on a direct `thread`, or None."""
    if thread.kind != Kind.DIRECT:
        return None
    return (
        SupportJoinRequest.objects.select_related("requested_by", "joined_by")
        .filter(thread=thread, status__in=SupportJoinRequest.OPEN_STATUSES)
        .first()
    )


def support_has_joined(thread):
    """Whether staff may write in a direct `thread` right now."""
    return (
        thread.kind == Kind.DIRECT
        and SupportJoinRequest.objects.filter(thread=thread, status=SupportStatus.JOINED).exists()
    )


def support_request_data(request):
    """The `support` block of a direct thread for members and staff, or None."""
    if request is None:
        return None
    side = Role.CLIENT if request.requested_by_id == request.thread.client_id else Role.SELLER
    return {
        "id": request.pk,
        "status": request.status,
        "requested_by_id": request.requested_by_id,
        "requested_by_role": side,
        "reason": request.reason,
        "created_at": request.created_at.isoformat(),
        "joined_at": request.joined_at.isoformat() if request.joined_at else None,
        "joined_by_name": (request.joined_by.get_full_name().strip() or request.joined_by.username)
        if request.joined_by_id
        else None,
    }


def _party_name(thread, user):
    return seller_display_name(user) if user.pk == thread.seller_id else display_name(user)


def _support_changed(thread, request, notice):
    """Post the system notice (it reaches both parties and, while open, the inbox) and tell the inbox."""
    create_chat_message(thread, None, notice, role=Role.SYSTEM)
    _send_to_groups((
        "guest_admin_watch",
        {
            "type": "guest_event",
            "event": {"type": "direct_support", "thread_id": thread.pk, "support": support_request_data(request)},
        },
    ))


def _direct_thread_locked(thread):
    """Re-read a direct thread under a row lock, so two clicks can't race each other."""
    if thread.kind != Kind.DIRECT:
        raise ValidationError({"detail": "Support can only be asked to join a conversation between a client and a seller."})
    return ChatThread.objects.select_for_update().get(pk=thread.pk)


def request_support(thread, user, reason=""):
    """
    The client or the seller of a direct `thread` asks Dr Python Support to join.
    `reason` is optional (up to 500 characters). Refused while a request is already open.
    """
    if user.is_staff or user.pk not in (thread.client_id, thread.seller_id):
        raise NotFound("Conversation not found.")
    reason = (reason if isinstance(reason, str) else "").strip()
    if len(reason) > SupportJoinRequest.MAX_REASON_LENGTH:
        raise ValidationError({"reason": f"Keep the reason under {SupportJoinRequest.MAX_REASON_LENGTH} characters."})
    with transaction.atomic():
        thread = _direct_thread_locked(thread)
        if open_support_request(thread) is not None:
            raise ValidationError({"detail": "Support has already been asked to join this conversation."})
        try:
            with transaction.atomic():
                request = SupportJoinRequest.objects.create(thread=thread, requested_by=user, reason=reason)
        except IntegrityError:
            raise ValidationError({"detail": "Support has already been asked to join this conversation."})
        _support_changed(thread, request, f"{_party_name(thread, user)} asked {SUPPORT_NAME} to join this conversation.")
    return request


def cancel_support_request(thread, user):
    """Whoever asked withdraws a request that staff haven't joined yet."""
    with transaction.atomic():
        thread = _direct_thread_locked(thread)
        request = open_support_request(thread)
        if request is None or request.status != SupportStatus.PENDING:
            raise ValidationError({"detail": "There is no pending support request to cancel."})
        if request.requested_by_id != user.pk:
            raise PermissionDenied("Only the person who asked for support can cancel the request.")
        request.status = SupportStatus.CANCELLED
        request.closed_at = timezone.now()
        request.save(update_fields=["status", "closed_at"])
        _support_changed(thread, request, f"{_party_name(thread, user)} cancelled the request for {SUPPORT_NAME}.")
    return request


def staff_join(thread, staff):
    """Staff join a conversation whose support request is pending; they may write in it from now on."""
    if not staff.is_staff:
        raise PermissionDenied("Only staff can join a conversation.")
    with transaction.atomic():
        thread = _direct_thread_locked(thread)
        request = open_support_request(thread)
        if request is None or request.status != SupportStatus.PENDING:
            raise ValidationError({"detail": "Nobody has asked support to join this conversation."})
        request.status = SupportStatus.JOINED
        request.joined_by = staff
        request.joined_at = timezone.now()
        request.save(update_fields=["status", "joined_by", "joined_at"])
        _support_changed(thread, request, f"{SUPPORT_NAME} joined the conversation.")
    logger.info("Staff user %s joined direct conversation %s", staff.pk, thread.pk)
    return request


def staff_resolve(thread, staff):
    """
    Staff close the open request: a joined one when the issue is settled (they are
    read-only again), or a pending one they won't take up (dismissed).
    """
    if not staff.is_staff:
        raise PermissionDenied("Only staff can resolve a support request.")
    with transaction.atomic():
        thread = _direct_thread_locked(thread)
        request = open_support_request(thread)
        if request is None:
            raise ValidationError({"detail": "This conversation has no open support request."})
        was_joined = request.status == SupportStatus.JOINED
        request.status = SupportStatus.RESOLVED
        request.closed_at = timezone.now()
        if request.joined_by_id is None:
            request.joined_by = staff
        request.save(update_fields=["status", "closed_at", "joined_by"])
        # The request is closed now, so this notice reaches the inbox through the
        # direct_support event rather than as a live direct_message.
        notice = (
            f"{SUPPORT_NAME} marked this as resolved and left the conversation."
            if was_joined
            else f"{SUPPORT_NAME} closed the request without joining. Either of you can ask again."
        )
        _support_changed(thread, request, notice)
    logger.info("Staff user %s resolved support on direct conversation %s", staff.pk, thread.pk)
    return request


# ── Read state ───────────────────────────────────────────────────────────────

def unread_for(user, thread):
    """Q for the messages in `thread` that `user` hasn't read: the other side's messages."""
    if thread.kind == Kind.SUPPORT:
        roles = MEMBER_ROLES if user.is_staff else TEAM_ROLES
        return Q(thread=thread, is_read=False, sender_role__in=roles)
    # Direct: the other party's messages and Dr Python Support's (after it joined).
    roles = (Role.SELLER, Role.STAFF) if user.pk == thread.client_id else (Role.CLIENT, Role.STAFF)
    return Q(thread=thread, is_read=False, sender_role__in=roles)


def mark_thread_read(thread, user):
    """
    `user` has seen `thread`: mark the other side's messages read, tell the thread (and,
    for a support thread, the staff inbox) when anything changed, and clear the
    conversation's message notices.
    Staff only mark support threads: reading a direct conversation is not taking part.
    Returns how many messages changed.
    """
    if user.is_staff and thread.kind != Kind.SUPPORT:
        return 0
    count = ChatMessage.objects.filter(unread_for(user, thread)).update(is_read=True)
    if not user.is_staff:
        from apps.notifications import services as notifications

        notifications.chat_read(thread, user)
    if not count:
        return 0  # nothing changed: no receipt to send
    events = [(
        f"chat_{thread.pk}",
        {"type": "chat_event", "event": {"type": "read_receipt", "reader_id": user.pk, "is_staff": user.is_staff}},
    )]
    events += _to_members(
        thread, {"type": "read", "thread_id": thread.pk, "reader_id": user.pk, "is_staff": user.is_staff}
    )
    if thread.kind == Kind.SUPPORT:
        events.append((
            "guest_admin_watch",
            {
                "type": "guest_event",
                "event": {"type": "client_read_receipt", "client_id": thread.client_id, "is_staff": user.is_staff},
            },
        ))
    _send_to_groups(*events)
    return count


def staff_online():
    """Whether any staff member has a chat socket open (see presence.py)."""
    return presence.staff_online()


def create_client_message(user, text, attachment=None, reply_to=None, role=None):
    """A member writes to the team in their support thread (created on demand)."""
    return post_message(support_thread_for(user, create=True), user, text, attachment, reply_to, role)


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
WS_TYPING_PER_MINUTE = 60          # typing events, per user (the heartbeat sends about 20)
WS_DRAFT_PER_MINUTE = 90           # live support drafts, per user (the client sends at most 1 per 600 ms)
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
