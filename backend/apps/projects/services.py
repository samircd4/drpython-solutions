"""Project lifecycle rules: stage (board column) and status (lifecycle) stay in step.

- Stage "Complete" and status "completed" always go together, whichever one a request changes.
- Reopening a completed project (status back to open, or its card dragged out of Complete) makes it
  active again and clears `completed_at`.
- Staff can move any project to any stage and set any status. For sellers a completed or
  cancelled project is locked: its stage cannot change until staff reopen it.
- Every stage or status change is written to the activity log.
- When a project becomes completed, the client gets a chat message from whoever completed it.
- Reviews: the project's client reviews it once it is completed; the assigned seller reviews the
  client after that. Each side reviews once.

Approval and delivery (phase 9):

- A paid marketplace order starts in `needs_approval`, assigned to the service's seller, who
  approves it (→ active) or declines it (→ cancelled, with a reason; staff refund by hand).
- A signed-in client's start-project request starts in `needs_approval` with no seller; staff
  assign one and approve it. Staff can approve or decline any project.
- The seller (or staff) marks an active project `delivered`; the client accepts the delivery
  (→ completed), or staff close it.
"""

import logging

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.notifications import services as notifications

from .models import ActivityLog, Project, ProjectReview, SellerReview

COMPLETE_STAGE = "Complete"
REOPEN_STAGE = "QA"  # where a reopened project lands when only its status changed (last working column)
CLOSED_STATUSES = ("completed", "cancelled")
OPEN_STATUSES = ("needs_approval", "active", "on_hold", "delivered")
# Statuses a seller may set with a plain PATCH. Approving, declining and delivering have their own
# actions, and only the client (accepting the delivery) or staff complete a project.
SELLER_PATCH_STATUSES = ("active", "on_hold", "cancelled")

logger = logging.getLogger(__name__)

_STAGE_LABELS = dict(Project.STAGE_CHOICES)
_STATUS_LABELS = dict(Project.STATUS_CHOICES)


def _person(user):
    if user is None:
        return "Unassigned"
    return user.get_full_name() or user.username


def _log(project, text):
    ActivityLog.objects.create(project=project, action_text=text)


def check_stage_change(project, new_stage=None, new_status=None):
    """For non-staff: raise ValidationError if the update would move a locked project to another stage.

    The edit form always sends `stage`, so only an actual change is rejected. Reopening
    (status back to active/on hold) in the same request unlocks the move.
    """
    if new_stage is None or new_stage == project.stage:
        return
    status_after = new_status or project.status
    if project.status in CLOSED_STATUSES and status_after in CLOSED_STATUSES:
        raise ValidationError(
            {"stage": [f"This project is {_STATUS_LABELS[project.status].lower()}. Only an admin can move it now."]}
        )


def check_seller_status_change(project, new_status, new_stage=None):
    """A seller's PATCH can't approve, decline, deliver or complete: those have their own actions."""
    if new_stage == COMPLETE_STAGE and project.stage != COMPLETE_STAGE:
        raise ValidationError({"stage": ["Mark the project delivered instead. The client accepts it to complete it."]})
    if new_status is None or new_status == project.status:
        return
    if project.status == "needs_approval":
        raise ValidationError({"status": ["Approve or decline this project first."]})
    if new_status not in SELLER_PATCH_STATUSES:
        if new_status == "completed":
            raise ValidationError({"status": ["Mark the project delivered instead. The client accepts it to complete it."]})
        raise ValidationError({"status": [f"Use the {_STATUS_LABELS[new_status].lower()} action instead."]})


def _notify_client_completed(project, actor):
    """Post a fixed completion notice into the client's support thread once the update commits.

    It is a system message: whoever completed the project (staff or the seller), the notice
    comes from Dr Python, not from that person.
    """
    from apps.chat.models import ChatMessage
    from apps.chat.services import create_chat_message, support_thread_for

    client_user = getattr(project.client, "user", None)
    if not client_user:
        return
    text = (
        f'Good news: your project "{project.title}" ({project.id}) is complete. '
        "You can see the final deliverables and leave a review from your dashboard."
    )

    def send():
        try:
            thread = support_thread_for(client_user, create=True)
            create_chat_message(thread, None, text, role=ChatMessage.Role.SYSTEM)
        except Exception:  # the project is already saved; a failed notice must not turn it into a 500
            logger.exception("Could not send the completion message for project %s", project.id)

    transaction.on_commit(send)


def sync_stage_and_status(project, old_stage, old_status, actor=None, notify=True):
    """After a save: keep stage "Complete" and status "completed" together, log what changed,
    and tell the client in chat when the project has just been completed."""
    stage_moved = project.stage != old_stage
    status_changed = project.status != old_status
    if project.status == "completed" and status_changed and project.stage != COMPLETE_STAGE:
        project.stage = COMPLETE_STAGE  # completed → card goes to Complete
    elif project.stage == COMPLETE_STAGE and stage_moved and project.status != "completed":
        project.status = "completed"  # card dropped on Complete → completed
    elif old_status == "completed" and project.status == "completed" and stage_moved:
        project.status = "active"  # completed card dragged out of Complete → reopened
    elif old_status == "completed" and status_changed and project.stage == COMPLETE_STAGE:
        project.stage = REOPEN_STAGE  # reopened from the status menu → back to the last working column
    if project.status != "completed":
        project.completed_at = None
    project.save()  # save() stamps completed_at when status is completed

    if project.stage != old_stage:
        _log(project, f"Stage: {_STAGE_LABELS.get(old_stage, old_stage)} → {_STAGE_LABELS.get(project.stage, project.stage)}.")
    if project.status != old_status:
        _log(project, f"Status: {_STATUS_LABELS.get(old_status, old_status)} → {_STATUS_LABELS.get(project.status, project.status)}.")
    if actor is not None and old_status != "completed" and project.status == "completed":
        _notify_client_completed(project, actor)
    if notify:
        notifications.project_changed(project, old_stage, old_status, actor=actor)


@transaction.atomic
def save_project_update(serializer, *, staff, actor=None):
    """Save a staff or seller PATCH (ProjectAdminWriteSerializer or its seller subset) under the lifecycle rules."""
    project = serializer.instance
    old_stage, old_status = project.stage, project.status
    old_seller = project.assigned_to
    data = serializer.validated_data
    if not staff:
        check_seller_status_change(project, data.get("status"), data.get("stage"))
        check_stage_change(project, data.get("stage"), data.get("status"))

    project = serializer.save()
    sync_stage_and_status(project, old_stage, old_status, actor=actor)

    if "assigned_to" in data and project.assigned_to != old_seller:
        _log(project, f"Seller: {_person(old_seller)} → {_person(project.assigned_to)}.")

    other = set(data) - {"stage", "status", "assigned_to"}
    if other:
        _log(project, f"Project '{project.title}' details updated.")
    return project


@transaction.atomic
def cancel_project_by_client(project):
    """A client may cancel their project while it is open, except once it is delivered (they accept
    it instead) or while a paid order waits for approval (money is involved: they ask support)."""
    if project.status not in OPEN_STATUSES or project.status == "delivered":
        raise ValidationError({"status": [f"A {_STATUS_LABELS[project.status].lower()} project cannot be cancelled."]})
    if project.status == "needs_approval" and project.paid_amount > 0:
        raise ValidationError(
            {"status": ["This order is paid and waiting for the seller. Message Dr Python Support to cancel it."]}
        )
    old_status = project.status
    project.status = "cancelled"
    project.save(update_fields=["status", "updated_at"])
    _log(project, f"Status: {_STATUS_LABELS[old_status]} → Cancelled (by the client).")
    notifications.project_cancelled_by_client(project)
    return project


@transaction.atomic
def submit_client_review(project, user, validated):
    """The project's own client reviews it, once, after it is completed."""
    if project.status != "completed":
        raise ValidationError({"detail": "You can review this project once it is completed."})
    if ProjectReview.objects.filter(project=project).exists():
        raise ValidationError({"detail": "You have already reviewed this project."})
    review = ProjectReview.objects.create(project=project, **validated)
    if project.service:
        try:
            project.service.update_rating_and_reviews_count()
        except Exception:
            logger.exception("Could not refresh the rating of service %s", project.service_id)
    _log(project, f"Client submitted review ({review.average_rating}★).")
    notifications.client_reviewed(project, review)
    return review


@transaction.atomic
def submit_seller_review(project, user, validated):
    """The assigned seller reviews the client, once, after the client has reviewed the project."""
    if not ProjectReview.objects.filter(project=project).exists():
        raise ValidationError({"detail": "You can review the client once they have reviewed this project."})
    if SellerReview.objects.filter(project=project).exists():
        raise ValidationError({"detail": "You have already reviewed this client."})
    review = SellerReview.objects.create(project=project, seller=user, **validated)
    _log(project, f"Seller reviewed the client ({review.average_rating}★).")
    notifications.seller_reviewed(project, review)
    return review


# ── Approval and delivery ──────────────────────────────────────────────────────

def _can_act_as_seller(project, actor):
    return actor is not None and (actor.is_staff or (project.assigned_to_id is not None and project.assigned_to_id == actor.pk))


def _set_status(project, new_status, actor, note, notify=True):
    old_stage, old_status = project.stage, project.status
    project.status = new_status
    sync_stage_and_status(project, old_stage, old_status, actor=actor, notify=notify)
    if note:
        _log(project, note)
    return project


@transaction.atomic
def approve_project(project, actor, *, assigned_to=None):
    """needs_approval → active. The assigned seller or staff; staff may assign the seller in the same step."""
    project = Project.objects.select_for_update().get(pk=project.pk)
    if project.status != "needs_approval":
        raise ValidationError({"detail": "Only a project that needs approval can be approved."})
    if not _can_act_as_seller(project, actor):
        raise ValidationError({"detail": "Only the assigned seller or staff can approve this project."})
    if assigned_to is not None:
        if not actor.is_staff:
            raise ValidationError({"assigned_to": ["Only staff can assign a seller."]})
        old_seller = project.assigned_to
        project.assigned_to = assigned_to
        if old_seller != assigned_to:
            _log(project, f"Seller: {_person(old_seller)} → {_person(assigned_to)}.")
    if project.assigned_to_id is None:
        raise ValidationError({"assigned_to": ["Assign a seller before approving this project."]})
    return _set_status(project, "active", actor, f"Approved by {_person(actor)}.")


@transaction.atomic
def decline_project(project, actor, reason):
    """needs_approval → cancelled, with a reason. A paid order is refunded by staff in Stripe."""
    project = Project.objects.select_for_update().get(pk=project.pk)
    if project.status != "needs_approval":
        raise ValidationError({"detail": "Only a project that needs approval can be declined."})
    if not _can_act_as_seller(project, actor):
        raise ValidationError({"detail": "Only the assigned seller or staff can decline this project."})
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError({"reason": ["Say why, so the client and the team know."]})
    note = f"Declined by {_person(actor)}: {reason}"
    if project.paid_amount > 0:
        note += f" (paid ${project.paid_amount:,.2f}: refund due)"
    _set_status(project, "cancelled", actor, note, notify=False)  # one notice, with the reason
    notifications.project_declined(project, reason)
    return project


@transaction.atomic
def mark_delivered(project, actor):
    """active → delivered, by the assigned seller or staff."""
    project = Project.objects.select_for_update().get(pk=project.pk)
    if project.status != "active":
        raise ValidationError({"detail": "Only an active project can be marked delivered."})
    if not _can_act_as_seller(project, actor):
        raise ValidationError({"detail": "Only the assigned seller or staff can deliver this project."})
    return _set_status(project, "delivered", actor, f"Delivered by {_person(actor)}.")


@transaction.atomic
def accept_delivery(project, client_user):
    """delivered → completed, by the project's client."""
    project = Project.objects.select_for_update().get(pk=project.pk)
    if project.status != "delivered":
        raise ValidationError({"detail": "Only a delivered project can be accepted."})
    return _set_status(project, "completed", client_user, "The client accepted the delivery.")


_UNSET = object()


@transaction.atomic
def update_brief_by_client(project, *, description=_UNSET, deadline=_UNSET):
    """While a project waits for approval its client can still write or change the brief and deadline
    (a paid order has none until the client adds it after paying). Omitted fields stay as they are."""
    if project.status != "needs_approval":
        raise ValidationError({"detail": "The brief can only be changed before the project is approved."})
    fields = []
    if description is not _UNSET:
        project.description = description
        fields.append("description")
    if deadline is not _UNSET:
        project.deadline = deadline
        fields.append("deadline")
    if fields:
        project.save(update_fields=[*fields, "updated_at"])
        _log(project, "The client updated the brief.")
    return project


PROJECT_REQUEST_MILESTONES = ("Project Initiation", "Requirement Analysis", "Milestone Dev Phase", "QA & Delivery")


@transaction.atomic
def create_client_project_request(client_profile, *, kind, description, budget="", timeline=""):
    """A signed-in client's /start-project request: a project waiting for staff to approve it.

    There is no price yet (value 0); budget and timeline go into the description, as they did on the lead.
    """
    from .models import Milestone

    extra = [line for line in (budget and f"Budget: {budget}", timeline and f"Timeline: {timeline}") if line]
    body = description.strip() + (("\n\n" + "\n".join(extra)) if extra else "")
    project = Project.objects.create(
        client=client_profile,
        title=f"{kind} Project",
        description=body,
        status="needs_approval",
        stage="Analysis",
        priority="Medium",
    )
    for index, label in enumerate(PROJECT_REQUEST_MILESTONES, start=1):
        Milestone.objects.create(project=project, label=label, order_index=index)
    _log(project, f"Project requested by the client ({project.id}). Waiting for approval.")
    return project
