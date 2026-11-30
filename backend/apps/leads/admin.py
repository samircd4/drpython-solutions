from django.contrib import admin
from .models import Lead

class LeadAdmin(admin.ModelAdmin):
    list_display = ["id", "client_name", "client_email", "title", "status", "created_at"]
    list_filter = ["status", "created_at"]
    search_fields = ["id", "client_name", "client_email", "title", "description"]
    readonly_fields = ["id", "created_at"]

admin.site.register(Lead, LeadAdmin)
