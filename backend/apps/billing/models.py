from django.db import models, transaction
from django.utils import timezone

from apps.projects.models import Project


class Proposal(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SENT = "sent", "Sent"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="proposals")
    title = models.CharField(max_length=200)
    body_md = models.TextField(blank=True, default="")
    # Optional monetary amount suggested by seller (stored in cents)
    amount_cents = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    sent_at = models.DateTimeField(null=True, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:  # pragma: no cover
        return f"{self.project_id} - {self.title}"


class Invoice(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SENT = "sent", "Sent"
        PAID = "paid", "Paid"
        VOID = "void", "Void"

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="invoices")
    number = models.CharField(max_length=32, unique=True, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    currency = models.CharField(max_length=8, default="usd")
    amount_total_cents = models.PositiveIntegerField(default=0)
    due_date = models.DateField(null=True, blank=True)
    issued_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")

    # Provider fields for Stripe (or other)
    provider = models.CharField(max_length=32, blank=True, default="")
    provider_id = models.CharField(max_length=128, blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:  # pragma: no cover
        return self.number or f"Invoice {self.pk}"

    @staticmethod
    def _next_number() -> str:
        prefix = "INV-"
        last = (
            Invoice.objects.filter(number__startswith=prefix)
            .order_by("-number")
            .values_list("number", flat=True)
            .first()
        )
        last_seq = 0
        if last:
            try:
                last_seq = int(last.split("-")[-1])
            except Exception:
                last_seq = 0
        return f"{prefix}{last_seq + 1:04d}"

    def ensure_number(self) -> None:
        if self.number:
            return
        # Use a transaction to avoid duplicate numbers in concurrent creates.
        with transaction.atomic():
            # Re-check inside transaction.
            if self.number:
                return
            self.number = self._next_number()

    def recalculate_totals(self) -> None:
        total = 0
        for item in self.items.all():
            total += int(item.amount_cents)
        self.amount_total_cents = max(0, total)
        self.save(update_fields=["amount_total_cents", "updated_at"])

    def save(self, *args, **kwargs):
        if self.pk:
            original = Invoice.objects.filter(pk=self.pk).first()
            if original and original.status == self.Status.PAID and self.status != self.Status.PAID:
                self.provider = ""
                self.provider_id = ""
                if "update_fields" in kwargs and kwargs["update_fields"] is not None:
                    fields = set(kwargs["update_fields"])
                    fields.add("provider")
                    fields.add("provider_id")
                    kwargs["update_fields"] = list(fields)
                self.payments.filter(status__in=["succeeded", "pending"]).update(status="failed")
        super().save(*args, **kwargs)



class InvoiceItem(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="items")
    description = models.CharField(max_length=255)
    quantity = models.PositiveIntegerField(default=1)
    unit_amount_cents = models.PositiveIntegerField(default=0)
    amount_cents = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        self.amount_cents = int(self.quantity) * int(self.unit_amount_cents)
        super().save(*args, **kwargs)
        self.invoice.recalculate_totals()

    def delete(self, *args, **kwargs):
        invoice = self.invoice
        super().delete(*args, **kwargs)
        invoice.recalculate_totals()


class Payment(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SUCCEEDED = "succeeded", "Succeeded"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"

    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="payments")
    amount_cents = models.PositiveIntegerField()
    currency = models.CharField(max_length=8, default="usd")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)

    provider = models.CharField(max_length=32, blank=True, default="")
    provider_id = models.CharField(max_length=128, blank=True, default="")
    raw_event = models.JSONField(blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
