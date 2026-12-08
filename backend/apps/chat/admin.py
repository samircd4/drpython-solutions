from django.contrib import admin
from .models import MEMBER_ROLES, ChatThread, ChatMessage, GuestChatSession, GuestChatMessage

class ChatMessageInline(admin.TabularInline):
    """
    Allows viewing and managing message history directly 
    inside the ChatThread detail panel view page.
    """
    model = ChatMessage
    extra = 0
    raw_id_fields = ('sender',)
    readonly_fields = ('created_at',)
    fields = ('sender', 'sender_role', 'text', 'attachment', 'is_read', 'created_at')
    ordering = ('created_at',)


@admin.register(ChatThread)
class ChatThreadAdmin(admin.ModelAdmin):
    list_display = ('id', 'kind', 'get_client_username', 'get_client_email', 'seller', 'created_at', 'updated_at', 'get_unread_count')
    list_filter = ('kind', 'created_at', 'updated_at')
    search_fields = ('client__username', 'client__email', 'client__first_name', 'client__last_name')
    raw_id_fields = ('client', 'seller')
    inlines = [ChatMessageInline]
    
    def get_queryset(self, request):
        """Pre-fetches relational elements to optimize page load speeds."""
        return super().get_queryset(request).select_related('client', 'seller')

    @admin.display(description='Client Username', ordering='client__username')
    def get_client_username(self, obj):
        return obj.client.username

    @admin.display(description='Client Email', ordering='client__email')
    def get_client_email(self, obj):
        return obj.client.email or "—"

    @admin.display(description='Unread by the team')
    def get_unread_count(self, obj):
        return obj.messages.filter(is_read=False, sender_role__in=MEMBER_ROLES).count()


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ('id', 'get_thread_client', 'get_sender_name', 'sender_role', 'text_preview', 'is_read', 'created_at')
    list_filter = ('is_read', 'created_at', 'sender_role')
    search_fields = ('text', 'thread__client__username', 'sender__username')
    raw_id_fields = ('thread', 'sender')
    ordering = ('-created_at',)

    def get_queryset(self, request):
        """Optimizes loading matrix items to avoid N+1 querying patterns."""
        return super().get_queryset(request).select_related('thread__client', 'sender')

    @admin.display(description='Chat With', ordering='thread__client__username')
    def get_thread_client(self, obj):
        return obj.thread.client.username

    @admin.display(description='Sender', ordering='sender__username')
    def get_sender_name(self, obj):
        name = obj.sender.username if obj.sender_id else "Dr Python"
        return f"{name} ({obj.get_sender_role_display() or 'unknown'})"

    @admin.display(description='Message Context')
    def text_preview(self, obj):
        if obj.text:
            return obj.text[:50] + "..." if len(obj.text) > 50 else obj.text
        if obj.attachment:
            return f"[File Attachment: {obj.attachment.name.split('/')[-1]}]"
        return "—"


# ── Guest Chat Admin ──────────────────────────────────────────────────────────

class GuestChatMessageInline(admin.TabularInline):
    model = GuestChatMessage
    extra = 0
    readonly_fields = ('created_at', 'from_guest')
    fields = ('text', 'from_guest', 'is_read', 'created_at')
    ordering = ('created_at',)


@admin.register(GuestChatSession)
class GuestChatSessionAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'email', 'is_online', 'page_url', 'get_unread_count', 'created_at', 'updated_at')
    list_filter = ('is_online', 'created_at')
    search_fields = ('name', 'email', 'page_url')
    readonly_fields = ('id', 'created_at', 'updated_at')
    inlines = [GuestChatMessageInline]

    @admin.display(description='Unread Messages')
    def get_unread_count(self, obj):
        return obj.messages.filter(is_read=False, from_guest=True).count()


@admin.register(GuestChatMessage)
class GuestChatMessageAdmin(admin.ModelAdmin):
    list_display = ('id', 'get_session_label', 'text_preview', 'from_guest', 'is_read', 'created_at')
    list_filter = ('from_guest', 'is_read', 'created_at')
    search_fields = ('text', 'session__name', 'session__email')
    ordering = ('-created_at',)

    @admin.display(description='Guest Session')
    def get_session_label(self, obj):
        return obj.session.name or obj.session.email or str(obj.session.id)[:8]

    @admin.display(description='Preview')
    def text_preview(self, obj):
        return obj.text[:60] + "..." if len(obj.text) > 60 else obj.text