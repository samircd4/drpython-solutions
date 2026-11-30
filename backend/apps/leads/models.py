from django.db import models
from apps.utils import generate_custom_id

class Lead(models.Model):
    STATUS_CHOICES = [
        ("New", "New"),
        ("Reviewed", "Reviewed"),
        ("Contacted", "Contacted"),
        ("Quote Sent", "Quote Sent"),
        ("Converted", "Converted"),
        ("Declined", "Declined"),
    ]

    id = models.CharField(max_length=20, primary_key=True, editable=False)
    client_name = models.CharField(max_length=255)
    client_email = models.EmailField()
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    estimated_budget = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default="New")
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.id:
            self.id = generate_custom_id(Lead, "LDR-", 4)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.id} - {self.title} ({self.client_name})"
