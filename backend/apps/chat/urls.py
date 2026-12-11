from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .member_views import ClientChatThreadViewSet, SellerChatThreadViewSet
from .views import (
    AdminChatViewSet,
    AdminDirectChatViewSet,
    ChatAttachmentFileView,
    ClientChatViewSet,
    GuestChatViewSet,
)

# ── Admin chat routes (staff-only) ───────────────────────────────────────────
admin_router = DefaultRouter()
admin_router.register(r'communications', AdminChatViewSet, basename='admin-chat')
# Client↔seller conversations: staff read them, and write only after joining one
# whose client or seller asked for support.
admin_router.register(r'direct-conversations', AdminDirectChatViewSet, basename='admin-direct-chat')

# ── Guest chat routes (staff-only management of public sessions) ──────────────
guest_router = DefaultRouter()
guest_router.register(r'guest-communications', GuestChatViewSet, basename='admin-guest-chat')

def member_chat_routes(viewset, prefix, can_start=False):
    """The client or seller conversation endpoints under /client/chat/ or /seller/chat/."""
    routes = [
        path('support/', viewset.as_view({'get': 'support'}), name=f'{prefix}-chat-support'),
        path('support/messages/', viewset.as_view({'post': 'support_messages'}), name=f'{prefix}-chat-support-send'),
        path('threads/', viewset.as_view({'get': 'threads'}), name=f'{prefix}-chat-threads'),
        path(
            'threads/<int:pk>/messages/',
            viewset.as_view({'get': 'thread_messages', 'post': 'thread_messages'}),
            name=f'{prefix}-chat-thread-messages',
        ),
        path('threads/<int:pk>/read/', viewset.as_view({'post': 'thread_read'}), name=f'{prefix}-chat-thread-read'),
        # The other side's profile and the orders between the two members (direct threads only).
        path('threads/<int:pk>/peer/', viewset.as_view({'get': 'thread_peer'}), name=f'{prefix}-chat-thread-peer'),
        # Ask Dr Python Support to join a client↔seller conversation (or withdraw the request).
        path(
            'threads/<int:pk>/support-request/',
            viewset.as_view({'post': 'thread_support', 'delete': 'thread_support'}),
            name=f'{prefix}-chat-thread-support',
        ),
    ]
    if can_start:
        # Only clients open a conversation with a seller; sellers have no equivalent.
        routes += [
            path('sellers/<str:ref>/', viewset.as_view({'get': 'seller'}), name=f'{prefix}-chat-seller'),
            path(
                'sellers/<str:ref>/messages/',
                viewset.as_view({'post': 'seller_messages'}),
                name=f'{prefix}-chat-seller-send',
            ),
        ]
    return routes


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

    # ── Client and seller conversations (support + client↔seller) ────────────
    path('client/chat/', include(member_chat_routes(ClientChatThreadViewSet, 'client', can_start=True))),
    path('seller/chat/', include(member_chat_routes(SellerChatThreadViewSet, 'seller'))),

    # ── Chat attachments, through signed links only (apps.chat.media) ─────────
    path('chat/files/<int:message_id>/', ChatAttachmentFileView.as_view(), name='chat-attachment-file'),
]
