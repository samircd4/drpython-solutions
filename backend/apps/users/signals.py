"""Keep SellerProfile.rating / reviews_count in step with client reviews."""

from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver

from apps.projects.models import Project, ProjectReview
from apps.users.services import recompute_rating_for_user


@receiver(post_save, sender=ProjectReview)
@receiver(post_delete, sender=ProjectReview)
def _review_changed(sender, instance, **kwargs):
    project = Project.objects.filter(pk=instance.project_id).only("assigned_to_id").first()
    if project:
        recompute_rating_for_user(project.assigned_to_id)


@receiver(pre_save, sender=Project)
def _remember_assignee(sender, instance, **kwargs):
    if instance.pk:
        instance._previous_assignee_id = (
            Project.objects.filter(pk=instance.pk).values_list("assigned_to_id", flat=True).first()
        )


@receiver(post_save, sender=Project)
def _assignee_changed(sender, instance, created, **kwargs):
    """A reviewed project moving to another seller moves its review with it."""
    previous = getattr(instance, "_previous_assignee_id", None)
    if created or previous == instance.assigned_to_id:
        return
    if not ProjectReview.objects.filter(project_id=instance.pk).exists():
        return
    recompute_rating_for_user(previous)
    recompute_rating_for_user(instance.assigned_to_id)
