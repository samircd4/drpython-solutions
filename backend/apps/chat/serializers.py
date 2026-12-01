from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import ChatThread, ChatMessage, GuestChatSession, GuestChatMessage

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

    def get_unread_count(self, obj):
        # Count unread messages sent by the client
        return obj.messages.filter(is_read=False, sender__is_staff=False).count()

    def get_last_message(self, obj):
        last_msg = obj.messages.last()
        if last_msg:
            return {
                'text': last_msg.text or "Sent an attachment",
                'timestamp': last_msg.created_at,
                'from_client': not last_msg.sender.is_staff,
                'is_read': last_msg.is_read
            }
        return None


class GuestChatMessageSerializer(serializers.ModelSerializer):
    timestamp = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = GuestChatMessage
        fields = ['id', 'text', 'from_guest', 'is_read', 'timestamp']


class GuestChatSessionSerializer(serializers.ModelSerializer):
    messages = GuestChatMessageSerializer(many=True, read_only=True)
    unread_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = GuestChatSession
        fields = ['id', 'name', 'email', 'page_url', 'is_online', 'created_at', 'updated_at', 'unread_count', 'last_message', 'messages']

    def get_unread_count(self, obj):
        return obj.messages.filter(is_read=False, from_guest=True).count()

    def get_last_message(self, obj):
        last = obj.messages.last()
        if last:
            return {'text': last.text, 'timestamp': last.created_at, 'from_guest': last.from_guest, 'is_read': last.is_read}
        return None