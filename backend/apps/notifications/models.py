from django.conf import settings
from django.db import models


class Notification(models.Model):
    """An in-app notice for one user, shown in the dashboard of one role (buyer or seller)."""

    class Role(models.TextChoices):
        BUYER = "buyer", "Buyer"
        SELLER = "seller", "Seller"

    class Kind(models.TextChoices):
        INVOICE_SENT = "invoice_sent", "Invoice sent"
        INVOICE_PAID = "invoice_paid", "Invoice paid"
        PROPOSAL_SENT = "proposal_sent", "Proposal sent"
        PROPOSAL_RESPONDED = "proposal_responded", "Proposal answered"
        PROJECT_STATUS = "project_status", "Project status changed"
        MILESTONE_UPDATED = "milestone_updated", "Milestone completed"
        REVIEW_RECEIVED = "review_received", "Review received"
        CHAT_MESSAGE = "chat_message", "New message"

    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    role = models.CharField(max_length=10, choices=Role.choices)
    kind = models.CharField(max_length=32, choices=Kind.choices)
    title = models.CharField(max_length=200)
    body = models.CharField(max_length=500, blank=True, default="")
    link = models.CharField(max_length=300, blank=True, default="", help_text="Relative frontend path, e.g. /dashboard/billing")
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["recipient", "role", "read_at"], name="notif_recipient_unread")]

    def __str__(self):  # pragma: no cover
        return f"{self.recipient_id} [{self.role}] {self.title}"
