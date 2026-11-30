from rest_framework import serializers
from .models import Lead


class LeadSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lead
        fields = [
            "id", "client_name", "client_email", "title",
            "description", "estimated_budget", "status", "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class LeadStatusUpdateSerializer(serializers.ModelSerializer):
    """Lightweight serializer used by admins to triage a lead."""

    class Meta:
        model = Lead
        fields = ["status"]
