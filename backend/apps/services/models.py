from django.db import models
from django.utils.text import slugify
from apps.utils import generate_custom_id


class ServiceCategory(models.Model):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=100, unique=True, blank=True)
    category_type = models.CharField(
        max_length=50,
        default='all',
        choices=[
            ('all', 'All / General'),
            ('service', 'Service'),
            ('project', 'Project'),
            ('portfolio', 'Portfolio'),
            ('blog', 'Blog'),
        ]
    )
    description = models.TextField(blank=True)

    class Meta:
        verbose_name_plural = "Service Categories"
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class ServiceQuerySet(models.QuerySet):
    def live(self):
        """What the public marketplace and checkout may show: published and approved."""
        return self.filter(is_published=True, approval_status=Service.Approval.APPROVED)


class Service(models.Model):
    class Approval(models.TextChoices):
        PENDING = "pending", "Pending review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Changes requested"

    objects = ServiceQuerySet.as_manager()

    id = models.CharField(
        max_length=20,
        primary_key=True,
        editable=False,
        help_text="Custom unique identifier (e.g., SVC-001)"
    )
    title = models.CharField(max_length=255)
    slug = models.SlugField(
        max_length=255,
        unique=True,
        blank=True,
        help_text="Leave blank to auto-generate from title"
    )
    category = models.ForeignKey(
        ServiceCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="services"
    )
    category_name = models.CharField(max_length=100, default="Development")
    seller_name = models.CharField(max_length=100, default="Dr Python")
    seller_user = models.ForeignKey(
        "users.CustomUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="services"
    )
    seller_profile = models.ForeignKey(
        "users.SellerProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="services"
    )
    seller_level = models.CharField(max_length=100, default="New Seller")

    rating = models.FloatField(default=0)
    reviews_count = models.IntegerField(default=0)
    
    cover_image_url = models.URLField(max_length=500, blank=True)
    cover_image = models.ImageField(upload_to="services/", blank=True, null=True)
    gallery = models.JSONField(
        default=list, 
        blank=True,
        help_text="List of image URL strings for service gallery"
    )
    badges = models.JSONField(
        default=list, 
        blank=True,
        help_text="List of badge names e.g., ['Premium', 'Pro']"
    )
    is_new = models.BooleanField(default=False)
    delivery_time = models.CharField(max_length=100, default="Up to 3 days")
    views_count = models.IntegerField(default=0)
    
    description = models.TextField(blank=True, help_text="Short summary")
    long_description = models.TextField(blank=True, help_text="Full markdown description")
    about_service = models.TextField(blank=True, help_text="High-level overview paragraph")
    
    features = models.JSONField(
        default=list, 
        blank=True,
        help_text="List of feature bullet points"
    )
    roadmap = models.JSONField(
        default=list, 
        blank=True,
        help_text="List of step dicts [{'step': 1, 'title': '...', 'desc': '...'}]"
    )
    faqs = models.JSONField(
        default=list, 
        blank=True,
        help_text="List of FAQ dicts [{'q': '...', 'a': '...'}]"
    )
    tiers = models.JSONField(
        default=dict,
        blank=True,
        help_text="Dict containing basic, standard, premium tier definitions"
    )
    
    is_featured = models.BooleanField(default=False)
    is_published = models.BooleanField(default=True)
    # Seller listings wait for staff review (apps/services/services.py); staff listings are approved on save.
    approval_status = models.CharField(max_length=10, choices=Approval.choices, default=Approval.APPROVED, db_index=True)
    review_note = models.TextField(blank=True, help_text="Why changes were requested (shown to the seller)")
    submitted_at = models.DateTimeField(null=True, blank=True, help_text="When the seller last sent it for review")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        "users.CustomUser", on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_services"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = "Service"
        verbose_name_plural = "Services"

    def save(self, *args, **kwargs):
        if self.seller_profile:
            self.seller_user = self.seller_profile.user
            self.seller_name = self.seller_profile.display_name or self.seller_profile.user.get_full_name() or self.seller_profile.user.username
            self.seller_level = self.seller_profile.seller_level
            # rating / reviews_count are the service's own (update_rating_and_reviews_count),
            # not the seller's.

        if not self.slug:
            base_slug = slugify(self.title)
            slug = base_slug
            counter = 1
            while Service.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base_slug}-{counter}"
                counter += 1
            self.slug = slug

        if not self.id:
            self.id = generate_custom_id(Service, "SVC-", 3)

        super().save(*args, **kwargs)

    def update_rating_and_reviews_count(self):
        from django.db.models import Q
        from apps.projects.models import ProjectReview
        svc_reviews = list(self.client_reviews.all())
        proj_reviews = list(ProjectReview.objects.filter(
            Q(project__service=self) | Q(project__title__icontains=self.title)
        ))

        total_count = len(svc_reviews) + len(proj_reviews)

        total_rating_sum = sum(float(r.rating) for r in svc_reviews)
        total_rating_sum += sum(float(pr.average_rating) for pr in proj_reviews)

        avg_rating = round(total_rating_sum / total_count, 1) if total_count > 0 else 0

        current_gallery = list(self.gallery or [])
        gallery_updated = False

        for pr in proj_reviews:
            if pr.accept_portfolio_image and pr.project:
                img_url = pr.project.completion_image_url
                if not img_url and pr.project.portfolio_image:
                    try:
                        img_url = pr.project.portfolio_image.url
                    except Exception:
                        pass
                if img_url and img_url not in current_gallery:
                    current_gallery.append(img_url)
                    gallery_updated = True

        update_fields = {
            'reviews_count': total_count,
            'rating': avg_rating,
        }
        if gallery_updated:
            update_fields['gallery'] = current_gallery

        type(self).objects.filter(id=self.id).update(**update_fields)
        self.reviews_count = total_count
        self.rating = avg_rating
        if gallery_updated:
            self.gallery = current_gallery

    def __str__(self):
        return f"[{self.id}] {self.title}"


class ServiceReview(models.Model):
    service = models.ForeignKey(
        Service,
        on_delete=models.CASCADE,
        related_name="client_reviews"
    )
    client_name = models.CharField(max_length=100)
    text = models.TextField()
    rating = models.IntegerField(default=0)
    date_text = models.CharField(max_length=50, default="Recently")
    budget = models.CharField(max_length=100, blank=True)
    duration = models.CharField(max_length=100, blank=True)
    client_avatar = models.ImageField(
        upload_to="services/reviews/", 
        blank=True, 
        null=True,
        help_text="Upload client avatar image directly"
    )
    image_url = models.URLField(max_length=500, blank=True, help_text="External URL for client avatar")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        self.service.update_rating_and_reviews_count()

    def delete(self, *args, **kwargs):
        service = self.service
        super().delete(*args, **kwargs)
        service.update_rating_and_reviews_count()

    def __str__(self):
        return f"Review by {self.client_name} for {self.service.title}"


class UserServiceFavorite(models.Model):
    user = models.ForeignKey(
        "users.CustomUser",
        on_delete=models.CASCADE,
        related_name="favorite_services"
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.CASCADE,
        related_name="favorited_by"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'service')
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username} favorited {self.service.title}"
