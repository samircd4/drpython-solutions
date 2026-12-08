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
"""

import logging

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.notifications import services as notifications

from .models import ActivityLog, Project, ProjectReview, SellerReview

COMPLETE_STAGE = "Complete"
REOPEN_STAGE = "QA"  # where a reopened project lands when only its status changed (last working column)
CLOSED_STATUSES = ("completed", "cancelled")
OPEN_STATUSES = ("active", "on_hold")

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


def sync_stage_and_status(project, old_stage, old_status, actor=None):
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
    notifications.project_changed(project, old_stage, old_status, actor=actor)


@transaction.atomic
def save_project_update(serializer, *, staff, actor=None):
    """Save a staff or seller PATCH (ProjectAdminWriteSerializer or its seller subset) under the lifecycle rules."""
    project = serializer.instance
    old_stage, old_status = project.stage, project.status
    old_seller = project.assigned_to
    data = serializer.validated_data
    if not staff:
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
    """The only change a client may make to their project: cancel it while it is still open."""
    if project.status not in OPEN_STATUSES:
        raise ValidationError({"status": [f"A {_STATUS_LABELS[project.status].lower()} project cannot be cancelled."]})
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
