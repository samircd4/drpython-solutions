import uuid
from django.db import models
from django.conf import settings

class ChatThread(models.Model):
    """
    One conversation. Two kinds:

    - support: a member (client and/or seller) and the Dr Python team. One per user,
      shared by both dashboard modes; each message records the mode it was sent in.
      `client` is the member, `seller` is empty.
    - direct: one client and one seller. One per pair. Only the client can start it
      (apps.chat.services.start_direct_message); the seller can only reply. Staff
      can read it, and write in it only after joining when either side asked for
      support (SupportJoinRequest).
    """

    class Kind(models.TextChoices):
        SUPPORT = "support", "Support"
        DIRECT = "direct", "Client and seller"

    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.SUPPORT)
    client = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_threads",
        help_text="Support: the member. Direct: the client.",
    )
    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="seller_chat_threads",
        help_text="Direct conversations only: the seller.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        constraints = [
            models.UniqueConstraint(
                fields=["client"], condition=models.Q(kind="support"), name="chat_one_support_thread_per_user"
            ),
            models.UniqueConstraint(
                fields=["client", "seller"], condition=models.Q(kind="direct"), name="chat_one_direct_thread_per_pair"
            ),
            models.CheckConstraint(
                condition=models.Q(kind="support", seller__isnull=True)
                | (models.Q(kind="direct", seller__isnull=False) & ~models.Q(seller=models.F("client"))),
                name="chat_thread_kind_matches_seller",
            ),
        ]

    def __str__(self):
        if self.kind == self.Kind.DIRECT:
            return f"Chat between {self.client.username} and {self.seller.username}"
        return f"Support chat with {self.client.username}"


class ChatMessage(models.Model):
    """
    An individual text block or file sent inside a distinct chat thread.
    """
    thread = models.ForeignKey(
        ChatThread,
        on_delete=models.CASCADE,
        related_name="messages"
    )
    class Role(models.TextChoices):
        CLIENT = "client", "Client"
        SELLER = "seller", "Seller"
        STAFF = "staff", "Staff"
        SYSTEM = "system", "System"

    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="sent_messages",
        help_text="Empty for system notices.",
    )
    sender_role = models.CharField(
        max_length=10,
        choices=Role.choices,
        blank=True,
        default="",
        help_text="The capacity the message was sent in. Filled from the sender and thread when left blank.",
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
            # Unread counts: a thread's unread messages from one side
            models.Index(fields=['thread', 'is_read', 'sender_role'], name='chat_msg_unread_idx'),
        ]

    def save(self, *args, **kwargs):
        if not self.sender_role:
            self.sender_role = default_sender_role(self.thread, self.sender)
        super().save(*args, **kwargs)

    def __str__(self):
        who = self.sender.username if self.sender_id else "system"
        return f"Msg from {who} at {self.created_at}"


class SupportJoinRequest(models.Model):
    """
    The client or the seller of a direct conversation asked Dr Python Support to join it.

    pending → joined (staff clicked Join and may now write in the conversation) → resolved
    (staff are read-only again). A pending request can be cancelled by whoever made it.
    Only one request per conversation is open (pending or joined) at a time; closed ones
    stay as the history. Logic: apps.chat.services (request_support and friends).
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CANCELLED = "cancelled", "Cancelled"
        JOINED = "joined", "Joined"
        RESOLVED = "resolved", "Resolved"

    OPEN_STATUSES = (Status.PENDING, Status.JOINED)
    MAX_REASON_LENGTH = 500

    thread = models.ForeignKey(ChatThread, on_delete=models.CASCADE, related_name="support_requests")
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="chat_support_requests"
    )
    reason = models.TextField(blank=True, default="", max_length=MAX_REASON_LENGTH)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    joined_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="chat_support_joins",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    joined_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["thread"],
                condition=models.Q(status__in=["pending", "joined"]),
                name="chat_one_open_support_request_per_thread",
            ),
        ]

    def __str__(self):
        return f"Support request on thread {self.thread_id} ({self.status})"


# Which side of a conversation each role is on. In a support thread the member side is the
# client or seller and the team side is staff and system notices; in a direct thread the
# client and the seller are the two sides.
MEMBER_ROLES = (ChatMessage.Role.CLIENT, ChatMessage.Role.SELLER)
TEAM_ROLES = (ChatMessage.Role.STAFF, ChatMessage.Role.SYSTEM)


def default_sender_role(thread, sender):
    """
    The role for a message whose caller didn't say: system without a sender, staff for
    staff, the sender's side in a direct thread. In a support thread a seller-only
    account is a seller and anyone else a client; callers that know the dashboard mode
    pass the role explicitly (apps.chat.services.post_message).
    """
    Role = ChatMessage.Role
    if sender is None:
        return Role.SYSTEM
    if sender.is_staff:
        return Role.STAFF
    if thread.kind == ChatThread.Kind.DIRECT:
        return Role.SELLER if sender.pk == thread.seller_id else Role.CLIENT
    if hasattr(sender, "seller_profile") and not hasattr(sender, "client_profile"):
        return Role.SELLER
    return Role.CLIENT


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