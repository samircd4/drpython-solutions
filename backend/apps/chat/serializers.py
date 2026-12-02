from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import ChatThread, ChatMessage, GuestChatSession, GuestChatMessage
from .selectors import ATTACHMENT_ONLY_TEXT, chat_summary

User = get_user_model()

class ChatUserSerializer(serializers.ModelSerializer):
    """Minimal client profile breakdown for layout listing rows."""
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email']


class ChatMessageSerializer(serializers.ModelSerializer):
    from_client = serializers.SerializerMethodField()
    timestamp = serializers.DateTimeField(source='created_at', read_only=True)
    attachment_name = serializers.SerializerMethodField()
    attachment_size = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
        fields = [
            'id', 'text', 'attachment', 'attachment_name', 'attachment_size',
            'is_read', 'timestamp', 'from_client',
        ]

    def get_attachment_name(self, obj):
        if not obj.attachment:
            return None
        return obj.attachment.name.rsplit('/', 1)[-1]

    def get_attachment_size(self, obj):
        if not obj.attachment:
            return None
        try:
            return obj.attachment.size
        except (OSError, ValueError):
            return None  # file missing from storage

    def get_from_client(self, obj):
        # A message is from the client if the sender is NOT staff
        return not obj.sender.is_staff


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
        return obj.messages.filter(is_read=False, sender__is_staff=False).count()

    def get_last_message(self, obj):
        summary = chat_summary(obj)
        if summary is not None:
            return summary[2]
        return thread_last_message(obj)


def thread_last_message(thread):
    """The last-message summary of one thread, queried directly."""
    last = thread.messages.select_related('sender').order_by('-created_at', '-id').first()
    if not last:
        return None
    return {
        'text': last.text or ATTACHMENT_ONLY_TEXT,
        'timestamp': last.created_at.isoformat(),
        'from_client': not last.sender.is_staff,
        'is_read': last.is_read,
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
        fields = ['id', 'name', 'email', 'page_url', 'is_online', 'created_at', 'updated_at', 'unread_count', 'last_message']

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
        fields = ['id', 'name', 'email', 'page_url', 'is_online', 'created_at', 'updated_at', 'unread_count', 'last_message', 'messages']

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