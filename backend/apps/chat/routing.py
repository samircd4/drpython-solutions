from django.urls import re_path

from . import consumers

websocket_urlpatterns = [
    # Authenticated client ↔ admin chat (JWT required)
    re_path(r"^/?ws/chat/(?P<thread_id>\w+)/$", consumers.ChatConsumer.as_asgi()),
    # Public guest chat (UUID session, no auth required)
    re_path(r"^/?ws/guest/$", consumers.GuestChatConsumer.as_asgi()),
    # Admin guest watch WebSocket (JWT/Staff required)
    re_path(r"^/?ws/guest-watch/$", consumers.GuestWatchConsumer.as_asgi()),
]