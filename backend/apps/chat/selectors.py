"""
Read-side queries for chat: conversation summaries for list views and paged
message history. Summaries are annotations (subqueries), so a list costs a
fixed number of queries however many rows it has.
"""
from django.db.models import Count, IntegerField, OuterRef, Subquery
from django.db.models.functions import Coalesce
from rest_framework.exceptions import ValidationError

from .models import ChatMessage, ChatThread, GuestChatMessage

ATTACHMENT_ONLY_TEXT = "Sent an attachment"

MAX_PAGE_SIZE = 100


def chat_summary_annotations(user_field):
    """
    Annotations describing the chat thread of the user in `user_field` (a field on
    the annotated model holding a user id, e.g. "user_id" on a profile or
    "client_id" on a thread). Read them back with `chat_summary`.
    """
    user = OuterRef(user_field)
    messages = ChatMessage.objects.filter(thread__client_id=user).order_by("-created_at", "-id")
    unread = (
        ChatMessage.objects.filter(thread__client_id=user, is_read=False, sender__is_staff=False)
        .order_by()
        .values("thread__client_id")
        .annotate(n=Count("id"))
        .values("n")
    )
    return {
        "chat_thread_pk": Subquery(ChatThread.objects.filter(client_id=user).values("id")[:1]),
        "chat_unread": Coalesce(Subquery(unread, output_field=IntegerField()), 0),
        "chat_last_text": Subquery(messages.values("text")[:1]),
        "chat_last_at": Subquery(messages.values("created_at")[:1]),
        "chat_last_from_staff": Subquery(messages.values("sender__is_staff")[:1]),
        "chat_last_is_read": Subquery(messages.values("is_read")[:1]),
    }


def chat_summary(obj):
    """
    (thread_id, unread_count, last_message) from `chat_summary_annotations`, or
    None if `obj` wasn't annotated (single-object views fall back to queries).
    """
    if not hasattr(obj, "chat_thread_pk"):
        return None
    last = None
    if obj.chat_last_at is not None:
        last = {
            "text": obj.chat_last_text or ATTACHMENT_ONLY_TEXT,
            "timestamp": obj.chat_last_at.isoformat(),
            "from_client": not obj.chat_last_from_staff,
            "is_read": obj.chat_last_is_read,
        }
    return obj.chat_thread_pk, obj.chat_unread, last


def guest_summary_annotations():
    """Unread count and last message for each GuestChatSession, as annotations."""
    session = OuterRef("pk")
    messages = GuestChatMessage.objects.filter(session_id=session).order_by("-created_at", "-id")
    unread = (
        GuestChatMessage.objects.filter(session_id=session, is_read=False, from_guest=True)
        .order_by()
        .values("session_id")
        .annotate(n=Count("id"))
        .values("n")
    )
    return {
        "guest_unread": Coalesce(Subquery(unread, output_field=IntegerField()), 0),
        "guest_last_id": Subquery(messages.values("id")[:1]),
        "guest_last_text": Subquery(messages.values("text")[:1]),
        "guest_last_at": Subquery(messages.values("created_at")[:1]),
        "guest_last_from_guest": Subquery(messages.values("from_guest")[:1]),
        "guest_last_is_read": Subquery(messages.values("is_read")[:1]),
    }


def parse_page_params(query_params):
    """
    `?limit=<1..100>&before=<message id>` for paged history. Returns
    (limit, before), or None when no limit was asked for (the whole history).
    """
    raw_limit = query_params.get("limit")
    if raw_limit in (None, ""):
        return None
    try:
        limit = int(raw_limit)
        before = query_params.get("before")
        before = int(before) if before not in (None, "") else None
    except (TypeError, ValueError):
        raise ValidationError({"detail": "limit and before must be whole numbers."})
    if not 1 <= limit <= MAX_PAGE_SIZE:
        raise ValidationError({"detail": f"limit must be between 1 and {MAX_PAGE_SIZE}."})
    return limit, before


def message_page(queryset, limit, before=None):
    """
    The newest `limit` messages of `queryset` (older than message id `before`, if
    given), oldest first, and whether older ones remain. Ids grow with time, so
    the id is the cursor.
    """
    if before is not None:
        queryset = queryset.filter(id__lt=before)
    rows = list(queryset.order_by("-id")[: limit + 1])
    has_more = len(rows) > limit
    rows = rows[:limit]
    rows.reverse()
    return rows, has_more
