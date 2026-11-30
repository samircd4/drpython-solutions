from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.utils.html import format_html
from .models import CustomUser, ClientProfile, SellerProfile

class ClientProfileInline(admin.StackedInline):
    """
    Enables viewing and modifying the ClientProfile details directly 
    inside the CustomUser detail panel page.
    """
    model = ClientProfile
    can_delete = False
    verbose_name_plural = "Associated Client Profile"
    fk_name = "user"
    readonly_fields = ("id", "joined_at", "updated_at")
    fieldsets = (
        ("Identity & Contact", {
            "fields": ("id", "phone", "website", "industry", "company_name", "company_size")
        }),
        ("Location Context", {
            "fields": ("country", "city", "timezone")
        }),
        ("Status & Assignment", {
            "fields": ("status", "account_manager", "source", "tags")
        }),
        ("Financial Metrics", {
            "fields": ("lifetime_value", "currency", "joined_at", "updated_at")
        }),
        ("Internal Notes", {
            "fields": ("notes",)
        }),
    )


class SellerProfileInline(admin.StackedInline):
    """
    Enables viewing and modifying the SellerProfile details directly 
    inside the CustomUser detail panel page.
    """
    model = SellerProfile
    can_delete = False
    verbose_name_plural = "Associated Seller Profile"
    fk_name = "user"
    readonly_fields = ("id", "joined_at", "updated_at")
    fieldsets = (
        ("Seller Identity", {
            "fields": ("id", "display_name", "title_headline", "seller_level", "status")
        }),
        ("Bio & Skills", {
            "fields": ("bio", "skills")
        }),
        ("Performance Metrics", {
            "fields": ("rating", "reviews_count", "hourly_rate", "joined_at", "updated_at")
        }),
    )


@admin.register(CustomUser)
class CustomUserAdmin(UserAdmin):
    """
    Custom UserAdmin with support for ClientProfile, SellerProfile, 
    user roles (Normal, Buyer, Seller, Both), and active role switcher.
    """
    model = CustomUser
    inlines = (ClientProfileInline, SellerProfileInline)
    
    list_display = [
        "username", "email", "first_name", "last_name", 
        "user_role_badge", "active_role", "get_client_id", "get_seller_id", 
        "is_staff", "is_active"
    ]
    list_filter = ["user_role", "active_role", "is_staff", "is_superuser", "is_active", "client_profile__status", "seller_profile__status"]
    search_fields = ["username", "email", "first_name", "last_name", "client_profile__id", "seller_profile__id"]
    ordering = ["-date_joined"]

    fieldsets = UserAdmin.fieldsets + (
        ("Platform Roles & Mode Context", {
            "fields": ("user_role", "active_role")
        }),
    )

    @admin.display(description="Role", ordering="user_role")
    def user_role_badge(self, obj):
        colors = {
            "normal": "#6b7280",  # Gray
            "buyer": "#3b82f6",   # Blue
            "seller": "#8b5cf6",  # Purple
            "both": "#10b981",    # Emerald Teal
        }
        color = colors.get(obj.user_role, "#6b7280")
        label = obj.get_user_role_display() if hasattr(obj, "get_user_role_display") else obj.user_role
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; font-size: 11px; font-weight: bold; border-radius: 4px; text-transform: uppercase;">{}</span>',
            color,
            label
        )

    @admin.display(description="Client ID", ordering="client_profile__id")
    def get_client_id(self, obj):
        if hasattr(obj, "client_profile"):
            return obj.client_profile.id
        return "—"

    @admin.display(description="Seller ID", ordering="seller_profile__id")
    def get_seller_id(self, obj):
        if hasattr(obj, "seller_profile"):
            return obj.seller_profile.id
        return "—"


@admin.register(ClientProfile)
class ClientProfileAdmin(admin.ModelAdmin):
    list_display = ("id", "get_user_fullname", "company_name", "status_badge", "industry", "formatted_ltv", "updated_at")
    readonly_fields = ("id", "joined_at", "updated_at")
    
    search_fields = ("id", "company_name", "industry", "source", "user__username", "user__email", "user__first_name", "user__last_name")
    list_filter = ("status", "currency", "company_size", "industry", "timezone")
    raw_id_fields = ("user", "account_manager")
    filter_horizontal = ("tags",)
    ordering = ("-joined_at",)
    
    actions = ["mark_active", "mark_inactive", "mark_prospect"]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("user")

    @admin.display(description="Client Name", ordering="user__first_name")
    def get_user_fullname(self, obj):
        full_name = f"{obj.user.first_name} {obj.user.last_name}".strip()
        return full_name or obj.user.username

    @admin.display(description="Lifetime Value", ordering="lifetime_value")
    def formatted_ltv(self, obj):
        return f"{obj.lifetime_value:,} {obj.currency}"

    @admin.display(description="Status")
    def status_badge(self, obj):
        colors = {
            "active": "#10b981",    # Emerald Teal
            "inactive": "#f59e0b",  # Amber Warning
            "churned": "#ef4444",   # Crimson Danger
            "prospect": "#3b82f6",  # Royal Blue
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 10px; font-size: 11px; font-weight: bold; border-radius: 4px; text-transform: uppercase;">{}</span>',
            color,
            obj.status
        )

    @admin.action(description="Mark selected clients as Active")
    def mark_active(self, request, queryset):
        queryset.update(status="active")

    @admin.action(description="Mark selected clients as Inactive")
    def mark_inactive(self, request, queryset):
        queryset.update(status="inactive")

    @admin.action(description="Mark selected clients as Prospect")
    def mark_prospect(self, request, queryset):
        queryset.update(status="prospect")


@admin.register(SellerProfile)
class SellerProfileAdmin(admin.ModelAdmin):
    list_display = ("id", "get_user_fullname", "title_headline", "status_badge", "seller_level", "rating", "hourly_rate", "updated_at")
    readonly_fields = ("id", "joined_at", "updated_at")
    
    search_fields = ("id", "display_name", "title_headline", "user__username", "user__email", "user__first_name", "user__last_name")
    list_filter = ("status", "seller_level")
    raw_id_fields = ("user",)
    ordering = ("-joined_at",)
    
    actions = ["mark_active", "mark_inactive", "mark_pending", "mark_suspended"]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("user")

    @admin.display(description="Seller Name", ordering="user__first_name")
    def get_user_fullname(self, obj):
        full_name = f"{obj.user.first_name} {obj.user.last_name}".strip()
        return obj.display_name or full_name or obj.user.username

    @admin.display(description="Status")
    def status_badge(self, obj):
        colors = {
            "active": "#10b981",    # Emerald
            "inactive": "#f59e0b",  # Amber
            "pending": "#3b82f6",   # Blue
            "suspended": "#ef4444", # Red
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 10px; font-size: 11px; font-weight: bold; border-radius: 4px; text-transform: uppercase;">{}</span>',
            color,
            obj.status
        )

    @admin.action(description="Mark selected sellers as Active")
    def mark_active(self, request, queryset):
        queryset.update(status="active")

    @admin.action(description="Mark selected sellers as Inactive")
    def mark_inactive(self, request, queryset):
        queryset.update(status="inactive")

    @admin.action(description="Mark selected sellers as Pending")
    def mark_pending(self, request, queryset):
        queryset.update(status="pending")

    @admin.action(description="Mark selected sellers as Suspended")
    def mark_suspended(self, request, queryset):
        queryset.update(status="suspended")