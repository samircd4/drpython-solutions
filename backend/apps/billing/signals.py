from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.db.models import Sum
from decimal import Decimal
from apps.billing.models import Invoice
from apps.projects.models import Project
from apps.users.models import ClientProfile

def update_project_and_client_financials(project):
    if not project:
        return
        
    # Recalculate Project paid_amount
    paid_cents = project.invoices.filter(status="paid").aggregate(total=Sum("amount_total_cents"))["total"] or 0
    project.paid_amount = Decimal(paid_cents) / Decimal(100.0)
    project.save(update_fields=["paid_amount"])
    
    # Recalculate Client Profile lifetime_value
    client = project.client
    if client:
        total_client_paid_cents = Invoice.objects.filter(
            project__client=client, 
            status="paid"
        ).aggregate(total=Sum("amount_total_cents"))["total"] or 0
        client.lifetime_value = Decimal(total_client_paid_cents) / Decimal(100.0)
        client.save(update_fields=["lifetime_value"])

@receiver(post_save, sender=Invoice)
def handle_invoice_save(sender, instance, **kwargs):
    update_project_and_client_financials(instance.project)

@receiver(post_delete, sender=Invoice)
def handle_invoice_delete(sender, instance, **kwargs):
    update_project_and_client_financials(instance.project)
