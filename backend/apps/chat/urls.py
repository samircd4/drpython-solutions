from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import AdminChatViewSet, ClientChatViewSet, GuestChatViewSet

# ── Admin chat routes (staff-only) ───────────────────────────────────────────
admin_router = DefaultRouter()
admin_router.register(r'communications', AdminChatViewSet, basename='admin-chat')

# ── Guest chat routes (staff-only management of public sessions) ──────────────
guest_router = DefaultRouter()
guest_router.register(r'guest-communications', GuestChatViewSet, basename='admin-guest-chat')

urlpatterns = [
    # /admin/communications/              → list all threads
    # /admin/communications/{id}/         → thread detail
    # /admin/communications/{id}/messages/ → message history
    # /admin/communications/{id}/send_message/ → admin sends a message
    path('admin/', include(admin_router.urls)),

    # /admin/guest-communications/         → list all guest sessions
    # /admin/guest-communications/{id}/    → session detail + messages
    # /admin/guest-communications/{id}/reply/ → admin sends a reply
    path('admin/', include(guest_router.urls)),

    # ── Client chat routes (authenticated clients only) ───────────────────────
    # /client/communications/messages/     → client's own message history
    # /client/communications/send_message/ → client sends a message
    # /client/communications/team-stats/   → the caller's totals with us + team timezone
    path(
        'client/communications/',
        include([
            path('messages/', ClientChatViewSet.as_view({'get': 'messages'}), name='client-chat-messages'),
            path('send_message/', ClientChatViewSet.as_view({'post': 'send_message'}), name='client-chat-send'),
            path('team-stats/', ClientChatViewSet.as_view({'get': 'team_stats'}), name='client-chat-team-stats'),
        ])
    ),
]