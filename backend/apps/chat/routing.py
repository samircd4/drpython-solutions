from django.urls import re_path

from . import consumers

websocket_urlpatterns = [
    # Every conversation of the signed-in user on one socket (JWT required)
    re_path(r"^/?ws/me/$", consumers.UserSocketConsumer.as_asgi()),
    # Client or seller ↔ staff chat (JWT required); thread ids are numeric
    re_path(r"^/?ws/chat/(?P<thread_id>\d+)/$", consumers.ChatConsumer.as_asgi()),
    # Public guest chat (UUID session, no auth required)
    re_path(r"^/?ws/guest/$", consumers.GuestChatConsumer.as_asgi()),
    # Admin guest watch WebSocket (JWT/Staff required)
    re_path(r"^/?ws/guest-watch/$", consumers.GuestWatchConsumer.as_asgi()),
    # Anything else (a bad thread id, a scanner) is refused cleanly instead of
    # raising "No route found" with a traceback in the logs.
    re_path(r"", consumers.NotFoundConsumer.as_asgi()),
]