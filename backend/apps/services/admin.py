from django.contrib import admin
from .models import ServiceCategory, Service, ServiceReview


class ServiceCategoryAdmin(admin.ModelAdmin):
    list_display = ["id", "name", "slug"]
    search_fields = ["name", "slug"]
    prepopulated_fields = {"slug": ("name",)}


class ServiceAdmin(admin.ModelAdmin):
    list_display = ["id", "title", "category_name", "seller_profile_name", "approval_status", "is_featured", "is_published", "created_at"]
    list_filter = ["approval_status", "is_published", "is_featured", "category_name", "created_at"]
    search_fields = ["id", "title", "slug", "description", "about_service", "seller_profile__display_name", "seller_profile__user__username"]
    readonly_fields = ["id", "created_at", "updated_at", "views_count"]
    prepopulated_fields = {"slug": ("title",)}

    @admin.display(description="Seller")
    def seller_profile_name(self, obj):
        if obj.seller_profile:
            return str(obj.seller_profile)
        return obj.seller_name or "—"

    fieldsets = (
        ("Basic Information", {
            "fields": ("id", "title", "slug", "category", "category_name", "is_published", "is_featured")
        }),
        ("Seller Info", {
            "fields": ("seller_profile",)
        }),
        ("Media & Visuals", {
            "fields": ("cover_image", "cover_image_url", "gallery")
        }),
        ("Content & Details", {
            "fields": ("delivery_time", "views_count", "description", "about_service", "long_description")
        }),
        ("Structured Configuration", {
            "fields": ("features", "roadmap", "faqs", "tiers")
        }),
        ("Timestamps", {
            "fields": ("created_at", "updated_at")
        }),
    )


class ServiceReviewAdmin(admin.ModelAdmin):
    list_display = ["id", "service", "client_name", "rating", "created_at"]
    list_filter = ["rating", "created_at"]
    search_fields = ["client_name", "text", "service__title"]


admin.site.register(ServiceCategory, ServiceCategoryAdmin)
admin.site.register(Service, ServiceAdmin)
admin.site.register(ServiceReview, ServiceReviewAdmin)
