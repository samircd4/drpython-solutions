from django.contrib import admin
from django.db.models import Q
from apps.users.models import CustomUser
from .models import Project, Milestone, ProjectFile, ActivityLog, ProjectReview, SellerReview


class MilestoneInline(admin.TabularInline):
    model = Milestone
    extra = 1


class ProjectFileInline(admin.TabularInline):
    model = ProjectFile
    extra = 1


class ProjectAdmin(admin.ModelAdmin):
    list_display = ["id", "title", "client", "assigned_to",
                    "value", "status", "stage", "priority", "created_at"]
    list_filter = ["stage", "priority", "created_at"]
    search_fields = ["id", "title",
                     "client__company_name", "client__user__username"]
    readonly_fields = ["id", "created_at"]
    inlines = [MilestoneInline, ProjectFileInline]

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        if db_field.name == "assigned_to":
            kwargs["queryset"] = CustomUser.objects.filter(
                Q(is_staff=True) | Q(seller_profile__isnull=False)
            ).distinct().order_by("username")
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


class ActivityLogAdmin(admin.ModelAdmin):
    list_display = ["id", "project", "action_text", "timestamp"]
    list_filter = ["timestamp"]
    search_fields = ["project__id", "action_text"]
    readonly_fields = ["timestamp"]


class ProjectReviewAdmin(admin.ModelAdmin):
    list_display = ["id", "project", "rating_communication",
                    "rating_quality", "rating_timeliness", "average_rating", "created_at"]
    list_filter = ["created_at", "rating_communication",
                   "rating_quality", "rating_timeliness"]
    search_fields = ["project__id", "project__title", "comment"]
    readonly_fields = ["created_at"]


admin.site.register(Project, ProjectAdmin)
admin.site.register(Milestone)
admin.site.register(ProjectFile)
admin.site.register(ActivityLog, ActivityLogAdmin)
admin.site.register(ProjectReview, ProjectReviewAdmin)


@admin.register(SellerReview)
class SellerReviewAdmin(admin.ModelAdmin):
    list_display = ("project", "seller", "rating_communication", "rating_requirements", "rating_payment", "created_at")
