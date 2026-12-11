from django.contrib.auth.models import AbstractUser
from django.db import models
from apps.utils import generate_custom_id
import pyotp


class CustomUser(AbstractUser):
    email = models.EmailField(unique=True)
    avatar = models.ImageField(upload_to='avatars/', null=True, blank=True)
    
    ROLE_CHOICES = [
        ('normal', 'Normal User'),
        ('buyer', 'Buyer'),
        ('seller', 'Seller'),
        ('both', 'Buyer & Seller'),
    ]

    ACTIVE_ROLE_CHOICES = [
        ('buyer', 'Buyer Mode'),
        ('seller', 'Seller Mode'),
    ]

    user_role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        default='normal',
        help_text="Primary role classification: normal, buyer, seller, or both"
    )
    active_role = models.CharField(
        max_length=20,
        choices=ACTIVE_ROLE_CHOICES,
        default='buyer',
        help_text="Active context mode for users with dual roles (both)"
    )

    # Two-Factor Authentication fields
    otp_secret = models.CharField(max_length=64, blank=True, null=True)  # Base32 secret (pyotp.random_base32() makes 32 chars)
    otp_enabled = models.BooleanField(default=False)
    otp_verified = models.BooleanField(default=False)

    # Made by `seed_demo_data`. The hourly demo reset only touches users with this flag
    # and what they own; staff demo users are read-only (apps/users/demo.py).
    is_demo = models.BooleanField(default=False, db_index=True)

    @property
    def is_buyer(self):
        return hasattr(self, 'client_profile') or self.user_role in ('buyer', 'both')

    @property
    def is_seller(self):
        return hasattr(self, 'seller_profile') or self.user_role in ('seller', 'both')

    @property
    def is_both(self):
        return self.is_buyer and self.is_seller

    def sync_user_role(self):
        """Automatically recalculates user_role based on profile attachments."""
        has_client = hasattr(self, 'client_profile')
        has_seller = hasattr(self, 'seller_profile')
        if has_client and has_seller:
            self.user_role = 'both'
        elif has_client:
            self.user_role = 'buyer'
        elif has_seller:
            self.user_role = 'seller'
        else:
            self.user_role = 'normal'
        type(self).objects.filter(pk=self.pk).update(user_role=self.user_role)

    def get_avatar_url(self):
        if self.avatar:
            return self.avatar.url
        return f"https://ui-avatars.com/api/?name={self.get_full_name()}&background=random"
    
    def get_totp_uri(self):
        if not self.otp_secret:
            return None
        return pyotp.totp.TOTP(self.otp_secret).provisioning_uri(
            name=self.email,
            issuer_name="DrPython Solutions"
        )


class ClientTag(models.Model):
    name  = models.CharField(max_length=50, unique=True)
    color = models.CharField(max_length=7, default='#6366f1')  # hex color for UI

    def __str__(self):
        return self.name

class ClientProfile(models.Model):
    id           = models.CharField(max_length=20, primary_key=True, editable=False)
    user         = models.OneToOneField(CustomUser, on_delete=models.CASCADE, related_name="client_profile")

    # ── Contact & Identity ─────────────────────────────
    phone        = models.CharField(max_length=20, blank=True)
    website      = models.URLField(blank=True)
    industry     = models.CharField(max_length=100, blank=True)
    company_name = models.CharField(max_length=255, blank=True) # Adding company_name here as it's used in serializer
    company_size = models.CharField(max_length=50, blank=True,
                       choices=[('1-10','1-10'),('11-50','11-50'),
                                ('51-200','51-200'),('200+','200+')])

    # ── Location ───────────────────────────────────────
    country      = models.CharField(max_length=100, blank=True) # Adding country here as it's used in serializer
    city         = models.CharField(max_length=100, blank=True)
    timezone     = models.CharField(max_length=50, blank=True)  # e.g. "Asia/Dhaka"

    # ── Relationship & Status ──────────────────────────
    STATUS = [('active','Active'),('inactive','Inactive'),
              ('churned','Churned'),('prospect','Prospect')]
    status       = models.CharField(max_length=20, choices=STATUS,
                       default='active')
    account_manager = models.ForeignKey(CustomUser, null=True, blank=True,on_delete=models.SET_NULL,related_name='managed_accounts')
    source       = models.CharField(max_length=100, blank=True)  # Referral / LinkedIn / etc.
    tags         = models.ManyToManyField(ClientTag, blank=True)

    # ── Financials ─────────────────────────────────────
    lifetime_value = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    currency     = models.CharField(max_length=3, default='USD')  # ISO 4217
    joined_at    = models.DateTimeField(auto_now_add=True) # Adding joined_at as it's used in serializer

    # ── Notes ──────────────────────────────────────────
    notes        = models.TextField(blank=True)
    updated_at   = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.id:
            self.id = generate_custom_id(ClientProfile, "CLT-", 3)
        super().save(*args, **kwargs)
        if self.user:
            self.user.sync_user_role()

    def delete(self, *args, **kwargs):
        user = self.user
        super().delete(*args, **kwargs)
        if user:
            user.sync_user_role()

    def __str__(self):
        return self.company_name or self.user.username


class SellerProfileQuerySet(models.QuerySet):
    def public(self):
        """Profiles anyone may see at /sellers/<slug>: opted in, active, not hidden by staff."""
        return self.filter(
            is_public=True,
            hidden_by_staff=False,
            status="active",
            user__is_active=True,
        ).exclude(slug__isnull=True).exclude(slug="")


class SellerProfile(models.Model):
    STATUS_CHOICES = [
        ('active', 'Active'),
        ('inactive', 'Inactive'),
        ('pending', 'Pending Review'),
        ('suspended', 'Suspended'),
    ]

    id              = models.CharField(max_length=20, primary_key=True, editable=False)
    user            = models.OneToOneField(CustomUser, on_delete=models.CASCADE, related_name="seller_profile")
    
    display_name    = models.CharField(max_length=255, blank=True)
    slug            = models.SlugField(max_length=60, unique=True, null=True, blank=True, help_text="Public URL: /sellers/<slug>")
    title_headline  = models.CharField(max_length=255, blank=True, help_text="e.g. Senior Python Developer & Web Scraping Expert")
    bio             = models.TextField(blank=True, help_text="Full bio or about description")
    skills          = models.JSONField(default=list, blank=True, help_text="List of skill strings")
    languages       = models.JSONField(default=list, blank=True, help_text='List of {"name": "English", "level": "fluent"}')
    seller_level    = models.CharField(max_length=50, default="Level 1 Seller")
    # Denormalized from ProjectReview by apps.users.services.recompute_seller_rating; 0 = no reviews yet.
    rating          = models.FloatField(default=0)
    reviews_count   = models.IntegerField(default=0)
    hourly_rate     = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    status          = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    is_public       = models.BooleanField(default=False, help_text="The seller opted in to a public profile page")
    hidden_by_staff = models.BooleanField(default=False, help_text="Staff force-hide; the seller cannot override it")
    timezone        = models.CharField(max_length=50, blank=True, help_text='IANA name, e.g. "Asia/Dhaka"; reported by the browser')
    joined_at       = models.DateTimeField(auto_now_add=True)
    updated_at      = models.DateTimeField(auto_now=True)

    objects = SellerProfileQuerySet.as_manager()

    def save(self, *args, **kwargs):
        if not self.id:
            self.id = generate_custom_id(SellerProfile, "SLR-", 3)
        if not self.slug:
            from apps.users.services import generate_unique_seller_slug
            self.slug = generate_unique_seller_slug(
                self.display_name or self.user.get_full_name() or self.user.username, exclude_pk=self.pk
            )
        super().save(*args, **kwargs)
        if self.user:
            self.user.sync_user_role()

    def delete(self, *args, **kwargs):
        user = self.user
        super().delete(*args, **kwargs)
        if user:
            user.sync_user_role()

    def __str__(self):
        return self.display_name or self.title_headline or self.user.username



class RefreshToken(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='refresh_tokens')
    token = models.TextField(unique=True)
    user_agent = models.CharField(max_length=255, blank=True, null=True)
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    is_revoked = models.BooleanField(default=False)
    revoked_at = models.DateTimeField(blank=True, null=True)

    def __str__(self):
        return f"Token for {self.user.username}"
