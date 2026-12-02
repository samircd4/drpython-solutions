"""Project lifecycle rules: stage (board column) and status (lifecycle) stay in step.

- Stage "Complete" and status "completed" always go together, whichever one a request changes.
- Reopening a completed project (status back to open, or its card dragged out of Complete) makes it
  active again and clears `completed_at`.
- Staff can move any project to any stage and set any status. For sellers a completed or
  cancelled project is locked: its stage cannot change until staff reopen it.
- Every stage or status change is written to the activity log.
"""

from django.db import transaction
from rest_framework.exceptions import ValidationError

from .models import ActivityLog, Project

COMPLETE_STAGE = "Complete"
REOPEN_STAGE = "QA"  # where a reopened project lands when only its status changed (last working column)
CLOSED_STATUSES = ("completed", "cancelled")
OPEN_STATUSES = ("active", "on_hold")

_STAGE_LABELS = dict(Project.STAGE_CHOICES)
_STATUS_LABELS = dict(Project.STATUS_CHOICES)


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


def sync_stage_and_status(project, old_stage, old_status):
    """After a save: keep stage "Complete" and status "completed" together, then log what changed."""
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


@transaction.atomic
def save_project_update(serializer, *, staff):
    """Save a staff or seller PATCH (ProjectAdminWriteSerializer or its seller subset) under the lifecycle rules."""
    project = serializer.instance
    old_stage, old_status = project.stage, project.status
    data = serializer.validated_data
    if not staff:
        check_stage_change(project, data.get("stage"), data.get("status"))

    project = serializer.save()
    sync_stage_and_status(project, old_stage, old_status)

    other = set(data) - {"stage", "status"}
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
    return project
