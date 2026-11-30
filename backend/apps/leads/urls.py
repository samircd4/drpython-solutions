from django.urls import path
from .views import PublicLeadCreateView, AdminLeadListView, AdminLeadDetailView, AdminLeadConvertView

urlpatterns = [
    # Public
    path("public/leads/", PublicLeadCreateView.as_view(), name="public_lead_create"),

    # Admin
    path("admin/leads/", AdminLeadListView.as_view(), name="admin_lead_list"),
    path("admin/leads/<str:id>/", AdminLeadDetailView.as_view(), name="admin_lead_detail"),
    path("admin/leads/<str:id>/convert/", AdminLeadConvertView.as_view(), name="admin_lead_convert"),
]
