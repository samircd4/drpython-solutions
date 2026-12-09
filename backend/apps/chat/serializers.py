from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import MEMBER_ROLES, ChatThread, ChatMessage, GuestChatSession, GuestChatMessage
from .media import signed_attachment_url
from .selectors import ATTACHMENT_ONLY_TEXT, chat_summary, member_last_message

User = get_user_model()

class ChatUserSerializer(serializers.ModelSerializer):
    """Minimal client profile breakdown for layout listing rows."""
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email']


REPLY_PREVIEW_LENGTH = 140

# Querysets serialized with ChatMessageSerializer should select these, or every
# message costs extra queries for its sender and quoted message.
MESSAGE_RELATED = ('sender', 'reply_to', 'reply_to__sender')


SYSTEM_SENDER = {'id': None, 'name': 'Dr Python', 'avatar': None}


def sender_data(user):
    """Who sent a message, for the avatar beside it. System notices have no sender."""
    if user is None:
        return dict(SYSTEM_SENDER)
    name = user.get_full_name().strip() or user.username
    return {'id': user.pk, 'name': name, 'avatar': user.avatar.url if user.avatar else None}


def attachment_filename(attachment):
    return attachment.name.rsplit('/', 1)[-1] if attachment else None


class ChatMessageSerializer(serializers.ModelSerializer):
    """
    A chat message. `attachment` is a file link signed for the viewer in
    context["viewer_id"]; without one (a socket broadcast, shared by every recipient)
    it is None, and the consumer signs it per user (apps.chat.media). The raw
    /media/ path is never exposed.
    """
    from_client = serializers.SerializerMethodField()
    attachment = serializers.SerializerMethodField()
    timestamp = serializers.DateTimeField(source='created_at', read_only=True)
    attachment_name = serializers.SerializerMethodField()
    attachment_size = serializers.SerializerMethodField()
    sender = serializers.SerializerMethodField()
    reply_to = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
        fields = [
            'id', 'text', 'attachment', 'attachment_name', 'attachment_size',
            'is_read', 'timestamp', 'from_client', 'sender', 'sender_role', 'reply_to',
        ]

    def get_sender(self, obj):
        return sender_data(obj.sender)

    def get_reply_to(self, obj):
        """A short preview of the quoted message, or None (no reply, or the original was deleted)."""
        original = obj.reply_to
        if original is None:
            return None
        return {
            'id': original.id,
            'text': (original.text or '')[:REPLY_PREVIEW_LENGTH],
            'attachment_name': attachment_filename(original.attachment),
            'from_client': original.sender_role in MEMBER_ROLES,
            'sender_role': original.sender_role,
            'sender_name': sender_data(original.sender)['name'],
        }

    def get_attachment(self, obj):
        viewer_id = self.context.get('viewer_id')
        if not obj.attachment or viewer_id is None:
            return None
        return signed_attachment_url(obj.pk, viewer_id)

    def get_attachment_name(self, obj):
        return attachment_filename(obj.attachment)

    def get_attachment_size(self, obj):
        if not obj.attachment:
            return None
        try:
            return obj.attachment.size
        except (OSError, ValueError):
            return None  # file missing from storage

    def get_from_client(self, obj):
        # From the member side (client or seller) rather than the team (staff or a system
        # notice). Kept for the support UIs; direct conversations compare sender.id.
        return obj.sender_role in MEMBER_ROLES


class ChatThreadSerializer(serializers.ModelSerializer):
    client = ChatUserSerializer(read_only=True)
    unread_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = ChatThread
        fields = ['id', 'client', 'unread_count', 'last_message', 'updated_at']

    # Lists annotate these (selectors.chat_summary_annotations); a lone thread queries.
    def get_unread_count(self, obj):
        summary = chat_summary(obj)
        if summary is not None:
            return summary[1]
        return obj.messages.filter(is_read=False, sender_role__in=MEMBER_ROLES).count()

    def get_last_message(self, obj):
        summary = chat_summary(obj)
        if summary is not None:
            return summary[2]
        return thread_last_message(obj)


def thread_last_message(thread):
    """The last-message summary of one thread, queried directly."""
    last = thread.messages.order_by('-created_at', '-id').first()
    if not last:
        return None
    return {
        'text': last.text or ATTACHMENT_ONLY_TEXT,
        'timestamp': last.created_at.isoformat(),
        'from_client': last.sender_role in MEMBER_ROLES,
        'sender_role': last.sender_role,
        'is_read': last.is_read,
    }


def _avatar(user):
    return user.avatar.url if user is not None and user.avatar else None


def open_support_prefetch():
    """Prefetch for thread lists: each thread's open support request as `open_support` (a list)."""
    from django.db.models import Prefetch
    from .models import SupportJoinRequest

    return Prefetch(
        'support_requests',
        queryset=SupportJoinRequest.objects.filter(status__in=SupportJoinRequest.OPEN_STATUSES).select_related(
            'requested_by', 'joined_by', 'thread'
        ),
        to_attr='open_support',
    )


def thread_support(obj):
    """The open support request of a direct thread as data (see services.support_request_data), or None."""
    from .services import open_support_request, support_request_data

    if obj.kind != ChatThread.Kind.DIRECT:
        return None
    rows = getattr(obj, 'open_support', None)
    if rows is None:  # not prefetched (a single thread): query it
        return support_request_data(open_support_request(obj))
    return support_request_data(rows[0] if rows else None)


class MemberThreadSerializer(serializers.ModelSerializer):
    """
    A direct conversation in a client's or seller's list. `other` is the person on the
    other side: the seller for a client, the client for a seller. Expects
    selectors.member_thread_annotations(viewer) and context["user"] = the viewer.
    """
    other = serializers.SerializerMethodField()
    unread_count = serializers.IntegerField(source='unread_n', read_only=True)
    last_message = serializers.SerializerMethodField()
    support = serializers.SerializerMethodField()

    class Meta:
        model = ChatThread
        fields = ['id', 'kind', 'other', 'unread_count', 'last_message', 'support', 'updated_at']

    def get_support(self, obj):
        # The reason is for Dr Python Support and whoever asked, not the other party.
        support = thread_support(obj)
        if support and support['requested_by_id'] != self.context['user'].pk:
            support['reason'] = ''
        return support

    def get_other(self, obj):
        from .services import display_name, seller_display_name

        viewer = self.context['user']
        if viewer.pk == obj.client_id:
            seller = obj.seller
            profile = getattr(seller, 'seller_profile', None)
            # The view annotates seller_public, so the slug (a link to the profile) shows only while it is live.
            is_public = bool(profile and getattr(obj, 'seller_public', False))
            return {
                'user_id': seller.pk,
                'role': 'seller',
                'name': seller_display_name(seller),
                'avatar': _avatar(seller),
                'seller_id': profile.pk if profile else None,
                'seller_slug': profile.slug if is_public else None,
            }
        client = obj.client
        return {
            'user_id': client.pk,
            'role': 'client',
            'name': display_name(client),
            'avatar': _avatar(client),
            'seller_id': None,
            'seller_slug': None,
        }

    def get_last_message(self, obj):
        return member_last_message(obj, self.context['user'])


def _staff_party(user, role):
    """One side of a direct conversation as staff see it: full name, email and profile id."""
    profile = getattr(user, 'client_profile' if role == 'client' else 'seller_profile', None)
    name = user.get_full_name().strip() or user.username
    if role == 'seller' and profile is not None:
        name = (profile.display_name or '').strip() or name
    return {
        'user_id': user.pk,
        'name': name,
        'username': user.username,
        'email': user.email,
        'avatar': _avatar(user),
        'profile_id': profile.pk if profile is not None else None,
    }


class AdminDirectThreadSerializer(serializers.ModelSerializer):
    """
    A client↔seller conversation in the staff's read-only list.
    Expects selectors.direct_threads_for_staff() annotations.
    """
    client = serializers.SerializerMethodField()
    seller = serializers.SerializerMethodField()
    message_count = serializers.IntegerField(source='message_n', read_only=True)
    last_message = serializers.SerializerMethodField()
    support = serializers.SerializerMethodField()

    class Meta:
        model = ChatThread
        fields = ['id', 'client', 'seller', 'message_count', 'last_message', 'support', 'created_at', 'updated_at']

    def get_support(self, obj):
        return thread_support(obj)

    def get_client(self, obj):
        return _staff_party(obj.client, 'client')

    def get_seller(self, obj):
        return _staff_party(obj.seller, 'seller')

    def get_last_message(self, obj):
        if obj.last_at is None:
            return None
        return {
            'text': obj.last_text or ATTACHMENT_ONLY_TEXT,
            'timestamp': obj.last_at.isoformat(),
            'sender_role': obj.last_role,
        }


class GuestChatMessageSerializer(serializers.ModelSerializer):
    timestamp = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = GuestChatMessage
        fields = ['id', 'text', 'from_guest', 'is_read', 'timestamp']


class GuestChatSessionListSerializer(serializers.ModelSerializer):
    """
    A visitor session for the inbox list: summary only, no messages. Expects the
    queryset to carry selectors.guest_summary_annotations(); the open session's
    messages come from the detail endpoint.
    """
    unread_count = serializers.IntegerField(source='guest_unread', read_only=True)
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = GuestChatSession
        fields = ['id', 'name', 'email', 'page_url', 'timezone', 'country', 'is_online', 'created_at', 'updated_at', 'unread_count', 'last_message']

    def get_last_message(self, obj):
        if obj.guest_last_at is None:
            return None
        return {
            'id': obj.guest_last_id,
            'text': obj.guest_last_text,
            'timestamp': obj.guest_last_at.isoformat(),
            'from_guest': obj.guest_last_from_guest,
            'is_read': obj.guest_last_is_read,
        }


class GuestChatSessionSerializer(serializers.ModelSerializer):
    """One visitor session with its whole history (the detail endpoint)."""
    messages = GuestChatMessageSerializer(many=True, read_only=True)
    unread_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = GuestChatSession
        fields = ['id', 'name', 'email', 'page_url', 'timezone', 'country', 'is_online', 'created_at', 'updated_at', 'unread_count', 'last_message', 'messages']

    def get_unread_count(self, obj):
        return sum(1 for m in obj.messages.all() if m.from_guest and not m.is_read)

    def get_last_message(self, obj):
        messages = list(obj.messages.all())
        if not messages:
            return None
        last = messages[-1]
        return {
            'id': last.id,
            'text': last.text,
            'timestamp': last.created_at.isoformat(),
            'from_guest': last.from_guest,
            'is_read': last.is_read,
        }