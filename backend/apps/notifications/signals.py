"""Fire billing and milestone notifications on status transitions.

Invoices and proposals change status in many views (admin, seller, client respond, Stripe webhook
and sync), so the transition is detected here once instead of at every call site. `pre_save`
remembers the stored value; `post_save` compares. `QuerySet.update()` skips signals, and nothing
changes these statuses that way.
"""

import functools
import logging

from django.db import transaction
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from apps.billing.models import Invoice, Proposal
from apps.projects.models import Milestone

from . import services

logger = logging.getLogger(__name__)


def _safe(handler):
    """A notice must never break the save that triggered it (a payment, the Stripe webhook).

    The write runs in a savepoint, so a failure rolls back only the notice, not the caller's transaction.
    """
    @functools.wraps(handler)
    def wrapper(sender, instance, **kwargs):
        try:
            with transaction.atomic():
                handler(sender, instance, **kwargs)
        except Exception:
            logger.exception("Could not create a notification for %s %s", sender.__name__, instance.pk)
    return wrapper


def _remember(instance, field):
    if instance.pk is None:
        setattr(instance, f"_notif_old_{field}", None)
        return
    old = type(instance).objects.filter(pk=instance.pk).values_list(field, flat=True).first()
    setattr(instance, f"_notif_old_{field}", old)


def _changed_to(instance, field, value):
    old = getattr(instance, f"_notif_old_{field}", None)
    return getattr(instance, field) == value and old != value


@receiver(pre_save, sender=Invoice)
def _invoice_pre(sender, instance, **kwargs):
    _remember(instance, "status")


@receiver(post_save, sender=Invoice)
@_safe
def _invoice_post(sender, instance, raw=False, **kwargs):
    if raw:
        return
    if _changed_to(instance, "status", Invoice.Status.SENT):
        services.invoice_sent(instance)
    elif _changed_to(instance, "status", Invoice.Status.PAID):
        services.invoice_paid(instance)


@receiver(pre_save, sender=Proposal)
def _proposal_pre(sender, instance, **kwargs):
    _remember(instance, "status")


@receiver(post_save, sender=Proposal)
@_safe
def _proposal_post(sender, instance, raw=False, **kwargs):
    if raw:
        return
    if _changed_to(instance, "status", Proposal.Status.SENT):
        services.proposal_sent(instance)
    elif _changed_to(instance, "status", Proposal.Status.ACCEPTED):
        services.proposal_responded(instance, accepted=True)
    elif _changed_to(instance, "status", Proposal.Status.REJECTED):
        services.proposal_responded(instance, accepted=False)


@receiver(pre_save, sender=Milestone)
def _milestone_pre(sender, instance, **kwargs):
    _remember(instance, "done")


@receiver(post_save, sender=Milestone)
@_safe
def _milestone_post(sender, instance, created=False, raw=False, **kwargs):
    # A milestone created already done is setup, not progress.
    if raw or created:
        return
    if _changed_to(instance, "done", True):
        services.milestone_completed(instance)
