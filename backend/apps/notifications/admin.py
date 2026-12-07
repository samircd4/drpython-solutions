from django.contrib import admin

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("recipient", "role", "kind", "title", "read_at", "created_at")
    list_filter = ("role", "kind")
    search_fields = ("recipient__username", "title")
    raw_id_fields = ("recipient",)
