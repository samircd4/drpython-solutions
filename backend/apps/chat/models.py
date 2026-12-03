import uuid
from django.db import models
from django.conf import settings

class ChatThread(models.Model):
    """
    Represents a unique conversation channel between a client and the platform staff.
    """
    client = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_thread",
        help_text="The client owner of this message channel thread."
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        return f"Chat Thread with {self.client.username}"


class ChatMessage(models.Model):
    """
    An individual text block or file sent inside a distinct chat thread.
    """
    thread = models.ForeignKey(
        ChatThread,
        on_delete=models.CASCADE,
        related_name="messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_messages"
    )
    text = models.TextField(blank=True, null=True)
    attachment = models.FileField(upload_to="chat_attachments/", blank=True, null=True)
    reply_to = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="replies",
        help_text="The earlier message in the same thread that this one answers.",
    )
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']
        indexes = [
            # Speeds up fetching historical logs ordered by timeline
            models.Index(fields=['thread', 'created_at']),
        ]

    def __str__(self):
        return f"Msg from {self.sender.username} at {self.created_at}"


# ── Guest / Public Chat ──────────────────────────────────────────────────────

class GuestChatSession(models.Model):
    """
    A browser session for an unauthenticated visitor on the public landing page.
    Identified by a UUID stored in the visitor's localStorage.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=120, blank=True, default="Guest")
    email = models.EmailField(blank=True, null=True)
    page_url = models.CharField(max_length=512, blank=True, null=True)
    timezone = models.CharField(
        max_length=64, blank=True, default="",
        help_text="IANA timezone reported by the visitor's browser, validated; empty if unknown.",
    )
    country = models.CharField(
        max_length=64, blank=True, default="",
        help_text="Country name the visitor's browser detected from its IP; empty if unknown.",
    )
    is_online = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        label = self.name or self.email or str(self.id)[:8]
        return f"Guest session: {label}"


class GuestChatMessage(models.Model):
    """
    A single message within a guest's public chat session.
    `from_guest=True` → visitor sent it; `False` → admin reply.
    """
    session = models.ForeignKey(
        GuestChatSession,
        on_delete=models.CASCADE,
        related_name="messages"
    )
    text = models.TextField()
    from_guest = models.BooleanField(default=True)  # False = admin reply
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        role = "Guest" if self.from_guest else "Admin"
        return f"[{role}] {self.text[:50]}"