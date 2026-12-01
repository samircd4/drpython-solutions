from django.db import transaction
from django.contrib.auth import get_user_model
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.permissions import IsStaffUser
from apps.users.models import ClientProfile
from apps.projects.models import Project, ActivityLog
from .models import Lead
from .serializers import LeadSerializer, LeadStatusUpdateSerializer

User = get_user_model()


# ─── Public ──────────────────────────────────────────────────────────────────

class PublicLeadCreateView(generics.CreateAPIView):
    """POST /public/leads/  — open endpoint for the 'Start a Project' form."""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'public_lead'
    queryset = Lead.objects.all()
    serializer_class = LeadSerializer


# ─── Admin ───────────────────────────────────────────────────────────────────

class AdminLeadListView(generics.ListAPIView):
    """GET /admin/leads/  — list all leads newest-first."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = LeadSerializer
    queryset = Lead.objects.all().order_by("-created_at")
    filterset_fields = ["status"]
    search_fields = ["client_name", "client_email", "title"]


class AdminLeadDetailView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /admin/leads/<id>/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    queryset = Lead.objects.all()
    lookup_field = "id"

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return LeadStatusUpdateSerializer
        return LeadSerializer


class AdminLeadConvertView(APIView):
    """
    POST /admin/leads/<id>/convert/

    Converts a Lead into a ClientProfile + Project.
    Optionally creates a new user account for the client if one with
    that email does not already exist.

    Expected JSON body (all optional):
    {
        "username": "john_doe",      # used only if creating new user
        "company_name": "Acme Inc",
        "project_title": "Custom App",
        "project_value": 5000,
        "project_deadline": "2025-12-31"
    }
    """
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    @transaction.atomic
    def post(self, request, id):
        try:
            lead = Lead.objects.get(id=id)
        except Lead.DoesNotExist:
            return Response({"detail": "Lead not found."}, status=status.HTTP_404_NOT_FOUND)

        if lead.status == "Converted":
            return Response({"detail": "Lead is already converted."}, status=status.HTTP_400_BAD_REQUEST)

        data = request.data

        # ── 1. Get or create user ────────────────────────────────────────────
        user, user_created = User.objects.get_or_create(
            email=lead.client_email,
            defaults={
                "username": data.get("username") or lead.client_email.split("@")[0],
                "first_name": lead.client_name.split(" ")[0] if lead.client_name else "",
                "last_name": " ".join(lead.client_name.split(" ")[1:]) if lead.client_name else "",
            },
        )

        # ── 2. Get or create client profile ──────────────────────────────────
        client_profile, _ = ClientProfile.objects.get_or_create(
            user=user,
            defaults={"company_name": data.get("company_name", "")},
        )

        # ── 3. Create Project ─────────────────────────────────────────────────
        project = Project.objects.create(
            client=client_profile,
            title=data.get("project_title") or lead.title,
            description=lead.description,
            value=data.get("project_value", 0),
            deadline=data.get("project_deadline") or None,
            stage="Analysis",
            priority="Medium",
        )

        # ── 4. Mark lead as converted ─────────────────────────────────────────
        lead.status = "Converted"
        lead.save()

        # ── 5. Log the activity ───────────────────────────────────────────────
        ActivityLog.objects.create(
            project=project,
            action_text=f"Project created from lead {lead.id} — {lead.title}.",
        )

        return Response(
            {
                "detail": "Lead successfully converted.",
                "client_id": client_profile.id,
                "project_id": project.id,
                "user_created": user_created,
            },
            status=status.HTTP_201_CREATED,
        )