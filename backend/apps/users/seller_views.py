from django.db import transaction
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from rest_framework import generics, status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import JSONParser, MultiPartParser, FormParser
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework.authentication import SessionAuthentication
from django.shortcuts import get_object_or_404
from django.db.models import Sum, Q, Count

from apps.projects.models import Project, Milestone, ProjectFile, ActivityLog
from apps.projects import services as project_services
from apps.projects.serializers import (
    SellerReviewSerializer,
    ProjectListSerializer,
    ProjectDetailSerializer,
    SellerProjectWriteSerializer,
    MilestoneSerializer,
    ProjectFileSerializer,
)
from apps.billing.models import Invoice, Proposal, InvoiceItem
from apps.billing.serializers import ProposalSerializer, InvoiceSerializer, InvoiceItemSerializer
from apps.services.models import Service, ServiceCategory
from apps.services import services as service_rules
from apps.services.serializers import ManagedServiceSerializer, SellerServiceWriteSerializer
from apps.services.views import image_upload_response
from apps.cms.models import PortfolioItem, BlogPost
from apps.cms.serializers import (
    PortfolioItemSerializer,
    PortfolioItemWriteSerializer,
    BlogPostSerializer,
    BlogPostWriteSerializer,
)


class IsSellerPermission(permissions.BasePermission):
    """Allows access to authenticated users with seller profile or staff."""
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and (user.is_staff or user.is_seller))


# ─── Seller Stats & Dashboard Overview ────────────────────────────────────────

class SellerStatsView(APIView):
    """GET /api/seller/stats/ — Aggregated seller earnings & project metrics."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request):
        user = request.user
        assigned_projects = Project.objects.filter(assigned_to=user)
        
        active_projects_count = assigned_projects.exclude(stage="Complete").count()
        completed_projects_count = assigned_projects.filter(stage="Complete").count()

        # Total earnings calculation from paid invoices or completed projects assigned to seller
        paid_invoices_cents = Invoice.objects.filter(
            project__assigned_to=user,
            status="paid"
        ).aggregate(total=Sum("amount_total_cents"))["total"] or 0

        total_earnings = float(paid_invoices_cents) / 100.0

        # Pending payouts calculation
        pending_invoices_cents = Invoice.objects.filter(
            project__assigned_to=user,
            status="sent"
        ).aggregate(total=Sum("amount_total_cents"))["total"] or 0

        pending_payouts = float(pending_invoices_cents) / 100.0

        # Own services, portfolio, blog counts
        services_count = Service.objects.filter(seller_user=user).count()
        portfolio_count = PortfolioItem.objects.filter(author=user).count()
        blog_count = BlogPost.objects.filter(author=user).count()

        return Response({
            "total_earnings": total_earnings,
            "pending_payouts": pending_payouts,
            "active_projects_count": active_projects_count,
            "completed_projects_count": completed_projects_count,
            "services_count": services_count,
            "portfolio_count": portfolio_count,
            "blog_count": blog_count,
        })


# ─── Seller Projects ─────────────────────────────────────────────────────────

class SellerProjectListView(generics.ListAPIView):
    """GET /api/seller/projects/ — Projects assigned to the requesting seller."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProjectDetailSerializer

    def get_queryset(self):
        return Project.objects.filter(assigned_to=self.request.user).order_by("-created_at")


class SellerProjectDetailView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/seller/projects/<id>/ — Full details & stage management for assigned project."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    lookup_field = "id"

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return Project.objects.all()
        return Project.objects.filter(assigned_to=user)

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return SellerProjectWriteSerializer
        return ProjectDetailSerializer

    def perform_update(self, serializer):
        # Same lifecycle rules as the admin board; for sellers a closed project keeps its stage.
        project_services.save_project_update(serializer, staff=self.request.user.is_staff, actor=self.request.user)


class SellerProjectReviewView(APIView):
    """GET/POST /seller/projects/<id>/review/ — the assigned seller reviews the client after the client's review."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get_project(self, request, id):
        return get_object_or_404(Project, id=id, assigned_to=request.user)

    def get(self, request, id):
        project = self.get_project(request, id)
        review = getattr(project, "seller_review", None) if hasattr(project, "seller_review") else None
        return Response({
            "client_reviewed": hasattr(project, "review"),
            "review": SellerReviewSerializer(review).data if review else None,
        })

    def post(self, request, id):
        project = self.get_project(request, id)
        serializer = SellerReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review = project_services.submit_seller_review(project, request.user, serializer.validated_data)
        return Response(SellerReviewSerializer(review).data, status=status.HTTP_201_CREATED)


# ─── Seller Milestones ───────────────────────────────────────────────────────

class SellerMilestoneCreateView(generics.CreateAPIView):
    """POST /api/seller/projects/<id>/milestones/ — Add a milestone to assigned project."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = MilestoneSerializer

    def perform_create(self, serializer):
        project_id = self.kwargs.get("id")
        user = self.request.user
        queryset = Project.objects.all() if user.is_staff else Project.objects.filter(assigned_to=user)
        project = get_object_or_404(queryset, id=project_id)
        
        milestone = serializer.save(project=project)
        project.recalculate_progress()
        ActivityLog.objects.create(
            project=project,
            action_text=f"Seller added milestone: '{milestone.label}'"
        )


class SellerMilestoneDetailView(generics.UpdateAPIView, generics.DestroyAPIView):
    """PATCH/DELETE /api/seller/projects/<id>/milestones/<pk>/"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = MilestoneSerializer

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return Milestone.objects.all()
        return Milestone.objects.filter(project__assigned_to=user)

    def perform_update(self, serializer):
        milestone = serializer.save()
        milestone.project.recalculate_progress()
        ActivityLog.objects.create(
            project=milestone.project,
            action_text=f"Seller updated milestone: '{milestone.label}' (done={milestone.done})"
        )

    def perform_destroy(self, instance):
        project = instance.project
        label = instance.label
        instance.delete()
        project.recalculate_progress()
        ActivityLog.objects.create(
            project=project,
            action_text=f"Seller removed milestone: '{label}'"
        )


# ─── Seller Project Deliverables / Files ─────────────────────────────────────

class SellerProjectFileCreateView(generics.CreateAPIView):
    """POST /api/seller/projects/<id>/files/ — Upload deliverable file to assigned project."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [MultiPartParser, FormParser]
    serializer_class = ProjectFileSerializer

    def perform_create(self, serializer):
        project_id = self.kwargs.get("id")
        user = self.request.user
        queryset = Project.objects.all() if user.is_staff else Project.objects.filter(assigned_to=user)
        project = get_object_or_404(queryset, id=project_id)

        pf = serializer.save(project=project)
        ActivityLog.objects.create(
            project=project,
            action_text=f"Seller uploaded deliverable: '{pf.name}'"
        )


class SellerProjectFileDetailView(generics.DestroyAPIView):
    """DELETE /api/seller/projects/<id>/files/<pk>/"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return ProjectFile.objects.all()
        return ProjectFile.objects.filter(project__assigned_to=user)

    def perform_destroy(self, instance):
        project = instance.project
        name = instance.name
        instance.delete()
        ActivityLog.objects.create(
            project=project,
            action_text=f"Seller deleted deliverable: '{name}'"
        )


# ─── Seller Proposals & Invoices ─────────────────────────────────────────────

class SellerProposalCreateView(APIView):
    """POST /api/seller/projects/<id>/proposals/ — Create and send proposal to client."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, id):
        user = request.user
        queryset = Project.objects.all() if user.is_staff else Project.objects.filter(assigned_to=user)
        project = get_object_or_404(queryset, id=id)

        title = request.data.get("title", f"Proposal for {project.title}")
        body_md = request.data.get("body_md", "")
        send_now = request.data.get("send_now", True)

        # Accept optional amount (decimal string or numeric) from seller
        amount_raw = request.data.get("amount")
        amount_cents = 0
        try:
            if amount_raw is not None and str(amount_raw).strip() != "":
                amount_cents = int(round(float(amount_raw) * 100))
        except Exception:
            amount_cents = 0

        proposal, created = Proposal.objects.get_or_create(
            project=project,
            defaults={
                "title": title,
                "body_md": body_md,
                "status": "sent" if send_now else "draft",
                "amount_cents": amount_cents,
            }
        )
        if not created:
            proposal.title = title
            proposal.body_md = body_md
            proposal.amount_cents = amount_cents
            if send_now:
                proposal.status = "sent"
            proposal.save()

        ActivityLog.objects.create(
            project=project,
            action_text=f"Seller created/sent proposal: '{proposal.title}'"
        )
        return Response(ProposalSerializer(proposal).data, status=status.HTTP_201_CREATED)


class SellerInvoiceCreateView(APIView):
    """POST /api/seller/projects/<id>/invoices/ — Create and send invoice to client."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, id):
        user = request.user
        queryset = Project.objects.all() if user.is_staff else Project.objects.filter(assigned_to=user)
        project = get_object_or_404(queryset, id=id)

        items_data = request.data.get("items", [])
        due_date = request.data.get("due_date")
        notes = request.data.get("notes", "")

        # Dollars → cents with Decimal: int(float("19.99") * 100) is 1998. Bad input is a 400, not a 500.
        lines = []
        for item in items_data if isinstance(items_data, list) else []:
            try:
                qty = int(item.get("quantity", 1))
                unit_cents = int((Decimal(str(item.get("unit_amount", 0))) * 100).quantize(Decimal("1"), ROUND_HALF_UP))
            except (AttributeError, TypeError, ValueError, InvalidOperation):
                return Response({"items": ["Each line needs a quantity and an amount."]}, status=status.HTTP_400_BAD_REQUEST)
            if qty < 1 or unit_cents < 0:
                return Response({"items": ["Quantities start at 1 and amounts can't be negative."]}, status=status.HTTP_400_BAD_REQUEST)
            lines.append((str(item.get("description") or "Service deliverable")[:255], qty, unit_cents))

        # Built as a draft and sent last, in one transaction: the "invoice sent" notification
        # (apps.notifications.signals) then carries the final number and total.
        with transaction.atomic():
            invoice = Invoice.objects.create(
                project=project,
                status="draft",
                notes=notes,
                due_date=due_date if due_date else None
            )
            invoice.ensure_number()

            total_cents = 0
            for desc, qty, unit_cents in lines:
                amt_cents = qty * unit_cents
                total_cents += amt_cents

                InvoiceItem.objects.create(
                    invoice=invoice,
                    description=desc,
                    quantity=qty,
                    unit_amount_cents=unit_cents,
                    amount_cents=amt_cents
                )

            invoice.amount_total_cents = total_cents
            invoice.status = "sent"
            invoice.save()

            ActivityLog.objects.create(
                project=project,
                action_text=f"Seller issued invoice #{invoice.number} (${total_cents/100:.2f})"
            )
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)


# ─── Seller Proposal / Invoice Management (detail actions) ─────────────────


class SellerProposalDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /api/seller/projects/<id>/proposals/<pk>/"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProposalSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Proposal.objects.select_related('project').all()
        if user.is_staff:
            return qs
        return qs.filter(project__assigned_to=user)

    def perform_update(self, serializer):
        proposal = serializer.save()
        ActivityLog.objects.create(
            project=proposal.project,
            action_text=f"Seller updated proposal: '{proposal.title}'"
        )

    def perform_destroy(self, instance):
        proj = instance.project
        title = instance.title
        instance.delete()
        ActivityLog.objects.create(
            project=proj,
            action_text=f"Seller deleted proposal: '{title}'"
        )


class SellerProposalSendView(APIView):
    """POST /api/seller/projects/<id>/proposals/<pk>/send/ — mark proposal as sent"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, id, pk):
        user = request.user
        qs = Proposal.objects.select_related('project').filter(project__id=id)
        if not user.is_staff:
            qs = qs.filter(project__assigned_to=user)
        proposal = get_object_or_404(qs, pk=pk)
        if proposal.status == Proposal.Status.DRAFT:
            proposal.status = Proposal.Status.SENT
        if not proposal.sent_at:
            proposal.sent_at = timezone.now()
        proposal.save(update_fields=["status", "sent_at", "updated_at"])
        ActivityLog.objects.create(
            project=proposal.project,
            action_text=f"Seller sent proposal: '{proposal.title}'"
        )
        return Response(ProposalSerializer(proposal).data, status=status.HTTP_200_OK)


class SellerInvoiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /api/seller/projects/<id>/invoices/<pk>/"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Invoice.objects.select_related('project').prefetch_related('items').all()
        if user.is_staff:
            return qs
        return qs.filter(project__assigned_to=user)

    def perform_update(self, serializer):
        invoice = serializer.save()
        invoice.recalculate_totals()
        ActivityLog.objects.create(
            project=invoice.project,
            action_text=f"Seller updated invoice #{invoice.number}"
        )

    def perform_destroy(self, instance):
        proj = instance.project
        num = instance.number or instance.id
        instance.delete()
        ActivityLog.objects.create(
            project=proj,
            action_text=f"Seller deleted invoice #{num}"
        )


class SellerInvoiceItemListCreateView(generics.ListCreateAPIView):
    """GET/POST /api/seller/projects/<project_id>/invoices/<invoice_id>/items/"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceItemSerializer

    def get_queryset(self):
        user = self.request.user
        qs = InvoiceItem.objects.select_related('invoice', 'invoice__project').all()
        if user.is_staff:
            return qs.filter(invoice__id=self.kwargs.get('invoice_id'))
        return qs.filter(invoice__id=self.kwargs.get('invoice_id'), invoice__project__assigned_to=user)

    def perform_create(self, serializer):
        invoice = get_object_or_404(Invoice, id=self.kwargs.get('invoice_id'))
        user = self.request.user
        if not user.is_staff and invoice.project.assigned_to != user:
            raise PermissionError('Not authorized')
        item = serializer.save(invoice=invoice)
        invoice.recalculate_totals()
        ActivityLog.objects.create(
            project=invoice.project,
            action_text=f"Seller added invoice item to #{invoice.number}"
        )


class SellerInvoiceItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /api/seller/projects/<project_id>/invoices/<invoice_id>/items/<pk>/"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceItemSerializer

    def get_queryset(self):
        user = self.request.user
        qs = InvoiceItem.objects.select_related('invoice', 'invoice__project').all()
        if user.is_staff:
            return qs.filter(pk=self.kwargs.get('pk'))
        return qs.filter(pk=self.kwargs.get('pk'), invoice__project__assigned_to=user)

    def perform_update(self, serializer):
        item = serializer.save()
        item.invoice.recalculate_totals()
        ActivityLog.objects.create(
            project=item.invoice.project,
            action_text=f"Seller updated invoice item on #{item.invoice.number}"
        )

    def perform_destroy(self, instance):
        proj = instance.invoice.project
        num = instance.invoice.number
        instance.delete()
        instance.invoice.recalculate_totals()
        ActivityLog.objects.create(
            project=proj,
            action_text=f"Seller removed invoice item from #{num}"
        )


class SellerInvoiceSendView(APIView):
    """POST /api/seller/projects/<id>/invoices/<pk>/send/ — mark invoice as sent"""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, id, pk):
        user = request.user
        qs = Invoice.objects.select_related('project').filter(project__id=id)
        if not user.is_staff:
            qs = qs.filter(project__assigned_to=user)
        invoice = get_object_or_404(qs, pk=pk)
        if invoice.status == Invoice.Status.DRAFT:
            invoice.status = Invoice.Status.SENT
        if not invoice.issued_at:
            invoice.issued_at = timezone.now()
        invoice.save(update_fields=["status", "issued_at", "updated_at"])
        ActivityLog.objects.create(
            project=invoice.project,
            action_text=f"Seller sent invoice #{invoice.number}"
        )
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


# ─── Seller Services Management ──────────────────────────────────────────────

class SellerServiceListCreateView(generics.ListCreateAPIView):
    """GET/POST /seller/services/ — the requesting seller's own services (staff see all). New ones wait for review."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return SellerServiceWriteSerializer
        return ManagedServiceSerializer

    def get_queryset(self):
        return _seller_services(self.request.user).order_by("-created_at")

    def perform_create(self, serializer):
        # Pending review and unpublished until staff approve it.
        service_rules.create_seller_service(serializer, self.request.user)


class SellerServiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /seller/services/<id>/ — one of the seller's own services."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    lookup_field = "id"
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.request.method == "PATCH":
            return SellerServiceWriteSerializer
        return ManagedServiceSerializer

    def get_queryset(self):
        return _seller_services(self.request.user)

    def perform_update(self, serializer):
        # A content change sends an approved or rejected listing back to review.
        service_rules.update_seller_service(serializer)


class SellerServiceImageUploadView(APIView):
    """POST /seller/services/upload-image/ (multipart `file`). JPEG/PNG/WebP/GIF up to 5 MB."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file_url = service_rules.save_service_image(request.FILES.get("file") or request.FILES.get("image"))
        return image_upload_response(request, file_url)


def _seller_services(user):
    """Ownership is the seller_user link only (the old seller_name match let a name claim a listing)."""
    if user.is_staff:
        return Service.objects.all()
    return Service.objects.filter(seller_user=user)


# ─── Seller Portfolio Case Studies (OWN ONLY) ────────────────────────────────

class SellerPortfolioListCreateView(generics.ListCreateAPIView):
    """GET/POST /api/seller/portfolio/ — Portfolio case studies created by requesting seller ONLY."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return PortfolioItemWriteSerializer
        return PortfolioItemSerializer

    def get_queryset(self):
        user = self.request.user
        return PortfolioItem.objects.filter(author=user).order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class SellerPortfolioDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /api/seller/portfolio/<id>/ — Manage seller's OWN portfolio item."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    lookup_field = "id"

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return PortfolioItemWriteSerializer
        return PortfolioItemSerializer

    def get_queryset(self):
        user = self.request.user
        return PortfolioItem.objects.filter(author=user)


# ─── Seller Blog Articles (OWN ONLY) ─────────────────────────────────────────

class SellerBlogListCreateView(generics.ListCreateAPIView):
    """GET/POST /api/seller/blog/ — Blog articles created by requesting seller ONLY."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return BlogPostWriteSerializer
        return BlogPostSerializer

    def get_queryset(self):
        user = self.request.user
        return BlogPost.objects.filter(author=user).order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class SellerBlogDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /api/seller/blog/<id>/ — Manage seller's OWN blog post."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    lookup_field = "id"

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return BlogPostWriteSerializer
        return BlogPostSerializer

    def get_queryset(self):
        user = self.request.user
        return BlogPost.objects.filter(author=user)
