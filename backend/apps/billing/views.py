from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.template.response import TemplateResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from django.db.models import Sum, Count
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from decimal import Decimal

from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, AuthenticationFailed

from apps.permissions import IsStaffUser
from apps.projects.models import Project

from .models import Proposal, Invoice, InvoiceItem, Payment
from .serializers import ProposalSerializer, InvoiceSerializer, InvoiceItemSerializer, PaymentSerializer

try:  # optional at runtime until deps installed
    import stripe  # type: ignore
except Exception:  # pragma: no cover
    stripe = None


def _stripe_obj_get(obj, key, default=None):
    try:
        return obj.get(key, default)  # type: ignore[attr-defined]
    except Exception:
        try:
            return obj[key]  # type: ignore[index]
        except Exception:
            return getattr(obj, key, default)


class AdminProposalListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProposalSerializer

    def get_queryset(self):
        return Proposal.objects.filter(project__id=self.kwargs["project_id"]).order_by("-created_at")

    def perform_create(self, serializer):
        project = get_object_or_404(Project, id=self.kwargs["project_id"])
        serializer.save(project=project, status=Proposal.Status.DRAFT)


class AdminProposalDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProposalSerializer
    queryset = Proposal.objects.all()


class AdminProposalSendView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, pk):
        proposal = get_object_or_404(Proposal, pk=pk)
        if proposal.status == Proposal.Status.DRAFT:
            proposal.status = Proposal.Status.SENT
        if not proposal.sent_at:
            proposal.sent_at = timezone.now()
        proposal.save(update_fields=["status", "sent_at", "updated_at"])
        return Response(ProposalSerializer(proposal).data, status=status.HTTP_200_OK)


class AdminInvoiceListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        return Invoice.objects.filter(project__id=self.kwargs["project_id"]).order_by("-created_at")

    def perform_create(self, serializer):
        project = get_object_or_404(Project, id=self.kwargs["project_id"])
        serializer.save(project=project, status=Invoice.Status.DRAFT)


class AdminInvoiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        return Invoice.objects.filter(project__id=self.kwargs["project_id"])


class AdminInvoiceItemListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceItemSerializer

    def get_queryset(self):
        return InvoiceItem.objects.filter(invoice__id=self.kwargs["invoice_id"], invoice__project__id=self.kwargs["project_id"]).order_by("id")

    def perform_create(self, serializer):
        invoice = get_object_or_404(Invoice, id=self.kwargs["invoice_id"], project__id=self.kwargs["project_id"])
        serializer.save(invoice=invoice)


class AdminInvoiceItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceItemSerializer

    def get_queryset(self):
        return InvoiceItem.objects.filter(invoice__id=self.kwargs["invoice_id"], invoice__project__id=self.kwargs["project_id"])


class AdminInvoiceMarkPaidView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id, pk):
        invoice = get_object_or_404(Invoice, project__id=project_id, pk=pk)
        invoice.status = Invoice.Status.PAID
        invoice.paid_at = timezone.now()
        if not invoice.issued_at:
            invoice.issued_at = invoice.paid_at
        invoice.save(update_fields=["status", "paid_at", "issued_at", "updated_at"])
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


class AdminInvoiceMarkUnpaidView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id, pk):
        invoice = get_object_or_404(Invoice, project__id=project_id, pk=pk)
        invoice.paid_at = None
        invoice.status = Invoice.Status.SENT if invoice.issued_at else Invoice.Status.DRAFT
        invoice.provider = ""
        invoice.provider_id = ""
        invoice.save(update_fields=["status", "paid_at", "provider", "provider_id", "updated_at"])
        invoice.payments.filter(status__in=[Payment.Status.SUCCEEDED, Payment.Status.PENDING]).update(status=Payment.Status.FAILED)
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


class AdminInvoiceSendView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id, pk):
        invoice = get_object_or_404(Invoice, project__id=project_id, pk=pk)
        if invoice.status == Invoice.Status.DRAFT:
            invoice.status = Invoice.Status.SENT
        if not invoice.issued_at:
            invoice.issued_at = timezone.now()
        invoice.save(update_fields=["status", "issued_at", "updated_at"])
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


class AdminInvoicePrintView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request, project_id, pk):
        invoice = get_object_or_404(
            Invoice.objects.prefetch_related("items").select_related("project__client", "project__client__user"),
            project__id=project_id,
            pk=pk,
        )
        return TemplateResponse(
            request,
            "billing/invoice_print.html",
            {"invoice": invoice, "project": invoice.project},
            content_type="text/html",
        )


class ClientInvoiceListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        qs = Invoice.objects.filter(project__id=self.kwargs["project_id"]).order_by("-created_at")
        if self.request.user.is_staff:
            return qs
        return qs.filter(project__client__user=self.request.user)


class ClientInvoiceDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceSerializer

    def get_queryset(self):
        qs = Invoice.objects.filter(project__id=self.kwargs["project_id"])
        if self.request.user.is_staff:
            return qs
        return qs.filter(project__client__user=self.request.user)


class ClientInvoicePrintView(APIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request, project_id, pk):
        invoice = get_object_or_404(
            Invoice.objects.prefetch_related("items").select_related("project__client", "project__client__user"),
            project__id=project_id,
            pk=pk,
        )
        if not request.user.is_staff:
            if not invoice.project.client_id or invoice.project.client.user_id != request.user.id:
                return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return TemplateResponse(
            request,
            "billing/invoice_print.html",
            {"invoice": invoice, "project": invoice.project},
            content_type="text/html",
        )


class ClientProposalListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProposalSerializer

    def get_queryset(self):
        qs = Proposal.objects.filter(project__id=self.kwargs["project_id"]).order_by("-created_at")
        if self.request.user.is_staff:
            return qs
        return qs.filter(project__client__user=self.request.user)


class ClientProposalDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProposalSerializer

    def get_queryset(self):
        qs = Proposal.objects.filter(project__id=self.kwargs["project_id"])
        if self.request.user.is_staff:
            return qs
        return qs.filter(project__client__user=self.request.user)


class ClientProposalRespondView(APIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id, pk):
        proposal_qs = Proposal.objects.select_related(
            "project__client__user"
        ).filter(project__id=project_id)

        if not request.user.is_staff:
            proposal_qs = proposal_qs.filter(project__client__user=request.user)

        proposal = get_object_or_404(proposal_qs, pk=pk)

        if proposal.status != Proposal.Status.SENT:
            return Response(
                {"detail": "Only proposals with status 'sent' can be responded to."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        action = (request.data.get("action") or "").strip().lower()
        if action not in ("accept", "reject"):
            return Response(
                {"detail": "Invalid action. Use 'accept' or 'reject'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "accept":
            proposal.status = Proposal.Status.ACCEPTED
            proposal.accepted_at = timezone.now()
            log_text = f"Client accepted proposal \"{proposal.title}\"."
        else:
            proposal.status = Proposal.Status.REJECTED
            log_text = f"Client declined proposal \"{proposal.title}\"."

        proposal.save(update_fields=["status", "accepted_at", "updated_at"])

        # If proposal carries an amount, apply it to the project budget and optionally create a draft invoice.
        try:
            if action == "accept" and getattr(proposal, "amount_cents", 0) and proposal.amount_cents > 0:
                project = proposal.project
                # Update project value to match accepted proposal amount
                project.value = Decimal(proposal.amount_cents) / Decimal(100)
                project.save(update_fields=["value"])  

                # Create a draft invoice representing the accepted proposal amount so client has a payable invoice
                invoice = Invoice.objects.create(
                    project=project,
                    status=Invoice.Status.DRAFT,
                    currency="usd",
                    amount_total_cents=0,
                )
                InvoiceItem.objects.create(
                    invoice=invoice,
                    description=f"Accepted proposal: {proposal.title}",
                    quantity=1,
                    unit_amount_cents=proposal.amount_cents,
                    amount_cents=proposal.amount_cents,
                )
                invoice.ensure_number()
                invoice.recalculate_totals()
        except Exception:
            # Don't block proposal response flow on auxiliary billing errors
            pass

        from apps.projects.models import ActivityLog
        ActivityLog.objects.create(
            project=proposal.project,
            action_text=log_text,
        )

        return Response(ProposalSerializer(proposal).data, status=status.HTTP_200_OK)


class ClientInvoiceCheckoutView(APIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id, pk):
        invoice_qs = Invoice.objects.select_related("project__client", "project__client__user").filter(project__id=project_id)
        if not request.user.is_staff:
            invoice_qs = invoice_qs.filter(project__client__user=request.user)

        invoice = get_object_or_404(invoice_qs, pk=pk)
        if invoice.status in (Invoice.Status.PAID, Invoice.Status.VOID):
            return Response({"detail": "Invoice is not payable."}, status=status.HTTP_400_BAD_REQUEST)
        if int(invoice.amount_total_cents or 0) <= 0:
            return Response({"detail": "Invoice total must be greater than 0."}, status=status.HTTP_400_BAD_REQUEST)

        if stripe is None:
            return Response({"detail": "Stripe is not installed on the backend."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        secret_key = getattr(settings, "STRIPE_SECRET_KEY", "") or ""
        if not secret_key:
            return Response({"detail": "STRIPE_SECRET_KEY is not configured."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        invoice.ensure_number()
        invoice.save(update_fields=["number", "updated_at"])

        stripe.api_key = secret_key

        frontend_base_url = (getattr(settings, "FRONTEND_BASE_URL", "") or "").rstrip("/")
        if not frontend_base_url:
            origin = (request.META.get("HTTP_ORIGIN") or "").rstrip("/")
            referer = (request.META.get("HTTP_REFERER") or "").rstrip("/")
            frontend_base_url = origin or (referer.split("/dashboard")[0] if "/dashboard" in referer else referer) or request.build_absolute_uri("/").rstrip("/")

        success_url = f"{frontend_base_url}/dashboard/billing?checkout=success&invoice={invoice.id}&sessionId={{CHECKOUT_SESSION_ID}}"
        cancel_url = f"{frontend_base_url}/dashboard/billing?checkout=cancel&invoice={invoice.id}"

        payment_method_types = getattr(settings, "STRIPE_PAYMENT_METHOD_TYPES", None) or ["card"]

        try:
            session = stripe.checkout.Session.create(
                mode="payment",
                payment_method_types=payment_method_types,
                success_url=success_url,
                cancel_url=cancel_url,
                client_reference_id=str(invoice.id),
                metadata={
                    "invoice_id": str(invoice.id),
                    "project_id": str(invoice.project_id),
                    "user_id": str(request.user.id),
                },
                line_items=[
                    {
                        "quantity": 1,
                        "price_data": {
                            "currency": (invoice.currency or "usd").lower(),
                            "unit_amount": int(invoice.amount_total_cents),
                            "product_data": {
                                "name": invoice.number or f"Invoice {invoice.id}",
                            },
                        },
                    }
                ],
            )
        except Exception as err:
            return Response({"detail": str(err)}, status=status.HTTP_400_BAD_REQUEST)

        Payment.objects.create(
            invoice=invoice,
            amount_cents=int(invoice.amount_total_cents),
            currency=(invoice.currency or "usd").lower(),
            status=Payment.Status.PENDING,
            provider="stripe",
            provider_id=session.id,
            raw_event={"kind": "checkout_session_created"},
        )

        invoice.provider = "stripe"
        invoice.provider_id = session.id
        invoice.save(update_fields=["provider", "provider_id", "updated_at"])

        return Response({"url": session.url}, status=status.HTTP_201_CREATED)


class ClientInvoiceSyncStripeStatusView(APIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, project_id, pk):
        try:
            invoice_qs = Invoice.objects.select_related("project__client", "project__client__user").filter(project__id=project_id)
            if not request.user.is_staff:
                invoice_qs = invoice_qs.filter(project__client__user=request.user)

            invoice = get_object_or_404(invoice_qs, pk=pk)
            if stripe is None:
                return Response({"detail": "Stripe is not installed on the backend."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

            secret_key = getattr(settings, "STRIPE_SECRET_KEY", "") or ""
            if not secret_key:
                return Response({"detail": "STRIPE_SECRET_KEY is not configured."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            stripe.api_key = secret_key

            session_id = invoice.provider_id or ""
            if not session_id:
                return Response({"detail": "Invoice has no Stripe session yet."}, status=status.HTTP_400_BAD_REQUEST)

            try:
                session = stripe.checkout.Session.retrieve(session_id)
            except Exception as err:
                return Response({"detail": str(err)}, status=status.HTTP_400_BAD_REQUEST)

            payment_status = _stripe_obj_get(session, "payment_status")
            if payment_status == "paid":
                Payment.objects.update_or_create(
                    provider="stripe",
                    provider_id=session_id,
                    defaults={
                        "invoice": invoice,
                        "amount_cents": int(invoice.amount_total_cents or 0),
                        "currency": (invoice.currency or "usd").lower(),
                        "status": Payment.Status.SUCCEEDED,
                        "raw_event": {"kind": "sync_status_paid"},
                    },
                )
                if invoice.status != Invoice.Status.PAID:
                    invoice.status = Invoice.Status.PAID
                    invoice.paid_at = timezone.now()
                    if not invoice.issued_at:
                        invoice.issued_at = invoice.paid_at
                    invoice.provider = "stripe"
                    invoice.provider_id = session_id
                    invoice.save(update_fields=["status", "paid_at", "issued_at", "provider", "provider_id", "updated_at"])

            return Response({"payment_status": payment_status, "invoice_status": invoice.status}, status=status.HTTP_200_OK)
        except Exception as err:
            return Response({"detail": str(err)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class SafeJWTAuthentication(JWTAuthentication):
    """Ignore malformed or expired bearer tokens so guest checkout can still proceed."""

    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except (InvalidToken, AuthenticationFailed):
            return None


@method_decorator(csrf_exempt, name="dispatch")
class StripeWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        if stripe is None:
            return Response({"detail": "Stripe is not installed on the backend."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        secret_key = getattr(settings, "STRIPE_SECRET_KEY", "") or ""
        webhook_secret = getattr(settings, "STRIPE_WEBHOOK_SECRET", "") or ""
        if not secret_key or not webhook_secret:
            return Response({"detail": "Stripe webhook is not configured."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        stripe.api_key = secret_key

        payload = request.body
        sig_header = request.META.get("HTTP_STRIPE_SIGNATURE", "")
        try:
            event = stripe.Webhook.construct_event(payload=payload, sig_header=sig_header, secret=webhook_secret)
        except Exception:
            return Response({"detail": "Invalid webhook signature."}, status=status.HTTP_400_BAD_REQUEST)

        event_type = event.get("type")
        data_object = (event.get("data") or {}).get("object") or {}

        if event_type == "checkout.session.completed":
            session_id = data_object.get("id", "")
            invoice_id = (data_object.get("metadata") or {}).get("invoice_id") or ""
            if session_id:
                payment = Payment.objects.select_related("invoice").filter(provider="stripe", provider_id=session_id).first()
                invoice = payment.invoice if payment else None
                if invoice is None and invoice_id:
                    invoice = Invoice.objects.filter(pk=invoice_id).first()

                if payment is None and invoice is not None:
                    payment = Payment.objects.create(
                        invoice=invoice,
                        amount_cents=int(invoice.amount_total_cents or 0),
                        currency=(invoice.currency or "usd").lower(),
                        status=Payment.Status.PENDING,
                        provider="stripe",
                        provider_id=session_id,
                        raw_event={"kind": "webhook_received_no_existing_payment"},
                    )

                if payment and invoice:
                    payment.status = Payment.Status.SUCCEEDED
                    payment.raw_event = event
                    payment.save(update_fields=["status", "raw_event"])

                    if invoice.status != Invoice.Status.PAID:
                        invoice.status = Invoice.Status.PAID
                        invoice.paid_at = timezone.now()
                        if not invoice.issued_at:
                            invoice.issued_at = invoice.paid_at
                        invoice.provider = "stripe"
                        invoice.provider_id = session_id
                        invoice.save(update_fields=["status", "paid_at", "issued_at", "provider", "provider_id", "updated_at"])

        if event_type in ("checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed"):
            session_id = data_object.get("id", "")
            if session_id:
                payment = Payment.objects.select_related("invoice").filter(provider="stripe", provider_id=session_id).first()
                if payment:
                    payment.status = Payment.Status.SUCCEEDED if event_type.endswith("succeeded") else Payment.Status.FAILED
                    payment.raw_event = event
                    payment.save(update_fields=["status", "raw_event"])
                    if payment.status == Payment.Status.SUCCEEDED:
                        invoice = payment.invoice
                        if invoice.status != Invoice.Status.PAID:
                            invoice.status = Invoice.Status.PAID
                            invoice.paid_at = timezone.now()
                            if not invoice.issued_at:
                                invoice.issued_at = invoice.paid_at
                            invoice.provider = "stripe"
                            invoice.provider_id = session_id
                            invoice.save(update_fields=["status", "paid_at", "issued_at", "provider", "provider_id", "updated_at"])

        return Response({"received": True})


class PublicPaymentSessionCreateView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, SafeJWTAuthentication]

    @transaction.atomic
    def post(self, request):
        from django.contrib.auth import get_user_model
        from django.db import transaction
        from datetime import datetime
        from apps.users.models import ClientProfile
        from apps.projects.models import Milestone, ActivityLog
        from rest_framework_simplejwt.tokens import RefreshToken

        User = get_user_model()
        data = request.data
        name = data.get("name")
        email = data.get("email")
        requirements = data.get("requirements")
        deadline_str = data.get("deadline")
        service_title = data.get("service_title", "Marketplace Service")
        tier_title = data.get("tier_title", "Standard")
        
        try:
            price = float(data.get("price", 0))
        except (ValueError, TypeError):
            price = 0.0

        deadline = None
        if deadline_str:
            try:
                deadline = datetime.strptime(deadline_str, "%Y-%m-%d").date()
            except Exception:
                pass

        user = None
        user_created = False

        if request.user.is_authenticated:
            user = request.user
            client_profile, _ = ClientProfile.objects.get_or_create(user=user)
        else:
            if not email or not name:
                return Response({"detail": "Name and email are required for guest checkout."}, status=status.HTTP_400_BAD_REQUEST)
            
            user = User.objects.filter(email=email).first()
            if not user:
                username = email.split("@")[0]
                suffix = 1
                base_username = username
                while User.objects.filter(username=username).exists():
                    username = f"{base_username}{suffix}"
                    suffix += 1
                
                user = User.objects.create_user(
                    username=username,
                    email=email,
                    password="clientpass",
                    first_name=name.split(" ")[0] if " " in name else name,
                    last_name=name.split(" ", 1)[1] if " " in name else ""
                )
                user_created = True
            
            client_profile, _ = ClientProfile.objects.get_or_create(
                user=user,
                defaults={"company_name": f"{name}'s Personal Account"}
            )

        project = Project.objects.create(
            client=client_profile,
            title=f"{service_title} ({tier_title})",
            description=requirements or "",
            value=price,
            deadline=deadline,
            stage="Analysis",
            priority="Medium"
        )

        Milestone.objects.create(project=project, label="Project Initiation", order_index=1)
        Milestone.objects.create(project=project, label="Requirement Analysis", order_index=2)
        Milestone.objects.create(project=project, label="Milestone Dev Phase", order_index=3)
        Milestone.objects.create(project=project, label="QA & Delivery", order_index=4)

        is_large_project = price >= 100.0
        deposit_percentage = 50
        payment_amount = (price * (deposit_percentage / 100.0)) if is_large_project else price
        payment_amount_cents = int(round(payment_amount * 100))

        invoice = Invoice.objects.create(
            project=project,
            status=Invoice.Status.DRAFT,
            currency="usd",
            amount_total_cents=0
        )
        
        description = f"Security Deposit ({deposit_percentage}%) for {service_title} ({tier_title})" if is_large_project else f"Full Payment for {service_title} ({tier_title})"
        InvoiceItem.objects.create(
            invoice=invoice,
            description=description,
            quantity=1,
            unit_amount_cents=payment_amount_cents
        )

        invoice.ensure_number()
        invoice.save()

        secret_key = getattr(settings, "STRIPE_SECRET_KEY", "") or ""
        if not secret_key:
            return Response({"detail": "STRIPE_SECRET_KEY is not configured on the backend."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        if stripe is None:
            return Response({"detail": "Stripe library is not installed on the backend."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        stripe.api_key = secret_key

        frontend_base_url = (getattr(settings, "FRONTEND_BASE_URL", "") or "").rstrip("/")
        if not frontend_base_url:
            origin = (request.META.get("HTTP_ORIGIN") or "").rstrip("/")
            referer = (request.META.get("HTTP_REFERER") or "").rstrip("/")
            frontend_base_url = origin or (referer.split("/services")[0] if "/services" in referer else referer) or "http://localhost:3000"

        success_url = f"{frontend_base_url}/dashboard/billing?checkout=success&invoice={invoice.id}&sessionId={{CHECKOUT_SESSION_ID}}"
        cancel_url = f"{frontend_base_url}/dashboard/billing?checkout=cancel&invoice={invoice.id}"

        payment_method_types = getattr(settings, "STRIPE_PAYMENT_METHOD_TYPES", None) or ["card"]

        try:
            session = stripe.checkout.Session.create(
                mode="payment",
                payment_method_types=payment_method_types,
                success_url=success_url,
                cancel_url=cancel_url,
                client_reference_id=str(invoice.id),
                metadata={
                    "invoice_id": str(invoice.id),
                    "project_id": str(project.id),
                    "user_id": str(user.id),
                },
                line_items=[
                    {
                        "quantity": 1,
                        "price_data": {
                            "currency": "usd",
                            "unit_amount": payment_amount_cents,
                            "product_data": {
                                "name": f"{service_title} - {tier_title} Tier",
                                "description": description,
                            },
                        },
                      }
                  ],
              )
        except Exception as err:
            return Response({"detail": str(err)}, status=status.HTTP_400_BAD_REQUEST)

        Payment.objects.create(
            invoice=invoice,
            amount_cents=payment_amount_cents,
            currency="usd",
            status=Payment.Status.PENDING,
            provider="stripe",
            provider_id=session.id,
            raw_event={"kind": "checkout_session_created"},
        )

        invoice.provider = "stripe"
        invoice.provider_id = session.id
        invoice.save(update_fields=["provider", "provider_id", "updated_at"])

        ActivityLog.objects.create(
            project=project,
            action_text=f"Marketplace checkout session initiated for {service_title} ({tier_title})."
        )

        response_data = {"url": session.url}

        if user_created:
            refresh = RefreshToken.for_user(user)
            refresh["username"] = user.username
            refresh["email"] = user.email
            refresh["is_staff"] = user.is_staff
            response_data["access"] = str(refresh.access_token)
            response_data["refresh"] = str(refresh)

        return Response(response_data, status=status.HTTP_201_CREATED)


# ─── Admin Global Billing Endpoints ───────────────────────────────────────────

class AdminGlobalInvoiceListView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceSerializer
    queryset = Invoice.objects.select_related("project__client__user").prefetch_related("items").all().order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(status=Invoice.Status.DRAFT)


class AdminGlobalInvoiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceSerializer
    queryset = Invoice.objects.select_related("project__client__user").prefetch_related("items").all()


class AdminGlobalInvoiceMarkPaidView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, pk):
        invoice = get_object_or_404(Invoice, pk=pk)
        invoice.status = Invoice.Status.PAID
        invoice.paid_at = timezone.now()
        if not invoice.issued_at:
            invoice.issued_at = invoice.paid_at
        invoice.save(update_fields=["status", "paid_at", "issued_at", "updated_at"])
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


class AdminGlobalInvoiceMarkUnpaidView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, pk):
        invoice = get_object_or_404(Invoice, pk=pk)
        invoice.paid_at = None
        invoice.status = Invoice.Status.SENT if invoice.issued_at else Invoice.Status.DRAFT
        invoice.provider = ""
        invoice.provider_id = ""
        invoice.save(update_fields=["status", "paid_at", "provider", "provider_id", "updated_at"])
        invoice.payments.filter(status__in=[Payment.Status.SUCCEEDED, Payment.Status.PENDING]).update(status=Payment.Status.FAILED)
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


class AdminGlobalInvoiceSendView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, pk):
        invoice = get_object_or_404(Invoice, pk=pk)
        if invoice.status == Invoice.Status.DRAFT:
            invoice.status = Invoice.Status.SENT
        if not invoice.issued_at:
            invoice.issued_at = timezone.now()
        invoice.save(update_fields=["status", "issued_at", "updated_at"])
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


class AdminGlobalInvoiceItemListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceItemSerializer

    def get_queryset(self):
        return InvoiceItem.objects.filter(invoice__id=self.kwargs["invoice_id"]).order_by("id")

    def perform_create(self, serializer):
        invoice = get_object_or_404(Invoice, id=self.kwargs["invoice_id"])
        serializer.save(invoice=invoice)


class AdminGlobalInvoiceItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = InvoiceItemSerializer

    def get_queryset(self):
        return InvoiceItem.objects.filter(invoice__id=self.kwargs["invoice_id"])


class AdminGlobalProposalListView(generics.ListAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ProposalSerializer
    queryset = Proposal.objects.select_related("project__client__user").all().order_by("-created_at")


class AdminGlobalPaymentListView(generics.ListAPIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = PaymentSerializer
    queryset = Payment.objects.select_related("invoice__project__client__user").all().order_by("-created_at")


class AdminGlobalBillingStatsView(APIView):
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request):
        total_collected = Invoice.objects.filter(status=Invoice.Status.PAID).aggregate(total=Sum("amount_total_cents"))["total"] or 0
        total_outstanding = Invoice.objects.filter(status__in=[Invoice.Status.SENT, Invoice.Status.DRAFT]).aggregate(total=Sum("amount_total_cents"))["total"] or 0
        total_pending = Payment.objects.filter(status=Payment.Status.PENDING).aggregate(total=Sum("amount_cents"))["total"] or 0

        invoice_status_counts = Invoice.objects.values("status").annotate(count=Count("status"))
        proposal_status_counts = Proposal.objects.values("status").annotate(count=Count("status"))

        unpaid_count = Invoice.objects.filter(status__in=[Invoice.Status.SENT, Invoice.Status.DRAFT]).count()
        new_proposals_count = Proposal.objects.filter(status=Proposal.Status.SENT).count()
        unhandled_count = unpaid_count + new_proposals_count

        recent_payments = Payment.objects.select_related("invoice__project__client__user").all().order_by("-created_at")[:5]

        return Response({
            "total_collected_cents": total_collected,
            "total_outstanding_cents": total_outstanding,
            "total_pending_cents": total_pending,
            "invoice_counts": {item["status"]: item["count"] for item in invoice_status_counts},
            "proposal_counts": {item["status"]: item["count"] for item in proposal_status_counts},
            "unhandled_count": unhandled_count,
            "unpaid_count": unpaid_count,
            "new_proposals_count": new_proposals_count,
            "recent_payments": PaymentSerializer(recent_payments, many=True).data
        })