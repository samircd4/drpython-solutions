from django.db import transaction
from django.utils import timezone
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
from apps.billing import services as billing_rules
from apps.billing.serializers import (
    InvoiceSerializer,
    ProposalSerializer,
    SellerInvoiceItemSerializer,
    SellerInvoiceUpdateSerializer,
    SellerProposalUpdateSerializer,
)
from apps.services.models import Service, ServiceCategory
from apps.services import services as service_rules
from apps.services.serializers import ManagedServiceSerializer, SellerServiceWriteSerializer
from apps.services.views import image_upload_response
from apps.cms.models import PortfolioItem, BlogPost, TechTag
from apps.cms.serializers import (
    PortfolioItemSerializer,
    PortfolioItemWriteSerializer,
    BlogPostSerializer,
    SellerBlogPostWriteSerializer,
    TechTagSerializer,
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

def assigned_projects(user):
    """A seller's projects, without orders still being paid for: a checkout that was started but
    never paid stays out of their list until the payment arrives."""
    return Project.objects.filter(assigned_to=user).exclude(status="needs_approval", paid_amount=0)


class SellerProjectListView(generics.ListAPIView):
    """GET /api/seller/projects/ — Projects assigned to the requesting seller."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProjectDetailSerializer

    def get_queryset(self):
        return assigned_projects(self.request.user).order_by("-created_at")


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
        return assigned_projects(user)

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return SellerProjectWriteSerializer
        return ProjectDetailSerializer

    def perform_update(self, serializer):
        # Same lifecycle rules as the admin board; for sellers a closed project keeps its stage.
        project_services.save_project_update(serializer, staff=self.request.user.is_staff, actor=self.request.user)


class SellerProjectActionView(APIView):
    """POST /seller/projects/<id>/approve/ | decline/ {reason} | deliver/

    The assigned seller answers a paid order (approve → active, decline → cancelled) and hands
    finished work over (deliver → delivered). Returns the updated project.
    """
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    ACTIONS = ("approve", "decline", "deliver")

    def post(self, request, id, action):
        if action not in self.ACTIONS:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        user = request.user
        project = get_object_or_404(Project.objects.all() if user.is_staff else assigned_projects(user), id=id)
        if action == "approve":
            project = project_services.approve_project(project, user)
        elif action == "decline":
            reason = str(request.data.get("reason") or "")[:1000]
            project = project_services.decline_project(project, user, reason)
        else:
            project = project_services.mark_delivered(project, user)
        return Response(ProjectDetailSerializer(project, context={"request": request}).data)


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

        # One proposal per project: sending again rewrites the latest one, unless the client
        # already accepted it (R18). A declined proposal can be replaced with a new offer.
        proposal = Proposal.objects.filter(project=project).order_by("-created_at").first()
        if proposal is not None:
            billing_rules.assert_seller_can_replace_proposal(proposal)
        else:
            proposal = Proposal(project=project, status=Proposal.Status.DRAFT)
        proposal.title = title
        proposal.body_md = body_md
        proposal.amount_cents = amount_cents
        if send_now:
            proposal.status = Proposal.Status.SENT
            proposal.sent_at = timezone.now()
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


def _seller_projects(user):
    """Projects a seller may act on: their assigned ones (staff: all)."""
    return Project.objects.all() if user.is_staff else Project.objects.filter(assigned_to=user)


class SellerProposalDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /seller/projects/<id>/proposals/<pk>/

    PATCH changes only title, body and budget, and only while the proposal is a draft or sent (R18).
    DELETE removes drafts only.
    """
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.request.method == "PATCH":
            return SellerProposalUpdateSerializer
        return ProposalSerializer

    def get_queryset(self):
        return Proposal.objects.select_related('project').filter(
            project__in=_seller_projects(self.request.user), project__id=self.kwargs["id"]
        )

    def perform_update(self, serializer):
        billing_rules.assert_seller_can_edit_proposal(serializer.instance)
        proposal = serializer.save()
        ActivityLog.objects.create(
            project=proposal.project,
            action_text=f"Seller updated proposal: '{proposal.title}'"
        )

    def perform_destroy(self, instance):
        billing_rules.assert_seller_can_delete_proposal(instance)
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
    """GET/PATCH/DELETE /seller/projects/<id>/invoices/<pk>/

    PATCH changes only due date and notes, and only while the invoice is unpaid (R18).
    DELETE removes drafts only. Status and payment fields are never writable here.
    """
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.request.method == "PATCH":
            return SellerInvoiceUpdateSerializer
        return InvoiceSerializer

    def get_queryset(self):
        return Invoice.objects.select_related('project').prefetch_related('items').filter(
            project__in=_seller_projects(self.request.user), project__id=self.kwargs["id"]
        )

    def perform_update(self, serializer):
        billing_rules.assert_seller_can_edit_invoice(serializer.instance)
        invoice = serializer.save()
        ActivityLog.objects.create(
            project=invoice.project,
            action_text=f"Seller updated invoice #{invoice.number}"
        )

    def perform_destroy(self, instance):
        billing_rules.assert_seller_can_delete_invoice(instance)
        proj = instance.project
        num = instance.number or instance.id
        instance.delete()
        ActivityLog.objects.create(
            project=proj,
            action_text=f"Seller deleted invoice #{num}"
        )


class SellerInvoiceItemListCreateView(generics.ListCreateAPIView):
    """GET/POST /seller/projects/<project_id>/invoices/<invoice_id>/items/ — 404 unless the
    invoice is on one of the seller's projects; POST only while the invoice is editable (R18)."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = SellerInvoiceItemSerializer

    def get_invoice(self):
        return get_object_or_404(
            Invoice.objects.select_related('project').filter(
                project__in=_seller_projects(self.request.user), project__id=self.kwargs["project_id"]
            ),
            pk=self.kwargs["invoice_id"],
        )

    def get_queryset(self):
        return InvoiceItem.objects.filter(invoice=self.get_invoice()).order_by("id")

    def perform_create(self, serializer):
        invoice = self.get_invoice()
        billing_rules.assert_seller_can_edit_invoice(invoice)
        serializer.save(invoice=invoice)  # InvoiceItem.save recalculates the total
        ActivityLog.objects.create(
            project=invoice.project,
            action_text=f"Seller added invoice item to #{invoice.number}"
        )


class SellerInvoiceItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /seller/projects/<project_id>/invoices/<invoice_id>/items/<pk>/ —
    changes only while the invoice is editable (R18)."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = SellerInvoiceItemSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return InvoiceItem.objects.select_related('invoice', 'invoice__project').filter(
            invoice__project__in=_seller_projects(self.request.user),
            invoice__project__id=self.kwargs["project_id"],
            invoice__id=self.kwargs["invoice_id"],
        )

    def perform_update(self, serializer):
        billing_rules.assert_seller_can_edit_invoice(serializer.instance.invoice)
        item = serializer.save()  # InvoiceItem.save recalculates the total
        ActivityLog.objects.create(
            project=item.invoice.project,
            action_text=f"Seller updated invoice item on #{item.invoice.number}"
        )

    def perform_destroy(self, instance):
        billing_rules.assert_seller_can_edit_invoice(instance.invoice)
        proj = instance.invoice.project
        num = instance.invoice.number
        instance.delete()  # InvoiceItem.delete recalculates the total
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
            return SellerBlogPostWriteSerializer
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
            return SellerBlogPostWriteSerializer
        return BlogPostSerializer

    def get_queryset(self):
        user = self.request.user
        return BlogPost.objects.filter(author=user)


class SellerTagListView(generics.ListAPIView):
    """GET /seller/tags/ — every tag name, for the blog editor's suggestions (read-only).
    Sellers add tags by naming them on a post; renaming, merging and deleting stay staff-only."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = TechTagSerializer
    pagination_class = None

    def get_queryset(self):
        return TechTag.objects.order_by("name")


# ─── Seller public profile & leads ───────────────────────────────────────────

from apps.leads.models import Lead
from apps.leads.serializers import LeadSerializer
from apps.users.serializers import SellerPublicProfileSerializer


def _own_seller_profile(user):
    """The requester's own SellerProfile; staff without one get a 404 here."""
    profile = getattr(user, "seller_profile", None) if hasattr(user, "seller_profile") else None
    if profile is None:
        from django.http import Http404
        raise Http404("No seller profile.")
    return profile


class SellerPublicProfileView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /seller/profile/ — the seller's own public-profile fields and visibility."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = SellerPublicProfileSerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return _own_seller_profile(self.request.user)


class SellerLeadListView(generics.ListAPIView):
    """GET /seller/leads/ — leads sent from this seller's public profile (read-only)."""
    permission_classes = [IsSellerPermission]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = LeadSerializer

    def get_queryset(self):
        return Lead.objects.filter(seller=_own_seller_profile(self.request.user)).order_by("-created_at")
