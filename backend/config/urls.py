"""
URL configuration for config project.
Cleaned up to drop the "api/" prefix from core resource endpoints.
Includes a session-protected, app-categorized API Root for local browsing.
"""

from django.contrib import admin
from django.urls import path, include
from rest_framework import permissions
from rest_framework.decorators import api_view, authentication_classes
from rest_framework.authentication import SessionAuthentication
from rest_framework.response import Response
from rest_framework.reverse import reverse
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView
from django.conf import settings
from django.conf.urls.static import static
from config.docs_views import docs_login

# ── Centralized App-Wise API Root View ──────────────────────────────────────────
@api_view(["GET"])
@authentication_classes([SessionAuthentication])
def custom_api_root(request, format=None):
    """
    Centralized directory of available collection endpoints.
    Requires an active administrator browser login session.
    """
    return Response({
        "authentication_&_users": {
            "current_user_profile": reverse("user_me", request=request, format=format),
            "check_username_availability": reverse("check_username", request=request, format=format),
            "active_security_sessions": reverse("active_sessions", request=request, format=format),
            "admin_managed_clients": reverse("admin_client_list", request=request, format=format),
        },
        "communications_&_chat": {
            "admin_chat_communications": reverse("admin-chat-list", request=request, format=format),
        },
        "billing_&_payments": {
            "global_admin_stats": reverse("admin_global_billing_stats", request=request, format=format),
            "global_admin_invoices": reverse("admin_global_invoices", request=request, format=format),
            "global_admin_proposals": reverse("admin_global_proposals", request=request, format=format),
            "global_admin_payments": reverse("admin_global_payments", request=request, format=format),
        },
        "projects__management": {
            "admin_dashboard_stats": reverse("admin_stats", request=request, format=format),
            "admin_activity_feed": reverse("admin_activity", request=request, format=format),
            "admin_all_projects": reverse("admin_project_list", request=request, format=format),
            "client_facing_projects": reverse("client_project_list", request=request, format=format),
        },
        "leads_&_crm": {
            "admin_incoming_leads": reverse("admin_lead_list", request=request, format=format),
        },
        "cms_&_content": {
            "admin_portfolio_items": reverse("admin_portfolio_list", request=request, format=format),
            "admin_blog_articles": reverse("admin_blog_list", request=request, format=format),
            "admin_technology_tags": reverse("admin_tag_list", request=request, format=format),
            "public_portfolio_feed": reverse("public_portfolio_list", request=request, format=format),
            "public_blog_feed": reverse("public_blog_list", request=request, format=format),
        },
        "services": {
            "public_services_list": reverse("public-services-list", request=request, format=format),
            "public_service_categories": reverse("public-services-categories", request=request, format=format),
            "admin_services": reverse("admin-services-list", request=request, format=format),
        }
    })


urlpatterns = [
    # ── Swagger / OpenAPI Schema Endpoints ─────────────────────────────────────
    path("api/schema/", SpectacularAPIView.as_view(
        permission_classes=[permissions.AllowAny],
    ), name="schema"),
    path("docs/", SpectacularSwaggerView.as_view(
        url_name="schema",
        permission_classes=[permissions.AllowAny],
    ), name="swagger-ui"),
    path("docs/login/", docs_login, name="docs-login"),
    path("redoc/", SpectacularRedocView.as_view(
        url_name="schema",
        permission_classes=[permissions.AllowAny],
    ), name="redoc"),

    # 1. Django Admin Panel
    path("django-admin/", admin.site.urls),

    # 2. Centralized Browsable API Index Override
    path("", custom_api_root, name="api-root"),

    # 3. App Core Resource Integrations
    path("", include("apps.users.urls")),
    path("", include("apps.leads.urls")),
    path("", include("apps.projects.urls")),
    path("", include("apps.cms.urls")),
    path("", include("apps.services.urls")),
    path("", include("apps.billing.urls")),
    path("", include("apps.notifications.urls")),
    path("", include("apps.chat.urls")),  # Seamlessly routes to api.drpythonsolutions.com/admin/communications/
]

# Serve uploaded media files (deliverables, attachments, avatars) in both dev and production
import posixpath

from django.http import Http404
from django.views.static import serve
from django.urls import re_path

def serve_public_media(request, path):
    """
    Uploaded media, except chat attachments: those are private and only served
    through signed links (/chat/files/<message_id>/, apps.chat.media).
    """
    # Normalised as serve() does, so "./" or "x/../" can't sneak past the check.
    normalized = posixpath.normpath(path.replace('\\', '/')).lstrip('/').lower()
    if normalized == 'chat_attachments' or normalized.startswith('chat_attachments/'):
        raise Http404
    return serve(request, path, document_root=settings.MEDIA_ROOT)


urlpatterns += [
    re_path(r'^media/(?P<path>.*)$', serve_public_media),
]