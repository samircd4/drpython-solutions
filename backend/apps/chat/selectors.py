"""
Read-side queries for chat: conversation summaries for list views and paged
message history. Summaries are annotations (subqueries), so a list costs a
fixed number of queries however many rows it has.
"""
from django.db.models import Count, Exists, IntegerField, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from rest_framework.exceptions import ValidationError

from .models import MEMBER_ROLES, ChatMessage, ChatThread, GuestChatMessage

ATTACHMENT_ONLY_TEXT = "Sent an attachment"

MAX_PAGE_SIZE = 100


def chat_summary_annotations(user_field):
    """
    Annotations describing the support thread of the user in `user_field` (a field on
    the annotated model holding a user id, e.g. "user_id" on a profile or
    "client_id" on a thread). Read them back with `chat_summary`. Unread means the
    member's messages that staff haven't read.
    """
    user = OuterRef(user_field)
    support = {"thread__client_id": user, "thread__kind": ChatThread.Kind.SUPPORT}
    messages = ChatMessage.objects.filter(**support).order_by("-created_at", "-id")
    unread = (
        ChatMessage.objects.filter(**support, is_read=False, sender_role__in=MEMBER_ROLES)
        .order_by()
        .values("thread__client_id")
        .annotate(n=Count("id"))
        .values("n")
    )
    return {
        "chat_thread_pk": Subquery(
            ChatThread.objects.filter(client_id=user, kind=ChatThread.Kind.SUPPORT).values("id")[:1]
        ),
        "chat_unread": Coalesce(Subquery(unread, output_field=IntegerField()), 0),
        "chat_last_text": Subquery(messages.values("text")[:1]),
        "chat_last_at": Subquery(messages.values("created_at")[:1]),
        "chat_last_role": Subquery(messages.values("sender_role")[:1]),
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
            "from_client": obj.chat_last_role in MEMBER_ROLES,
            "sender_role": obj.chat_last_role,
            "is_read": obj.chat_last_is_read,
        }
    return obj.chat_thread_pk, obj.chat_unread, last


def member_thread_annotations(user):
    """
    For a member's list of threads: whether a thread has any message, how many of the
    other side's messages `user` hasn't read, and the last message. Unread is worked out
    per kind: in a support thread the team's messages, in a direct thread the other
    party's and Dr Python Support's (system notices never count).
    """
    thread = OuterRef("pk")
    messages = ChatMessage.objects.filter(thread_id=thread).order_by("-created_at", "-id")
    unread_q = Q(thread_id=thread, is_read=False) & (
        Q(thread__kind=ChatThread.Kind.SUPPORT, sender_role__in=("staff", "system"))
        # Direct: the other party's and Dr Python Support's messages; system notices
        # (support requested / joined / resolved) never count, as in services.unread_for.
        | Q(thread__kind=ChatThread.Kind.DIRECT, sender_role__in=("client", "seller", "staff")) & ~Q(sender_id=user.pk)
    )
    unread = (
        ChatMessage.objects.filter(unread_q)
        .order_by()
        .values("thread_id")
        .annotate(n=Count("id"))
        .values("n")
    )
    return {
        "has_messages": Exists(ChatMessage.objects.filter(thread_id=thread)),
        "unread_n": Coalesce(Subquery(unread, output_field=IntegerField()), 0),
        "last_text": Subquery(messages.values("text")[:1]),
        "last_at": Subquery(messages.values("created_at")[:1]),
        "last_role": Subquery(messages.values("sender_role")[:1]),
        "last_sender_id": Subquery(messages.values("sender_id")[:1]),
        "last_is_read": Subquery(messages.values("is_read")[:1]),
    }


def member_last_message(obj, user):
    """The last-message block of a thread annotated with `member_thread_annotations`."""
    if obj.last_at is None:
        return None
    return {
        "text": obj.last_text or ATTACHMENT_ONLY_TEXT,
        "timestamp": obj.last_at.isoformat(),
        "sender_role": obj.last_role,
        "from_me": obj.last_sender_id == user.pk,
        "is_read": obj.last_is_read,
    }


def direct_threads_for_staff():
    """
    Every client↔seller conversation that has a message, newest activity first, for the
    staff's view. Annotated with the message count and the last message; the client, the
    seller and their profiles come in the same query, the open support request in one more.
    """
    from .serializers import open_support_prefetch

    thread = OuterRef("pk")
    messages = ChatMessage.objects.filter(thread_id=thread).order_by("-created_at", "-id")
    count = (
        ChatMessage.objects.filter(thread_id=thread)
        .order_by()
        .values("thread_id")
        .annotate(n=Count("id"))
        .values("n")
    )
    return (
        ChatThread.objects.filter(kind=ChatThread.Kind.DIRECT)
        .filter(Exists(ChatMessage.objects.filter(thread_id=thread)))
        .select_related("client", "client__client_profile", "seller", "seller__seller_profile")
        .prefetch_related(open_support_prefetch())
        .annotate(
            message_n=Coalesce(Subquery(count, output_field=IntegerField()), 0),
            last_text=Subquery(messages.values("text")[:1]),
            last_at=Subquery(messages.values("created_at")[:1]),
            last_role=Subquery(messages.values("sender_role")[:1]),
        )
        .order_by("-last_at", "-id")
    )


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


# ── Stats for the chat info card ─────────────────────────────────────────────
# Each block is two aggregate queries (projects, paid invoices). Money is integer
# cents from paid invoices; "active" means an open project (active or on hold).

def _valid_timezone(name):
    """`name` if it is a real IANA timezone, else None (the frontend then shows a dash)."""
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

    if not name:
        return None
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return None
    return name


def _project_counts(projects):
    from apps.projects.services import OPEN_STATUSES

    return projects.aggregate(
        total=Count("id"),
        active=Count("id", filter=Q(status__in=OPEN_STATUSES)),
        completed=Count("id", filter=Q(status="completed")),
    )


def _paid_cents(invoices):
    return invoices.filter(status="paid").aggregate(total=Sum("amount_total_cents"))["total"] or 0


def client_block(user):
    """The user as a buyer: their projects with us and what they have paid. None without a client profile."""
    from apps.billing.models import Invoice
    from apps.projects.models import Project
    from apps.users.models import ClientProfile

    profile = ClientProfile.objects.filter(user=user).first()
    if profile is None:
        return None
    counts = _project_counts(Project.objects.filter(client=profile))
    return {
        "id": profile.pk,
        "projects_created": counts["total"],
        "projects_completed": counts["completed"],
        "active_orders": counts["active"],
        "total_spent_cents": _paid_cents(Invoice.objects.filter(project__client=profile)),
        "timezone": _valid_timezone(profile.timezone),
        "country": profile.country or None,
    }


def seller_block(user):
    """The user as a seller: projects assigned to them and what they have earned. None without a seller profile."""
    from apps.billing.models import Invoice
    from apps.projects.models import Project
    from apps.users.models import SellerProfile

    profile = SellerProfile.objects.filter(user=user).first()
    if profile is None:
        return None
    counts = _project_counts(Project.objects.filter(assigned_to=user))
    return {
        "id": profile.pk,
        "projects_completed": counts["completed"],
        "active_orders": counts["active"],
        "earnings_cents": _paid_cents(Invoice.objects.filter(project__assigned_to=user)),
        "timezone": _valid_timezone(profile.timezone),
    }


def peer_stats(user):
    """What staff see beside a client's or seller's conversation."""
    return {
        "user_id": user.pk,
        "name": user.get_full_name().strip() or user.username,
        "email": user.email or None,
        "joined_at": user.date_joined.isoformat(),
        "client": client_block(user),
        "seller": seller_block(user),
    }


def team_stats(user):
    """What a client or seller sees beside their conversation with the team: their own totals with us."""
    from django.conf import settings

    return {
        "team_timezone": _valid_timezone(getattr(settings, "SUPPORT_TIMEZONE", "UTC")) or "UTC",
        "client": client_block(user),
        "seller": seller_block(user),
    }


def _order_row(project):
    return {
        "id": project.pk,
        "title": project.title,
        "status": project.status,
        "value": str(project.value),
        "paid_amount": str(project.paid_amount),
        "deadline": project.deadline.isoformat() if project.deadline else None,
    }


def member_peer(thread, role):
    """
    What a client or seller sees beside a direct conversation: the other side's profile, and
    the orders between exactly these two users (the thread's client buying from its seller),
    split into open and past. `role` is the viewer's side ("client" or "seller").
    """
    from apps.projects.models import Project
    from apps.projects.services import OPEN_STATUSES
    from apps.users.models import ClientProfile, SellerProfile

    from .serializers import sender_data
    from .services import seller_display_name

    if role == "client":
        peer = thread.seller
        profile = SellerProfile.objects.filter(user=peer).first()
        is_public = profile is not None and SellerProfile.objects.public().filter(pk=profile.pk).exists()
        card = {
            "role": "seller",
            "name": seller_display_name(peer),
            "country": None,
            "timezone": _valid_timezone(profile.timezone) if profile else None,
            "seller": {
                "id": profile.pk,
                "slug": profile.slug if is_public else None,
                "headline": profile.title_headline or None,
                "level": profile.seller_level or None,
                "rating": round(profile.rating, 1),
                "reviews_count": profile.reviews_count,
            } if profile else None,
        }
    else:
        peer = thread.client
        profile = ClientProfile.objects.filter(user=peer).first()
        card = {
            "role": "client",
            "name": sender_data(peer)["name"],
            "country": (profile.country or None) if profile else None,
            "timezone": _valid_timezone(profile.timezone) if profile else None,
            "seller": None,
        }

    projects = list(
        Project.objects.filter(client__user=thread.client, assigned_to=thread.seller).order_by("-created_at")
    )
    return {
        **card,
        "user_id": peer.pk,
        "avatar": sender_data(peer)["avatar"],
        "joined_at": peer.date_joined.isoformat(),
        "orders": {
            "active": [_order_row(p) for p in projects if p.status in OPEN_STATUSES],
            "past": [_order_row(p) for p in projects if p.status not in OPEN_STATUSES],
        },
    }