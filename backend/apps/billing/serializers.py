from rest_framework import serializers

from .models import Proposal, Invoice, InvoiceItem, Payment
from apps.projects.models import Project


class ProposalSerializer(serializers.ModelSerializer):
    project_title = serializers.CharField(source="project.title", read_only=True)
    client_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Proposal
        fields = [
            "id",
            "project",
            "project_title",
            "client_name",
            "amount_cents",
            "title",
            "body_md",
            "status",
            "sent_at",
            "accepted_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["project", "created_at", "updated_at"]

    def get_client_name(self, obj):
        if obj.project and obj.project.client:
            return obj.project.client.company_name or obj.project.client.user.get_full_name() or obj.project.client.user.username
        return "N/A"


class InvoiceItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceItem
        fields = [
            "id",
            "invoice",
            "description",
            "quantity",
            "unit_amount_cents",
            "amount_cents",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["invoice", "amount_cents", "created_at", "updated_at"]


class InvoiceSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(many=True, read_only=True)
    project_title = serializers.CharField(source="project.title", read_only=True)
    client_name = serializers.SerializerMethodField(read_only=True)
    project = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        required=False,
        allow_null=True
    )

    class Meta:
        model = Invoice
        fields = [
            "id",
            "project",
            "project_title",
            "client_name",
            "number",
            "status",
            "currency",
            "amount_total_cents",
            "due_date",
            "issued_at",
            "paid_at",
            "notes",
            "provider",
            "provider_id",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["number", "amount_total_cents", "created_at", "updated_at"]

    def get_client_name(self, obj):
        if obj.project and obj.project.client:
            return obj.project.client.company_name or obj.project.client.user.get_full_name() or obj.project.client.user.username
        return "N/A"

    def create(self, validated_data):
        invoice = Invoice(**validated_data)
        invoice.ensure_number()
        invoice.save()
        return invoice


class PaymentSerializer(serializers.ModelSerializer):
    invoice_number = serializers.CharField(source="invoice.number", read_only=True)
    project_title = serializers.CharField(source="invoice.project.title", read_only=True)
    client_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Payment
        fields = [
            "id",
            "invoice",
            "invoice_number",
            "project_title",
            "client_name",
            "amount_cents",
            "currency",
            "status",
            "provider",
            "provider_id",
            "raw_event",
            "created_at",
        ]
        read_only_fields = ["created_at"]

    def get_client_name(self, obj):
        if obj.invoice and obj.invoice.project and obj.invoice.project.client:
            return obj.invoice.project.client.company_name or obj.invoice.project.client.user.get_full_name() or obj.invoice.project.client.user.username
        return "N/A"


# ─── Seller edits (risk R18) ────────────────────────────────────────────────
# An assigned seller may only change the wording, budget and dates of their own documents.
# Status, payment fields, totals and the project stay server-controlled, so a seller can't
# mark an invoice paid, accept their own proposal or move a document to another project.


class SellerProposalUpdateSerializer(ProposalSerializer):
    class Meta(ProposalSerializer.Meta):
        read_only_fields = [f for f in ProposalSerializer.Meta.fields if f not in ("title", "body_md", "amount_cents")]


class SellerInvoiceUpdateSerializer(InvoiceSerializer):
    project = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta(InvoiceSerializer.Meta):
        read_only_fields = [f for f in InvoiceSerializer.Meta.fields if f not in ("due_date", "notes")]


class SellerInvoiceItemSerializer(InvoiceItemSerializer):
    """Description, quantity and unit price in cents; the line amount and invoice total are computed."""

    class Meta(InvoiceItemSerializer.Meta):
        extra_kwargs = {
            "description": {"required": True, "allow_blank": False},
            "unit_amount_cents": {"required": True},
        }
