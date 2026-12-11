from django.db import models
from django.db.models import Q
from apps.utils import generate_custom_id

class Project(models.Model):
    STAGE_CHOICES = [
        ("Analysis",     "Analysis"),
        ("Architecture", "Architecture"),
        ("Dev",          "Dev"),
        ("QA",           "QA"),
        ("Complete",     "Complete"),
    ]

    PRIORITY_CHOICES = [
        ("Low",      "Low"),
        ("Medium",   "Medium"),
        ("High",     "High"),
        ("Critical", "Critical"),
    ]

    # needs_approval: a paid order waiting for its seller, or a client's request waiting for staff.
    # delivered: the seller has handed the work over; the client accepts it (→ completed).
    STATUS_CHOICES = [
        ("needs_approval", "Needs approval"),
        ("active",    "Active"),
        ("on_hold",   "On Hold"),
        ("cancelled", "Cancelled"),
        ("completed", "Completed"),
        ("delivered", "Delivered"),
    ]

    id          = models.CharField(max_length=20, primary_key=True, editable=False)
    client      = models.ForeignKey(
                      "users.ClientProfile",
                      on_delete=models.CASCADE,
                      related_name="projects"
                  )
    assigned_to = models.ForeignKey(
                      "users.CustomUser",
                      on_delete=models.SET_NULL,
                      null=True, blank=True,
                      related_name="assigned_projects",
                      limit_choices_to=Q(is_staff=True) | Q(seller_profile__isnull=False)
                  )
    service     = models.ForeignKey(
                      "services.Service",
                      on_delete=models.SET_NULL,
                      null=True, blank=True,
                      related_name="projects"
                  )

    # ── Core ───────────────────────────────────────────
    title       = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    status      = models.CharField(max_length=20, choices=STATUS_CHOICES, default="active")
    stage       = models.CharField(max_length=50, choices=STAGE_CHOICES, default="Analysis")
    priority    = models.CharField(max_length=50, choices=PRIORITY_CHOICES, default="Medium")
    tags        = models.ManyToManyField("cms.TechTag", blank=True, related_name="projects")

    # ── Portfolio & Deliverable Showcase ───────────────
    portfolio_image = models.ImageField(upload_to="portfolio_images/", null=True, blank=True)
    completion_image_url = models.CharField(max_length=500, blank=True, default="")

    # ── Financials ─────────────────────────────────────
    value       = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)

    # ── Timeline ───────────────────────────────────────
    start_date  = models.DateField(null=True, blank=True)
    deadline    = models.DateField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    # ── Progress ───────────────────────────────────────
    progress    = models.IntegerField(default=0)  # 0–100, driven by milestones

    # ── Timestamps ─────────────────────────────────────
    created_at  = models.DateTimeField(auto_now_add=True)
    updated_at  = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.id:
            self.id = generate_custom_id(Project, "PRJ-", 3)
        # Auto-stamp completed_at when status flips to completed
        if self.status == "completed" and not self.completed_at:
            from django.utils import timezone
            self.completed_at = timezone.now()
        super().save(*args, **kwargs)

    def recalculate_progress(self):
        total = self.milestones.count()
        completed = self.milestones.filter(done=True).count()
        self.progress = int((completed / total) * 100) if total > 0 else 0
        type(self).objects.filter(id=self.id).update(progress=self.progress)

    @property
    def remaining_value(self):
        return self.value - self.paid_amount

    @property
    def is_overdue(self):
        from django.utils import timezone
        return (
            self.deadline and
            self.deadline < timezone.now().date() and
            self.status not in ("completed", "cancelled")
        )

    def __str__(self):
        return f"{self.id} - {self.title}"

class Milestone(models.Model):
    project = models.ForeignKey(
        Project, 
        on_delete=models.CASCADE, 
        related_name="milestones"
    )
    label = models.CharField(max_length=255)
    done = models.BooleanField(default=False)
    order_index = models.IntegerField(default=0)

    class Meta:
        ordering = ["order_index", "id"]

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        self.project.recalculate_progress()

    def delete(self, *args, **kwargs):
        project = self.project
        super().delete(*args, **kwargs)
        project.recalculate_progress()

    def __str__(self):
        return f"{self.project.id} - {self.label} ({'Done' if self.done else 'Pending'})"

class ProjectFile(models.Model):
    project = models.ForeignKey(
        Project, 
        on_delete=models.CASCADE, 
        related_name="files"
    )
    name = models.CharField(max_length=255)
    file = models.FileField(upload_to="project_files/")
    size = models.CharField(max_length=50, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.project.id} - {self.name}"

class ActivityLog(models.Model):
    # Staff-only notes are activity entries with this prefix (AdminProjectAddNoteView). Clients and
    # sellers never get them (ProjectDetailSerializer.get_activities).
    NOTE_PREFIX = "📝 Note:"

    project = models.ForeignKey(
        Project, 
        on_delete=models.CASCADE, 
        related_name="activities",
        null=True,
        blank=True
    )
    action_text = models.CharField(max_length=500)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-timestamp"]

    def __str__(self):
        proj_part = self.project.id if self.project else "GLOBAL"
        return f"[{proj_part}] {self.action_text} at {self.timestamp}"


class ProjectReview(models.Model):
    project = models.OneToOneField(
        Project,
        on_delete=models.CASCADE,
        related_name="review"
    )
    rating_communication = models.IntegerField(default=5)
    rating_quality = models.IntegerField(default=5)
    rating_timeliness = models.IntegerField(default=5)
    comment = models.TextField(blank=True)
    accept_portfolio_image = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def average_rating(self):
        return round((self.rating_communication + self.rating_quality + self.rating_timeliness) / 3.0, 1)

    def __str__(self):
        return f"Review for {self.project.id} ({self.average_rating}★)"


class SellerReview(models.Model):
    """The assigned seller's review of the client, allowed once the client has reviewed the project."""
    project = models.OneToOneField(
        Project,
        on_delete=models.CASCADE,
        related_name="seller_review",
    )
    seller = models.ForeignKey(
        "users.CustomUser",
        on_delete=models.SET_NULL,
        null=True,
        related_name="seller_reviews_given",
    )
    rating_communication = models.PositiveSmallIntegerField()
    rating_requirements = models.PositiveSmallIntegerField(help_text="How clear the brief and feedback were")
    rating_payment = models.PositiveSmallIntegerField(help_text="Paid on time")
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def average_rating(self):
        return round((self.rating_communication + self.rating_requirements + self.rating_payment) / 3.0, 1)

    def __str__(self):
        return f"Seller review for {self.project_id} ({self.average_rating}★)"
