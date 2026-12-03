import json
import logging
import uuid

from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from asgiref.sync import sync_to_async
from rest_framework.exceptions import ValidationError

from .models import ChatMessage, ChatThread, GuestChatSession, GuestChatMessage
from .services import (
    GUEST_IDENTIFY_PER_MINUTE,
    GUEST_MESSAGES_PER_MINUTE,
    GUEST_SESSIONS_PER_HOUR,
    WS_MESSAGES_PER_MINUTE,
    clean_guest_identity,
    client_ip_from_scope,
    create_chat_message,
    create_guest_message,
    guest_message_data,
    hit_rate_limit,
)

logger = logging.getLogger(__name__)

PRESENCE_STATUSES = ("online", "offline")


def parse_frame(text_data):
    """Decode a client frame. Anything that isn't a JSON object is ignored (None)."""
    try:
        data = json.loads(text_data or "")
    except (TypeError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def parse_session_id(value):
    """A guest session id must be a UUID: it is a primary key and part of a group name."""
    try:
        return str(uuid.UUID(str(value)))
    except (TypeError, ValueError, AttributeError):
        return None


def validation_detail(exc):
    """A one-line message from a DRF ValidationError, for an error frame."""
    detail = exc.detail
    if isinstance(detail, dict):
        detail = next(iter(detail.values()), "")
    if isinstance(detail, list):
        detail = detail[0] if detail else ""
    return str(detail) or "Message rejected."


class SocketConsumer(AsyncWebsocketConsumer):
    """
    Base for the chat consumers. A group event can reach a consumer whose browser has
    just closed the socket but whose disconnect hasn't been handled yet (a tab reload:
    the new socket's "online" arrives at the old one). The server then refuses the
    send with a RuntimeError, which used to crash the consumer before its disconnect
    cleanup ran, leaving staff presence counts wrong. That one error is ignored here:
    the queued disconnect still arrives and cleans up.
    """

    async def send(self, text_data=None, bytes_data=None, close=False):
        try:
            await super().send(text_data=text_data, bytes_data=bytes_data, close=close)
        except RuntimeError as exc:
            if "Unexpected ASGI message" not in str(exc):
                raise
            logger.debug("%s: dropped a send to a socket that already closed", type(self).__name__)


class NotFoundConsumer(AsyncWebsocketConsumer):
    """Refuses every WebSocket path that no other route matches."""

    async def connect(self):
        await self.close(code=4004)


@sync_to_async
def track_staff_connect(user_id):
    """Increment staff connection count and update global online status."""
    key = f"staff_conn_count_{user_id}"
    count = cache.get(key, 0) + 1
    cache.set(key, count, timeout=86400)

    staff_list = cache.get("active_staff_users", [])
    if not isinstance(staff_list, list):
        staff_list = []
    if user_id not in staff_list:
        staff_list.append(user_id)
    cache.set("active_staff_users", staff_list, timeout=86400)


@sync_to_async
def track_staff_disconnect(user_id):
    """Decrement staff connection count and update global online status."""
    key = f"staff_conn_count_{user_id}"
    count = max(0, cache.get(key, 1) - 1)
    if count == 0:
        cache.delete(key)
        staff_list = cache.get("active_staff_users", [])
        if isinstance(staff_list, list) and user_id in staff_list:
            staff_list.remove(user_id)
            cache.set("active_staff_users", staff_list, timeout=86400)
    else:
        cache.set(key, count, timeout=86400)


@sync_to_async
def is_any_staff_online():
    """Return True if at least one staff user is connected."""
    staff_list = cache.get("active_staff_users", [])
    return isinstance(staff_list, list) and len(staff_list) > 0


@sync_to_async
def rate_limited(key, limit, window_seconds):
    return hit_rate_limit(key, limit, window_seconds)


class ChatConsumer(SocketConsumer):
    """
    Client or seller ↔ staff chat on one thread: ws/chat/<thread_id>/?token=<jwt>.
    Every field of an outgoing event that says who sent it (sender_id, is_staff)
    comes from the authenticated user, never from the client's frame.
    """

    async def connect(self):
        self.user = self.scope.get('user')
        self.thread_id = int(self.scope['url_route']['kwargs']['thread_id'])  # routing allows digits only
        self.thread_group_name = f"chat_{self.thread_id}"

        # Reject unauthenticated connections immediately.
        if not self.user or isinstance(self.user, AnonymousUser):
            logger.debug("chat ws rejected: anonymous, thread %s", self.thread_id)
            await self.close(code=4001)
            return

        # Staff may connect to any thread; a client or seller only to their own.
        if not await self.check_thread_access(self.user, self.thread_id):
            logger.debug("chat ws rejected: user %s not allowed on thread %s", self.user.pk, self.thread_id)
            await self.close(code=4003)
            return

        self.thread_client_id = await self.get_thread_client_id(self.thread_id)

        await self.channel_layer.group_add(self.thread_group_name, self.channel_name)
        await self.accept()

        if self.user.is_staff:
            await track_staff_connect(self.user.id)
            await self.channel_layer.group_send(
                self.thread_group_name,
                {
                    "type": "chat_event",
                    "event": {"type": "presence", "status": "online", "is_staff": True, "sender_id": self.user.id},
                },
            )
        else:
            cache.set(f"user_online_{self.user.id}", True, timeout=86400)
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {"type": "client_presence", "client_id": self.user.id, "status": "online"},
                },
            )
            # Tell the connecting client whether any staff member is online.
            staff_online = await is_any_staff_online()
            await self.send(text_data=json.dumps({
                "type": "presence",
                "status": "online" if staff_online else "offline",
                "is_staff": True,
            }))

    async def disconnect(self, close_code):
        if not hasattr(self, 'thread_client_id'):
            return  # rejected before joining: nothing to clean up

        if self.user.is_staff:
            await track_staff_disconnect(self.user.id)
        else:
            cache.delete(f"user_online_{self.user.id}")
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {"type": "client_typing", "client_id": self.user.id, "is_typing": False},
                },
            )
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {"type": "client_presence", "client_id": self.user.id, "status": "offline"},
                },
            )

        for event in (
            {"type": "typing", "is_typing": False},
            {"type": "presence", "status": "offline"},
        ):
            await self.channel_layer.group_send(
                self.thread_group_name,
                {"type": "chat_event", "event": {**event, **self._sender()}},
            )
        await self.channel_layer.group_discard(self.thread_group_name, self.channel_name)

    def _sender(self):
        """Who an event is from, taken from the authenticated user only."""
        return {"is_staff": self.user.is_staff, "sender_id": self.user.id}

    async def receive(self, text_data=None, bytes_data=None):
        data = parse_frame(text_data)
        if data is None:
            return

        event_type = data.get('type')

        if event_type == 'read_receipt':
            await self.mark_messages_as_read(self.user)
            await self.channel_layer.group_send(
                self.thread_group_name,
                {
                    "type": "chat_event",
                    "event": {"type": "read_receipt", "reader_id": self.user.id, "is_staff": self.user.is_staff},
                },
            )
            # Lets the admin inbox update its unread counts.
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "client_read_receipt",
                        "client_id": self.thread_client_id if self.user.is_staff else self.user.id,
                        "is_staff": self.user.is_staff,
                    },
                },
            )
            return

        if event_type == 'typing':
            is_typing = data.get('is_typing') is True
            await self.channel_layer.group_send(
                self.thread_group_name,
                {"type": "chat_event", "event": {"type": "typing", "is_typing": is_typing, **self._sender()}},
            )
            if not self.user.is_staff:
                await self.channel_layer.group_send(
                    "guest_admin_watch",
                    {
                        "type": "guest_event",
                        "event": {"type": "client_typing", "client_id": self.user.id, "is_typing": is_typing},
                    },
                )
            return

        if event_type == 'presence':
            status = data.get('status')
            if status in PRESENCE_STATUSES:
                await self.channel_layer.group_send(
                    self.thread_group_name,
                    {"type": "chat_event", "event": {"type": "presence", "status": status, **self._sender()}},
                )
            return

        if event_type is not None:
            return  # unknown event: ignore

        # A chat message. The service validates, saves and broadcasts it to the thread
        # and the admin watch group, exactly like a message sent over REST.
        text = data.get('message')
        if not isinstance(text, str) or not text.strip():
            return

        if await rate_limited(f"ws_msg:{self.user.id}", WS_MESSAGES_PER_MINUTE, 60):
            await self.send_error("You're sending messages too quickly. Wait a moment and try again.")
            return

        reply_to = data.get('reply_to')
        if reply_to is not None and (not isinstance(reply_to, int) or isinstance(reply_to, bool)):
            await self.send_error("reply_to must be a message id.")
            return

        try:
            await self.save_chat_message(text, reply_to)
        except ValidationError as exc:
            await self.send_error(validation_detail(exc))

    async def send_error(self, detail):
        await self.send(text_data=json.dumps({"type": "error", "detail": detail}))

    async def chat_message(self, event):
        """Handler invoked by the channel layer for every group_send."""
        await self.send(text_data=json.dumps({"message": event['message']}))

    async def chat_event(self, event):
        """Forward typed events like presence, typing or read receipts."""
        await self.send(text_data=json.dumps(event['event']))

    # ── Database helpers (run in a thread pool) ──────────────────────────────

    @database_sync_to_async
    def get_thread_client_id(self, thread_id):
        thread = ChatThread.objects.filter(pk=thread_id).first()
        return thread.client_id if thread else None

    @database_sync_to_async
    def check_thread_access(self, user, thread_id):
        """Staff can access any thread; a client or seller only their own."""
        if user.is_staff:
            return ChatThread.objects.filter(pk=thread_id).exists()
        return ChatThread.objects.filter(pk=thread_id, client=user).exists()

    @database_sync_to_async
    def save_chat_message(self, text, reply_to=None):
        thread = ChatThread.objects.get(pk=self.thread_id)
        return create_chat_message(thread, self.user, text, reply_to=reply_to)

    @database_sync_to_async
    def mark_messages_as_read(self, user):
        """Each side marks the other side's messages read."""
        ChatMessage.objects.filter(
            thread_id=self.thread_id, sender__is_staff=not user.is_staff, is_read=False
        ).update(is_read=True)


class GuestChatConsumer(SocketConsumer):
    """
    Anonymous visitor chat on the public site: ws/guest/?session_id=<uuid>.
    The UUID is the visitor's only credential, so it must be a real UUID, and
    new sessions and messages are rate-limited per IP.
    """

    async def connect(self):
        from urllib.parse import parse_qs
        params = parse_qs(self.scope.get("query_string", b"").decode())
        self.session_uuid = parse_session_id((params.get("session_id") or [None])[0])

        if not self.session_uuid:
            await self.close(code=4001)
            return

        self.ip = client_ip_from_scope(self.scope)
        self.session = await self.get_or_create_session(self.session_uuid, self.ip)
        if not self.session:
            await self.close(code=4002 if self.session is None else 4029)
            return

        self.group_name = f"guest_{self.session_uuid}"
        await self.mark_online(self.session, True)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        history = await self.get_message_history(self.session)
        await self.send(text_data=json.dumps({"type": "history", "messages": history}))

        staff_online = await is_any_staff_online()
        await self.send(text_data=json.dumps({
            "type": "presence",
            "status": "online" if staff_online else "offline",
            "is_staff": True,
        }))

        await self.channel_layer.group_send(
            "guest_admin_watch",
            {"type": "guest_event", "event": {"type": "presence", "status": "online", "session_id": self.session_uuid}},
        )

    async def disconnect(self, close_code):
        if not hasattr(self, 'group_name'):
            return
        await self.mark_online(self.session, False)
        await self.channel_layer.group_discard(self.group_name, self.channel_name)
        await self.channel_layer.group_send(
            "guest_admin_watch",
            {"type": "guest_event", "event": {"type": "typing", "session_id": self.session_uuid, "is_typing": False}},
        )
        await self.channel_layer.group_send(
            "guest_admin_watch",
            {"type": "guest_event", "event": {"type": "presence", "status": "offline", "session_id": self.session_uuid}},
        )

    async def receive(self, text_data=None, bytes_data=None):
        data = parse_frame(text_data)
        if data is None:
            return
        event_type = data.get("type")

        if event_type == "typing":
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "typing",
                        "session_id": self.session_uuid,
                        "is_typing": data.get("is_typing") is True,
                    },
                },
            )
            return

        if event_type == "read_receipt":
            await self.mark_admin_messages_read(self.session)
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {"type": "read_receipt", "session_id": self.session_uuid, "from_guest": True},
                },
            )
            return

        if event_type == "identify":
            # Each update is a database write and a message to every staff member.
            if await rate_limited(f"guest_identify:{self.session_uuid}", GUEST_IDENTIFY_PER_MINUTE, 60):
                return
            changed = await self.update_session_info(
                self.session,
                data.get("name"),
                data.get("email"),
                data.get("page"),
                data.get("timezone"),
                data.get("country"),
            )
            if changed:
                # Staff see the visitor's page, time zone and country update live.
                await self.channel_layer.group_send(
                    "guest_admin_watch",
                    {
                        "type": "guest_event",
                        "event": {"type": "identify", "session_id": self.session_uuid, **changed},
                    },
                )
            return

        if event_type is not None:
            return  # unknown event: ignore

        text = data.get("message")
        if not isinstance(text, str) or not text.strip():
            return

        if await rate_limited(f"guest_msg:{self.ip}", GUEST_MESSAGES_PER_MINUTE, 60):
            await self.send(text_data=json.dumps({
                "type": "error",
                "detail": "You're sending messages too quickly. Wait a moment and try again.",
            }))
            return

        try:
            msg_data = await self.save_message(self.session, text)
        except ValidationError as exc:
            await self.send(text_data=json.dumps({"type": "error", "detail": validation_detail(exc)}))
            return

        # Echo back to the guest's own connection
        await self.send(text_data=json.dumps({"type": "message", "message": msg_data}))

        await self.channel_layer.group_send(
            "guest_admin_watch",
            {
                "type": "guest_event",
                "event": {
                    "type": "new_message",
                    "session_id": self.session_uuid,
                    "session_name": self.session.name or "Guest",
                    "message": msg_data,
                },
            },
        )

    async def chat_message(self, event):
        """Admin reply forwarded from group_send into this guest's WebSocket."""
        await self.send(text_data=json.dumps({"type": "message", "message": event["message"]}))

    async def guest_event(self, event):
        """Forward events sent to this guest's group (admin typing, read receipts)."""
        await self.send(text_data=json.dumps(event["event"]))

    # ── DB helpers ────────────────────────────────────────────────────────────────

    @database_sync_to_async
    def get_or_create_session(self, session_id, ip):
        """
        The visitor's session, created on first connect. Returns None on a database
        error and False when this IP has started too many sessions recently.
        """
        try:
            session = GuestChatSession.objects.filter(pk=session_id).first()
            if session:
                return session
            if hit_rate_limit(f"guest_session:{ip}", GUEST_SESSIONS_PER_HOUR, 3600):
                return False
            session, _ = GuestChatSession.objects.get_or_create(pk=session_id)
            return session
        except Exception:
            logger.exception("guest ws: could not load session")
            return None

    @database_sync_to_async
    def mark_online(self, session, status):
        GuestChatSession.objects.filter(pk=session.pk).update(is_online=status)

    @database_sync_to_async
    def update_session_info(self, session, name, email, page, tz=None, country=None):
        """Store the valid details; return the ones that changed (empty dict if none)."""
        cleaned = clean_guest_identity(name, email, page, tz, country)
        changed = {k: v for k, v in cleaned.items() if getattr(session, k) != v}
        if changed:
            GuestChatSession.objects.filter(pk=session.pk).update(**changed)
            for k, v in changed.items():
                setattr(session, k, v)
        return changed

    @database_sync_to_async
    def save_message(self, session, text):
        return guest_message_data(create_guest_message(session, text, from_guest=True))

    @database_sync_to_async
    def get_message_history(self, session):
        msgs = GuestChatMessage.objects.filter(session=session).order_by("created_at")
        return [guest_message_data(m) for m in msgs]

    @database_sync_to_async
    def mark_admin_messages_read(self, session):
        GuestChatMessage.objects.filter(session=session, from_guest=False, is_read=False).update(is_read=True)


class GuestWatchConsumer(SocketConsumer):
    """
    Staff-only live feed for the admin inbox: ws/guest-watch/?token=<jwt>.
    Also carries staff typing and read receipts to a visitor's session.
    """

    async def connect(self):
        self.user = self.scope.get('user')

        if not self.user or isinstance(self.user, AnonymousUser) or not self.user.is_staff:
            logger.debug("guest-watch ws rejected: not staff")
            await self.close(code=4003)
            return

        self.group_name = "guest_admin_watch"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await track_staff_connect(self.user.id)

    async def disconnect(self, close_code):
        if not hasattr(self, 'group_name'):
            return
        await track_staff_disconnect(self.user.id)
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        data = parse_frame(text_data)
        if data is None:
            return
        event_type = data.get("type")
        session_id = parse_session_id(data.get("session_id"))
        if not session_id:
            return

        if event_type == "typing":
            await self.channel_layer.group_send(
                f"guest_{session_id}",
                {
                    "type": "guest_event",
                    "event": {
                        "type": "typing",
                        "is_typing": data.get("is_typing") is True,
                        "from_guest": False,
                        "is_staff": True,
                    },
                },
            )
        elif event_type == "read_receipt":
            await self.mark_guest_messages_read(session_id)
            await self.channel_layer.group_send(
                f"guest_{session_id}",
                {"type": "guest_event", "event": {"type": "read_receipt"}},
            )
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {"type": "read_receipt", "session_id": session_id, "from_guest": False},
                },
            )

    @database_sync_to_async
    def mark_guest_messages_read(self, session_id):
        GuestChatMessage.objects.filter(session_id=session_id, from_guest=True, is_read=False).update(is_read=True)

    async def guest_event(self, event):
        """Forward guest events (presence, typing, new message) to the connected admin."""
        await self.send(text_data=json.dumps(event["event"]))
