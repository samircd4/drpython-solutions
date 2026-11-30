from django.contrib import admin

from .models import Invoice, InvoiceItem, Payment, Proposal


@admin.register(Proposal)
class ProposalAdmin(admin.ModelAdmin):
    list_display = ("id", "project", "title", "status", "sent_at", "accepted_at", "created_at")
    list_filter = ("status", "created_at")
    search_fields = ("title", "body_md", "project__id", "project__title")
    ordering = ("-created_at",)


class InvoiceItemInline(admin.TabularInline):
    model = InvoiceItem
    extra = 0


class PaymentInline(admin.TabularInline):
    model = Payment
    extra = 0
    readonly_fields = ("created_at",)


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ("id", "number", "project", "status", "currency", "amount_total_cents", "issued_at", "paid_at", "created_at")
    list_filter = ("status", "currency", "created_at")
    search_fields = ("number", "project__id", "project__title", "notes", "provider_id")
    ordering = ("-created_at",)
    inlines = (InvoiceItemInline, PaymentInline)


@admin.register(InvoiceItem)
class InvoiceItemAdmin(admin.ModelAdmin):
    list_display = ("id", "invoice", "description", "quantity", "unit_amount_cents", "amount_cents", "created_at")
    list_filter = ("created_at",)
    search_fields = ("description", "invoice__number", "invoice__project__id", "invoice__project__title")
    ordering = ("-created_at",)


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("id", "invoice", "status", "currency", "amount_cents", "provider", "provider_id", "created_at")
    list_filter = ("status", "currency", "provider", "created_at")
    search_fields = ("invoice__number", "invoice__project__id", "provider_id")
    ordering = ("-created_at",)
    readonly_fields = ("created_at",)

