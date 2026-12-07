"""Billing business logic (ADR-0011).

Marketplace checkout: the server decides the service, tier and amount. Nothing
price-related is ever read from the request body (risk R2), and guest accounts
are created with an unusable password (risk R1).
"""

import logging
from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from rest_framework.exceptions import APIException, NotFound, ValidationError

from apps.projects.models import ActivityLog, Milestone, Project
from apps.services.models import Service
from apps.users.models import ClientProfile

from .models import Invoice, InvoiceItem, Payment, Proposal

logger = logging.getLogger(__name__)

try:  # optional at runtime until deps installed
    import stripe  # type: ignore
except Exception:  # pragma: no cover
    stripe = None


# Orders at or above this amount pay a deposit first.
DEPOSIT_THRESHOLD_CENTS = 100_00
DEPOSIT_PERCENTAGE = 50


class AccountExists(APIException):
    status_code = 409
    default_detail = "An account with this email already exists. Please sign in to place your order."
    default_code = "account_exists"


class CheckoutUnavailable(APIException):
    status_code = 503
    default_detail = "Online payment is not available right now."
    default_code = "checkout_unavailable"


@dataclass(frozen=True)
class TierPrice:
    key: str
    title: str
    amount_cents: int


def get_published_service(identifier) -> Service:
    """Look up a published service by id or slug, or raise 404."""
    if not identifier:
        raise ValidationError({"service": ["This field is required."]})
    service = Service.objects.live().filter(
        Q(slug=str(identifier)) | Q(id=str(identifier))
    ).first()
    if not service:
        raise NotFound("Service not found.")
    return service


def resolve_tier_price(service: Service, tier_key) -> TierPrice:
    """Return the server-side title and price (in cents) of one tier of a service."""
    tiers = service.tiers if isinstance(service.tiers, dict) else {}
    key = str(tier_key or "").strip().lower()
    tier = tiers.get(key)
    if not key or not isinstance(tier, dict):
        raise ValidationError({"tier": ["Unknown tier for this service."]})

    try:
        price = Decimal(str(tier.get("price")))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({"tier": ["This tier has no valid price."]})
    if not price.is_finite() or price <= 0:
        raise ValidationError({"tier": ["This tier has no valid price."]})

    amount_cents = int((price * 100).quantize(Decimal("1")))
    title = str(tier.get("title") or tier.get("name") or key.capitalize())
    return TierPrice(key=key, title=title, amount_cents=amount_cents)


def amount_due_now_cents(total_cents: int) -> int:
    """Deposit rule: orders of $100 or more pay 50% upfront, smaller ones pay in full."""
    if total_cents >= DEPOSIT_THRESHOLD_CENTS:
        return total_cents * DEPOSIT_PERCENTAGE // 100
    return total_cents


def _unique_username(email: str) -> str:
    User = get_user_model()
    base = (email.split("@")[0] or "client")[:140]
    username, suffix = base, 1
    while User.objects.filter(username=username).exists():
        username = f"{base}{suffix}"
        suffix += 1
    return username


def create_guest_client(name: str, email: str):
    """Create a new client account for a guest order.

    The account has an unusable password; the buyer sets one from the dashboard.
    If the email is already registered, the buyer must sign in instead, so a guest
    can never attach orders to someone else's account.
    """
    User = get_user_model()
    name = (name or "").strip()
    email = (email or "").strip()
    if not name or not email:
        raise ValidationError({"detail": "Name and email are required for guest checkout."})
    if User.objects.filter(email__iexact=email).exists():
        raise AccountExists()

    first, _, last = name.partition(" ")
    user = User.objects.create_user(
        username=_unique_username(email),
        email=email,
        password=None,  # unusable password (R1)
        first_name=first[:150],
        last_name=last[:150],
    )
    profile, _ = ClientProfile.objects.get_or_create(
        user=user, defaults={"company_name": f"{name}'s Personal Account"}
    )
    return user, profile


def frontend_base_url(request) -> str:
    base = (getattr(settings, "FRONTEND_BASE_URL", "") or "").rstrip("/")
    if base:
        return base
    origin = (request.META.get("HTTP_ORIGIN") or "").rstrip("/")
    referer = (request.META.get("HTTP_REFERER") or "").rstrip("/")
    return origin or (referer.split("/services")[0] if "/services" in referer else referer) or "http://localhost:3000"


@transaction.atomic
def create_marketplace_checkout(
    *,
    user,
    client_profile,
    service: Service,
    tier: TierPrice,
    requirements: str = "",
    deadline: date | None = None,
    base_url: str,
):
    """Create the project, invoice and Stripe Checkout session for a marketplace order.

    Returns the Stripe session. Raises CheckoutUnavailable when Stripe is not set up,
    and ValidationError when Stripe rejects the session (the transaction rolls back).
    """
    secret_key = getattr(settings, "STRIPE_SECRET_KEY", "") or ""
    if not secret_key or stripe is None:
        raise CheckoutUnavailable()

    due_cents = amount_due_now_cents(tier.amount_cents)
    is_deposit = due_cents != tier.amount_cents
    label = f"{service.title} ({tier.title})"

    project = Project.objects.create(
        client=client_profile,
        title=label,
        description=requirements or "",
        value=Decimal(tier.amount_cents) / 100,
        deadline=deadline,
        stage="Analysis",
        priority="Medium",
    )
    for index, milestone in enumerate(
        ["Project Initiation", "Requirement Analysis", "Milestone Dev Phase", "QA & Delivery"], start=1
    ):
        Milestone.objects.create(project=project, label=milestone, order_index=index)

    invoice = Invoice.objects.create(
        project=project, status=Invoice.Status.DRAFT, currency="usd", amount_total_cents=0
    )
    description = (
        f"Security Deposit ({DEPOSIT_PERCENTAGE}%) for {label}" if is_deposit else f"Full Payment for {label}"
    )
    InvoiceItem.objects.create(
        invoice=invoice, description=description, quantity=1, unit_amount_cents=due_cents
    )
    invoice.ensure_number()
    invoice.save()

    stripe.api_key = secret_key
    try:
        session = stripe.checkout.Session.create(
            mode="payment",
            payment_method_types=getattr(settings, "STRIPE_PAYMENT_METHOD_TYPES", None) or ["card"],
            success_url=f"{base_url}/dashboard/billing?checkout=success&invoice={invoice.id}&sessionId={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{base_url}/dashboard/billing?checkout=cancel&invoice={invoice.id}",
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
                        "unit_amount": due_cents,
                        "product_data": {
                            "name": f"{service.title} - {tier.title}",
                            "description": description,
                        },
                    },
                }
            ],
        )
    except Exception:
        # Stripe error text can include account details; keep it in the server log only.
        logger.exception("Stripe checkout session creation failed for invoice %s", invoice.id)
        raise ValidationError({"detail": "Could not start the payment. Please try again later."})

    Payment.objects.create(
        invoice=invoice,
        amount_cents=due_cents,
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
        project=project, action_text=f"Marketplace checkout session initiated for {label}."
    )
    return session


# â”€â”€â”€ Seller edits on their projects' documents (risk R18) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

SELLER_EDITABLE_PROPOSAL = (Proposal.Status.DRAFT, Proposal.Status.SENT)


def assert_seller_can_edit_proposal(proposal: Proposal) -> None:
    """Draft and sent proposals can be reworded; an answered one is the record of what was agreed."""
    if proposal.status not in SELLER_EDITABLE_PROPOSAL:
        raise ValidationError({"detail": f"This proposal was {proposal.status}, so it can't be changed."})


def assert_seller_can_replace_proposal(proposal: Proposal) -> None:
    """Sending a new proposal rewrites the project's latest one, but never an accepted one."""
    if proposal.status == Proposal.Status.ACCEPTED:
        raise ValidationError({"detail": "The client already accepted this project's proposal, so it can't be replaced."})


def assert_seller_can_delete_proposal(proposal: Proposal) -> None:
    if proposal.status != Proposal.Status.DRAFT:
        raise ValidationError({"detail": "Only a draft proposal can be deleted."})


def assert_seller_can_edit_invoice(invoice: Invoice) -> None:
    """Lines, notes and due date change only while the invoice is unpaid and no checkout is open."""
    if invoice.status in (Invoice.Status.PAID, Invoice.Status.VOID):
        raise ValidationError({"detail": f"This invoice is {invoice.status}, so it can't be changed."})
    if invoice.payments.filter(status=Payment.Status.PENDING).exists():
        raise ValidationError({"detail": "The client has started paying this invoice, so it can't be changed now."})


def assert_seller_can_delete_invoice(invoice: Invoice) -> None:
    if invoice.status != Invoice.Status.DRAFT:
        raise ValidationError({"detail": "Only a draft invoice can be deleted."})
