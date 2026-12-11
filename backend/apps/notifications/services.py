"""In-app notifications for the client and seller dashboards.

`notify()` writes one notice. The event helpers below decide who hears about what:

- the project's client (buyer dashboard): invoice sent or paid, proposal sent, project stage or
  status changed by someone else, milestone completed, the seller's review of them;
- the assigned seller (seller dashboard): invoice paid, proposal answered, project cancelled by the
  client, the client's review.

Staff are never notified here: the admin area has its own unread counts. Nobody is told about
their own action. Billing and milestone events are fired from `signals.py` on status changes, so
every path (admin, seller, client, Stripe webhook) is covered; project and review events are called
from `apps.projects.services`.
"""

import logging

from django.db import transaction
from django.utils import timezone

from .models import Notification

logger = logging.getLogger(__name__)

Role = Notification.Role
Kind = Notification.Kind


def notify(recipient, role, kind, title, body="", link=""):
    """Create a notice. Returns None when there is no recipient or the write fails.

    Called inside project, review and billing transactions: the insert runs in a savepoint and a
    failure is logged, so a notice can never undo or break the change it reports.
    """
    if recipient is None:
        return None
    try:
        with transaction.atomic():
            return Notification.objects.create(
                recipient=recipient, role=role, kind=kind, title=title[:200], body=body[:500], link=link[:300]
            )
    except Exception:
        logger.exception("Could not create a %s notification for user %s", kind, recipient.pk)
        return None


# ── Recipients ────────────────────────────────────────────────────────────────

def client_user(project):
    client = getattr(project, "client", None)
    return getattr(client, "user", None)


def seller_user(project):
    """The assigned seller, or None when nobody or a staff member is assigned."""
    user = getattr(project, "assigned_to", None)
    if user is None or user.is_staff or not user.is_seller:
        return None
    return user


def _money(cents, currency="usd"):
    return f"{(currency or 'usd').upper()} {cents / 100:,.2f}"


def _project_link(project):
    return f"/dashboard/projects/{project.pk}"


BILLING_LINK = "/dashboard/billing"


# ── Billing ───────────────────────────────────────────────────────────────────

def invoice_sent(invoice):
    project = invoice.project
    label = invoice.number or f"Invoice {invoice.pk}"
    notify(
        client_user(project), Role.BUYER, Kind.INVOICE_SENT,
        f"New invoice {label}",
        f"{_money(invoice.amount_total_cents, invoice.currency)} for {project.title}.",
        BILLING_LINK,
    )


def invoice_paid(invoice):
    project = invoice.project
    label = invoice.number or f"Invoice {invoice.pk}"
    amount = _money(invoice.amount_total_cents, invoice.currency)
    notify(
        client_user(project), Role.BUYER, Kind.INVOICE_PAID,
        f"Payment received for {label}", f"{amount} for {project.title}. Thank you.", BILLING_LINK,
    )
    if project.status == "needs_approval":
        # A paid marketplace order: the seller has to accept it before work starts.
        notify(
            seller_user(project), Role.SELLER, Kind.PROJECT_STATUS,
            "New order awaiting your approval", f"{project.title}: {amount} paid. Approve or decline it.",
            _project_link(project),
        )
    else:
        notify(
            seller_user(project), Role.SELLER, Kind.INVOICE_PAID,
            f"{label} was paid", f"{amount} for {project.title}.", _project_link(project),
        )


def proposal_sent(proposal):
    project = proposal.project
    notify(
        client_user(project), Role.BUYER, Kind.PROPOSAL_SENT,
        f"New proposal: {proposal.title}", f"For {project.title}. Review it and accept or decline.", BILLING_LINK,
    )


def proposal_responded(proposal, accepted):
    project = proposal.project
    verb = "accepted" if accepted else "declined"
    notify(
        seller_user(project), Role.SELLER, Kind.PROPOSAL_RESPONDED,
        f"Proposal {verb}", f"The client {verb} \"{proposal.title}\" on {project.title}.", _project_link(project),
    )


# ── Projects ──────────────────────────────────────────────────────────────────

def project_changed(project, old_stage, old_status, actor=None):
    """Stage or status changed by staff or the seller: tell the client, and the seller if staff did it."""
    if project.stage == old_stage and project.status == old_status:
        return
    if project.status != old_status:
        title = f"{project.title} is now {project.get_status_display().lower()}"
    else:
        title = f"{project.title} moved to {project.get_stage_display()}"
    body = f"Project {project.pk}."
    client = client_user(project)
    if client is not None and client != actor:
        notify(client, Role.BUYER, Kind.PROJECT_STATUS, title, body, _project_link(project))
    seller = seller_user(project)
    if seller is not None and seller != actor:
        notify(seller, Role.SELLER, Kind.PROJECT_STATUS, title, body, _project_link(project))


def project_declined(project, reason):
    """The seller or staff declined a project that needed approval: tell the client why."""
    body = f"Reason: {reason}"
    if project.paid_amount > 0:
        body += " Your payment will be refunded."
    notify(client_user(project), Role.BUYER, Kind.PROJECT_STATUS, f"{project.title} was declined", body, _project_link(project))


def project_cancelled_by_client(project):
    notify(
        seller_user(project), Role.SELLER, Kind.PROJECT_STATUS,
        f"{project.title} was cancelled", f"The client cancelled project {project.pk}.", _project_link(project),
    )


def milestone_completed(milestone):
    project = milestone.project
    # post_save runs before Milestone.save() recalculates project.progress, so count here.
    total = project.milestones.count()
    done = project.milestones.filter(done=True).count()
    notify(
        client_user(project), Role.BUYER, Kind.MILESTONE_UPDATED,
        f"Milestone done: {milestone.label}", f"{done} of {total} milestones done on {project.title}.", _project_link(project),
    )


def client_reviewed(project, review):
    notify(
        seller_user(project), Role.SELLER, Kind.REVIEW_RECEIVED,
        f"New review: {review.average_rating}★", f"The client reviewed {project.title}.", _project_link(project),
    )


def seller_reviewed(project, review):
    notify(
        client_user(project), Role.BUYER, Kind.REVIEW_RECEIVED,
        f"Your seller reviewed you: {review.average_rating}★", f"For {project.title}.", _project_link(project),
    )


# ── Chat ──────────────────────────────────────────────────────────────────────

def chat_link(thread):
    return f"/dashboard/comms?thread={thread.pk}"


def chat_message(thread, recipient, role, sender_name, text):
    """A client or seller wrote in a direct conversation. One unread notice per conversation:
    while the last one is still unread, later messages don't add another."""
    link = chat_link(thread)
    if Notification.objects.filter(
        recipient=recipient, role=role, kind=Kind.CHAT_MESSAGE, link=link, read_at__isnull=True
    ).exists():
        return None
    preview = " ".join((text or "Sent an attachment").split())
    return notify(recipient, role, Kind.CHAT_MESSAGE, f"New message from {sender_name}", preview, link)


def chat_read(thread, user):
    """The user opened the conversation: its message notices are read too."""
    return Notification.objects.filter(
        recipient=user, kind=Kind.CHAT_MESSAGE, link=chat_link(thread), read_at__isnull=True
    ).update(read_at=timezone.now())


# ── Reading ───────────────────────────────────────────────────────────────────

def for_user(user, role):
    return Notification.objects.filter(recipient=user, role=role)


def unread_count(user, role):
    return for_user(user, role).filter(read_at__isnull=True).count()


def mark_read(notification):
    if notification.read_at is None:
        notification.read_at = timezone.now()
        notification.save(update_fields=["read_at"])
    return notification


def mark_all_read(user, role):
    return for_user(user, role).filter(read_at__isnull=True).update(read_at=timezone.now())
