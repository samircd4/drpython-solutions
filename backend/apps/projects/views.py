from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.decorators import api_view
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.db.models import Sum, Count, Q
from rest_framework.parsers import MultiPartParser, FormParser

from apps.permissions import IsStaffUser, IsOwnerOrStaff
from apps.users.models import ClientProfile
from .models import Project, Milestone, ProjectFile, ActivityLog, ProjectReview
from .serializers import (
    ProjectListSerializer,
    AdminProjectListSerializer,
    ProjectDetailSerializer,
    ProjectAdminWriteSerializer,
    MilestoneSerializer,
    ProjectFileSerializer,
    ActivityLogSerializer,
    ProjectReviewSerializer,
    ClientProjectUpdateSerializer,
    ClientProjectRequestSerializer,
    AdminProjectApproveSerializer,
    ProjectDeclineSerializer,
)
from . import services


# ─── Admin Stats ─────────────────────────────────────────────────────────────

class AdminStatsView(APIView):
    """GET /admin/stats/  — aggregated dashboard stats."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request):
        import datetime
        from django.utils import timezone
        from apps.leads.models import Lead
        from apps.billing.models import Invoice

        # Same definition as the projects page summary: open = active or on hold.
        active_projects = Project.objects.filter(status__in=services.OPEN_STATUSES).count()
        total_clients = ClientProfile.objects.count()
        total_leads = Lead.objects.count()
        new_leads = Lead.objects.filter(status="New").count()

        # Last 6 months range (including current month)
        now = timezone.now()
        revenue_overview = []
        client_acquisition = []
        for i in range(5, -1, -1):
            year = now.year
            month = now.month - i
            while month <= 0:
                month += 12
                year -= 1
            
            start_date = datetime.datetime(year, month, 1, 0, 0, 0, tzinfo=datetime.timezone.utc)
            if month == 12:
                end_date = datetime.datetime(year + 1, 1, 1, 0, 0, 0, tzinfo=datetime.timezone.utc)
            else:
                end_date = datetime.datetime(year, month + 1, 1, 0, 0, 0, tzinfo=datetime.timezone.utc)
                
            # Monthly Revenue
            month_revenue = Invoice.objects.filter(
                status="paid",
                paid_at__gte=start_date,
                paid_at__lt=end_date
            ).aggregate(total=Sum("amount_total_cents"))["total"] or 0
            revenue_dollars = float(month_revenue) / 100.0
            
            # Monthly Client Acquisition
            month_clients = ClientProfile.objects.filter(
                joined_at__gte=start_date,
                joined_at__lt=end_date
            ).count()
            
            month_name = start_date.strftime("%b")
            revenue_overview.append({
                "name": month_name,
                "revenue": revenue_dollars
            })
            client_acquisition.append({
                "name": month_name,
                "clients": month_clients
            })

        # MRR is the current month's revenue (last item in the revenue_overview list)
        mrr = revenue_overview[-1]["revenue"]

        # Project status counts
        project_status_counts = Project.objects.values("status").annotate(count=Count("id"))
        status_mapping = {
            "needs_approval": "Needs approval",
            "completed": "Completed",
            "delivered": "Delivered",
            "active": "In Progress",
            "on_hold": "Pending",
            "cancelled": "Cancelled",
        }
        counts_dict = {status_mapping.get(item["status"], item["status"]): item["count"] for item in project_status_counts}

        project_status = []
        for ui_name in ["Needs approval", "In Progress", "Pending", "Delivered", "Completed", "Cancelled"]:
            project_status.append({
                "name": ui_name,
                "count": counts_dict.get(ui_name, 0)
            })

        # Map data client coordinates mapping
        COUNTRY_COORDINATES = {
            "United States": [-100.0, 40.0],
            "USA": [-100.0, 40.0],
            "United States of America": [-100.0, 40.0],
            "Canada": [-95.0, 60.0],
            "United Kingdom": [-2.0, 54.0],
            "UK": [-2.0, 54.0],
            "Germany": [10.45, 51.16],
            "Spain": [-3.7, 40.4],
            "Bangladesh": [90.77, 24.40],
            "United Arab Emirates": [54.37, 24.45],
            "UAE": [54.37, 24.45],
            "India": [78.96, 20.59],
            "Russia": [105.31, 61.52],
            "Australia": [133.77, -25.27],
            "Brazil": [-51.92, -14.23],
            "China": [104.19, 35.86],
            "Japan": [138.25, 36.20],
            "France": [2.21, 46.22],
            "Italy": [12.56, 41.87],
        }

        map_data = []
        for client in ClientProfile.objects.select_related("user").all():
            country = client.country or "United States"
            coords = COUNTRY_COORDINATES.get(country, COUNTRY_COORDINATES.get(country.strip(), [-100.0, 40.0]))
            
            projects_count = client.projects.count()
            invested_amount = float(client.projects.aggregate(total=Sum("paid_amount"))["total"] or 0)
            
            map_data.append({
                "id": str(client.id),
                "name": f"{client.user.first_name} {client.user.last_name}".strip() or client.user.username,
                "email": client.user.email,
                "avatar": client.user.get_avatar_url(),
                "country": country,
                "coordinates": coords,
                "projectsCount": projects_count,
                "investedAmount": invested_amount,
            })

        return Response({
            "active_projects": active_projects,
            "total_clients": total_clients,
            "total_leads": total_leads,
            "new_leads": new_leads,
            "mrr": mrr,
            "revenue_overview": revenue_overview,
            "project_status": project_status,
            "client_acquisition": client_acquisition,
            "map_data": map_data,
        })


class AdminActivityFeedView(generics.ListAPIView):
    """GET /admin/activity/  — global activity log, newest first."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ActivityLogSerializer
    queryset = ActivityLog.objects.select_related("project").all().order_by("-timestamp")


# ─── Admin Project Endpoints ─────────────────────────────────────────────────

class AdminProjectListCreateView(generics.ListCreateAPIView):
    """GET/POST /admin/projects/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    queryset = (
        Project.objects.select_related("client__user", "assigned_to", "service")
        .annotate(
            milestones_total=Count("milestones", distinct=True),
            milestones_done=Count("milestones", filter=Q(milestones__done=True), distinct=True),
        )
        .order_by("-created_at")
    )
    filterset_fields = ["stage", "priority", "status", "client", "assigned_to"]
    search_fields = ["title", "id", "client__company_name"]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ProjectAdminWriteSerializer
        return AdminProjectListSerializer

    def perform_create(self, serializer):
        project = serializer.save()
        ActivityLog.objects.create(
            project=project,
            action_text=f"Project '{project.title}' ({project.id}) created.",
        )


class AdminProjectDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /admin/projects/<id>/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    # Accept both JSON (status/stage updates) and multipart (portfolio_image uploads)
    parser_classes = [MultiPartParser, FormParser]
    queryset = Project.objects.select_related("client__user").prefetch_related(
        "milestones", "files", "activities", "tags"
    ).all()
    # ensure assigned_to is available for serializers
    queryset = queryset.select_related('assigned_to')
    lookup_field = "id"

    def get_parsers(self):
        from rest_framework.parsers import JSONParser
        # Always allow JSON and multipart so both status updates and file uploads work
        return [JSONParser(), MultiPartParser(), FormParser()]

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return ProjectAdminWriteSerializer
        return ProjectDetailSerializer

    def perform_update(self, serializer):
        # Staff can move any project anywhere; Complete ↔ completed stay in step; changes are logged.
        services.save_project_update(serializer, staff=True, actor=self.request.user)

    def perform_destroy(self, instance):
        ActivityLog.objects.create(
            project=None,
            action_text=f"Project '{instance.title}' ({instance.id}) deleted.",
        )
        instance.delete()


class AdminProjectApproveView(APIView):
    """POST /admin/projects/<id>/approve/ {assigned_to?} — needs_approval → active (a seller is required)."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, id):
        project = get_object_or_404(Project, id=id)
        serializer = AdminProjectApproveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        project = services.approve_project(project, request.user, assigned_to=serializer.validated_data.get("assigned_to"))
        return Response(ProjectDetailSerializer(project, context={"request": request}).data)


class AdminProjectDeclineView(APIView):
    """POST /admin/projects/<id>/decline/ {reason} — needs_approval → cancelled."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, id):
        project = get_object_or_404(Project, id=id)
        serializer = ProjectDeclineSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        project = services.decline_project(project, request.user, serializer.validated_data["reason"])
        return Response(ProjectDetailSerializer(project, context={"request": request}).data)


# ─── Admin Milestone Endpoints ────────────────────────────────────────────────

class AdminMilestoneCreateView(generics.CreateAPIView):
    """POST /admin/projects/<project_id>/milestones/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = MilestoneSerializer

    def perform_create(self, serializer):
        project = Project.objects.get(id=self.kwargs["project_id"])
        milestone = serializer.save(project=project)
        ActivityLog.objects.create(
            project=project,
            action_text=f"Milestone added: '{milestone.label}'.",
        )


class AdminMilestoneUpdateView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /admin/projects/<project_id>/milestones/<pk>/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = MilestoneSerializer

    def get_queryset(self):
        return Milestone.objects.filter(project__id=self.kwargs["project_id"])

    def perform_update(self, serializer):
        milestone = serializer.save()
        state = "complete" if milestone.done else "incomplete"
        ActivityLog.objects.create(
            project=milestone.project,
            action_text=f"Milestone '{milestone.label}' marked as {state}.",
        )

    def perform_destroy(self, instance):
        ActivityLog.objects.create(
            project=instance.project,
            action_text=f"Milestone deleted: '{instance.label}'.",
        )
        instance.delete()


# ─── Admin Note Endpoint ─────────────────────────────────────────────────────

class AdminProjectAddNoteView(APIView):
    """POST /admin/projects/<project_id>/notes/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id):
        project = get_object_or_404(Project, id=project_id)
        action_text = (request.data.get('action_text') or '').strip()
        if not action_text:
            return Response({'detail': 'Note text is required.'}, status=status.HTTP_400_BAD_REQUEST)
        log = ActivityLog.objects.create(project=project, action_text=f"{ActivityLog.NOTE_PREFIX} {action_text}")
        serializer = ActivityLogSerializer(log)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AdminProjectNoteDeleteView(generics.DestroyAPIView):
    """DELETE /admin/projects/<project_id>/notes/<pk>/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ActivityLogSerializer

    def get_queryset(self):
        return ActivityLog.objects.filter(project__id=self.kwargs["project_id"], action_text__startswith=ActivityLog.NOTE_PREFIX)


# ─── Admin File Upload Endpoint ───────────────────────────────────────────────

class AdminProjectFileCreateView(generics.CreateAPIView):
    """POST /admin/projects/<project_id>/files/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProjectFileSerializer
    parser_classes = [MultiPartParser, FormParser]

    def perform_create(self, serializer):
        project = Project.objects.get(id=self.kwargs["project_id"])
        file_obj = serializer.save(project=project)
        ActivityLog.objects.create(
            project=project,
            action_text=f"File '{file_obj.name}' uploaded.",
        )


class AdminProjectFileDeleteView(generics.DestroyAPIView):
    """DELETE /admin/projects/<project_id>/files/<pk>/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProjectFileSerializer

    def get_queryset(self):
        return ProjectFile.objects.filter(project__id=self.kwargs["project_id"])

    def perform_destroy(self, instance):
        project = instance.project
        name = instance.name
        try:
            instance.file.delete(save=False)
        except Exception:
            pass
        instance.delete()
        ActivityLog.objects.create(
            project=project,
            action_text=f"File '{name}' deleted.",
        )


# ─── Client-Facing Endpoints ─────────────────────────────────────────────────

class ClientProjectListView(generics.ListCreateAPIView):
    """GET /client/projects/ — only the current user's projects.

    POST {kind, description, budget?, timeline?} — a signed-in client's /start-project request. It
    becomes a project waiting for staff approval (guests still send a lead to /public/leads/).
    """
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProjectListSerializer
    throttle_scope = "project_request"

    def get_throttles(self):
        # Only the request is throttled; reading the list is not.
        if self.request.method == "POST":
            from rest_framework.throttling import ScopedRateThrottle
            return [ScopedRateThrottle()]
        return []

    def create(self, request, *args, **kwargs):
        if request.user.is_staff:
            return Response({"detail": "Staff create projects from the admin."}, status=status.HTTP_403_FORBIDDEN)
        serializer = ClientProjectRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        client, _ = ClientProfile.objects.get_or_create(user=request.user)
        project = services.create_client_project_request(client, **serializer.validated_data)
        return Response(ProjectDetailSerializer(project, context={"request": request}).data, status=status.HTTP_201_CREATED)

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return Project.objects.select_related("client__user", "assigned_to", "service").order_by("-created_at")
        try:
            client = user.client_profile
        except ClientProfile.DoesNotExist:
            return Project.objects.none()
        return Project.objects.filter(client=client).select_related("client__user", "assigned_to", "service").order_by("-created_at")


class ClientProjectDetailView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /client/projects/<id>/

    PATCH accepts {"status": "cancelled"}, or, while the project needs approval, the brief
    ({"description", "deadline"}). Value, stage, progress and the rest are staff-only (they used to go
    through the admin write serializer, so a client could reprice their own project).
    """
    permission_classes = [IsOwnerOrStaff]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    lookup_field = "id"
    http_method_names = ["get", "patch", "head", "options"]
    serializer_class = ProjectDetailSerializer

    def get_queryset(self):
        user = self.request.user
        queryset = Project.objects.select_related("client__user").prefetch_related(
            "milestones", "files", "activities", "tags"
        ).all()
        if not user.is_staff:
            try:
                client = user.client_profile
                queryset = queryset.filter(client=client)
            except ClientProfile.DoesNotExist:
                queryset = Project.objects.none()
        return queryset

    def update(self, request, *args, **kwargs):
        project = self.get_object()
        serializer = ClientProjectUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if "status" in data:
            services.cancel_project_by_client(project)
        else:
            services.update_brief_by_client(project, **data)
        return Response(ProjectDetailSerializer(project, context=self.get_serializer_context()).data)


class ClientProjectAcceptDeliveryView(APIView):
    """POST /client/projects/<project_id>/accept-delivery/ — the project's client: delivered → completed."""
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id):
        project = get_object_or_404(Project, id=project_id, client__user=request.user)
        project = services.accept_delivery(project, request.user)
        return Response(ProjectDetailSerializer(project, context={"request": request}).data)


class ClientProjectFileDetailView(generics.RetrieveAPIView):
    """GET /client/projects/<project_id>/files/<pk>/"""
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProjectFileSerializer

    def get_queryset(self):
        user = self.request.user
        project = Project.objects.get(id=self.kwargs["project_id"])
        if not user.is_staff:
            try:
                if project.client.user != user:
                    return ProjectFile.objects.none()
            except Exception:
                return ProjectFile.objects.none()
        return ProjectFile.objects.filter(project=project)


class ClientProjectReviewView(APIView):
    """GET/POST /client/projects/<project_id>/review/ — the project's own client, once it is completed."""
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get_project(self, request, project_id):
        # Owner-filtered: another user's project is a 404, not a 403, so IDs don't leak.
        return get_object_or_404(Project, id=project_id, client__user=request.user)

    def get(self, request, project_id):
        project = self.get_project(request, project_id)
        if not hasattr(project, 'review'):
            return Response({'detail': 'Not reviewed yet.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(ProjectReviewSerializer(project.review).data)

    def post(self, request, project_id):
        project = self.get_project(request, project_id)
        serializer = ProjectReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # completion_image_url is set by staff or the seller; whatever the client sends is ignored.
        review = services.submit_client_review(project, request.user, serializer.validated_data)
        return Response(ProjectReviewSerializer(review).data, status=status.HTTP_201_CREATED)


class AdminReviewListView(APIView):
    """
    GET /admin/reviews/
    Lists all client reviews across completed projects & services for admin management.
    """
    permission_classes = [IsAuthenticated, IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request):
        results = []

        # 1. Project Reviews
        proj_reviews = ProjectReview.objects.select_related(
            'project', 'project__client', 'project__client__user', 'project__service'
        ).order_by('-created_at')

        for r in proj_reviews:
            c_name = "Client"
            c_avatar = None
            if r.project and r.project.client:
                client_obj = r.project.client
                if client_obj.user:
                    c_name = client_obj.user.get_full_name() or client_obj.user.username or "Client"
                    if hasattr(client_obj.user, 'avatar') and client_obj.user.avatar:
                        c_avatar = request.build_absolute_uri(client_obj.user.avatar.url)
                if not c_avatar and hasattr(client_obj, 'avatar') and client_obj.avatar:
                    c_avatar = request.build_absolute_uri(client_obj.avatar.url)

            rev_img = None
            if r.project:
                if r.project.completion_image_url:
                    img_url = r.project.completion_image_url
                    if img_url.startswith('/'):
                        rev_img = request.build_absolute_uri(img_url)
                    else:
                        rev_img = img_url
                elif r.project.portfolio_image:
                    rev_img = request.build_absolute_uri(r.project.portfolio_image.url)

            p_title = r.project.title if r.project else "Completed Project"
            s_title = r.project.service.title if (r.project and r.project.service) else "Custom Project"

            results.append({
                "id": f"proj_{r.id}",
                "project_id": r.project_id,
                "client_name": c_name,
                "name": c_name,
                "avatar": c_avatar,
                "client_avatar": c_avatar,
                "project_title": p_title,
                "service_title": s_title,
                "rating_communication": r.rating_communication,
                "rating_quality": r.rating_quality,
                "rating_timeliness": r.rating_timeliness,
                "average_rating": r.average_rating,
                "comment": r.comment,
                "review_image": rev_img,
                "completion_image_url": rev_img,
                "accept_portfolio_image": r.accept_portfolio_image,
                "created_at": r.created_at.isoformat() if r.created_at else "",
            })

        # 2. Service Reviews
        try:
            from apps.services.models import ServiceReview
            svc_reviews = ServiceReview.objects.select_related('service').order_by('-created_at')
            for s_rev in svc_reviews:
                s_avatar = None
                if s_rev.client_avatar:
                    s_avatar = request.build_absolute_uri(s_rev.client_avatar.url)
                elif s_rev.image_url:
                    s_avatar = s_rev.image_url

                results.append({
                    "id": f"svc_{s_rev.id}",
                    "client_name": s_rev.client_name or "Client",
                    "name": s_rev.client_name or "Client",
                    "avatar": s_avatar,
                    "client_avatar": s_avatar,
                    "project_title": "Direct Service Review",
                    "service_title": s_rev.service.title if s_rev.service else "Service",
                    "rating_communication": s_rev.rating,
                    "rating_quality": s_rev.rating,
                    "rating_timeliness": s_rev.rating,
                    "average_rating": float(s_rev.rating),
                    "comment": s_rev.text,
                    "review_image": None,
                    "completion_image_url": None,
                    "accept_portfolio_image": True,
                    "created_at": s_rev.created_at.isoformat() if s_rev.created_at else "",
                })
        except Exception:
            pass

        results.sort(key=lambda x: x['created_at'], reverse=True)
        return Response(results)


class AdminReviewDetailView(APIView):
    """
    DELETE /admin/reviews/<str:review_id>/
    Permanently delete a project review or service review by admin.
    """
    permission_classes = [IsAuthenticated, IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def delete(self, request, review_id):
        rev_str = str(review_id)
        if rev_str.startswith("proj_"):
            pk = rev_str.replace("proj_", "")
            review = get_object_or_404(ProjectReview, pk=pk)
            project = review.project
            review.delete()
            if project and project.service:
                try:
                    project.service.update_rating_and_reviews_count()
                except Exception:
                    pass
            return Response({'deleted': True}, status=status.HTTP_200_OK)

        elif rev_str.startswith("svc_"):
            from apps.services.models import ServiceReview
            pk = rev_str.replace("svc_", "")
            review = get_object_or_404(ServiceReview, pk=pk)
            review.delete()
            return Response({'deleted': True}, status=status.HTTP_200_OK)

        elif rev_str.isdigit():
            review = get_object_or_404(ProjectReview, pk=int(rev_str))
            review.delete()
            return Response({'deleted': True}, status=status.HTTP_200_OK)

        return Response({'detail': 'Invalid review ID format.'}, status=status.HTTP_400_BAD_REQUEST)