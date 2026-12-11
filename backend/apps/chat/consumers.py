import json
import logging
import uuid

from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser
from asgiref.sync import sync_to_async
from rest_framework.exceptions import APIException, ValidationError

from apps.users.demo import is_readonly_demo
from . import presence
from .media import sign_event, sign_message_payload
from .models import ChatThread, GuestChatSession, GuestChatMessage
from .services import (
    GUEST_IDENTIFY_PER_MINUTE,
    GUEST_MESSAGES_PER_MINUTE,
    GUEST_SESSIONS_PER_HOUR,
    SUPPORT_PRESENCE_GROUP,
    TYPING_INTERVAL_SECONDS,
    TYPING_TTL_SECONDS,
    WS_MESSAGES_PER_MINUTE,
    WS_DRAFT_PER_MINUTE,
    WS_TYPING_PER_MINUTE,
    announce_presence,
    can_view_thread,
    clean_guest_identity,
    client_ip_from_scope,
    create_guest_message,
    guest_message_data,
    hit_rate_limit,
    direct_partner_ids,
    mark_thread_read,
    post_message,
    send_draft,
    send_typing,
    user_group,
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
    """A one-line message from a DRF error (validation, permission), for an error frame."""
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


async def count_connect(user):
    """Count an opened socket (presence.py) and announce any change. Returns True if the user came online."""
    came_online, team_came_online = await sync_to_async(presence.connect)(user)
    if came_online or team_came_online:
        await database_sync_to_async(announce_presence)(
            user, online=True if came_online else None, team_online=True if team_came_online else None
        )
    return came_online


async def count_disconnect(user):
    """The mirror of count_connect: (user_went_offline, team_went_offline)."""
    went_offline, team_went_offline = await sync_to_async(presence.disconnect)(user)
    if went_offline or team_went_offline:
        await database_sync_to_async(announce_presence)(
            user, online=False if went_offline else None, team_online=False if team_went_offline else None
        )
    return went_offline, team_went_offline


@sync_to_async
def is_any_staff_online():
    return presence.staff_online()


@sync_to_async
def rate_limited(key, limit, window_seconds):
    return hit_rate_limit(key, limit, window_seconds)


class ChatConsumer(SocketConsumer):
    """
    One conversation: ws/chat/<thread_id>/?token=<jwt>. A support thread (a member and
    the team) or a direct one (a client and a seller; staff may watch it but not write).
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

        # Staff may open any thread; a client or seller only their own.
        self.thread = await self.get_thread_if_allowed(self.user, self.thread_id)
        if self.thread is None:
            logger.debug("chat ws rejected: user %s not allowed on thread %s", self.user.pk, self.thread_id)
            await self.close(code=4003)
            return

        self.thread_client_id = self.thread.client_id
        # Staff watching a client↔seller conversation are invisible: no presence, no typing.
        self.is_support = self.thread.kind == ChatThread.Kind.SUPPORT
        self.silent = self.user.is_staff and not self.is_support

        await self.channel_layer.group_add(self.thread_group_name, self.channel_name)
        await self.accept()

        if self.silent:
            return
        await count_connect(self.user)
        self.counted = True
        if self.user.is_staff:
            await self.channel_layer.group_send(
                self.thread_group_name,
                {
                    "type": "chat_event",
                    "event": {"type": "presence", "status": "online", "is_staff": True, "sender_id": self.user.id},
                },
            )
        else:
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
        if not getattr(self, 'counted', False):  # silent staff, or closed before counting
            await self.channel_layer.group_discard(self.thread_group_name, self.channel_name)
            return

        went_offline, team_went_offline = await count_disconnect(self.user)
        if not self.user.is_staff and self.is_support:
            await self.channel_layer.group_send(
                "guest_admin_watch",
                {
                    "type": "guest_event",
                    "event": {"type": "client_typing", "client_id": self.user.id, "is_typing": False},
                },
            )

        # Say "offline" only when it is true: the user's last socket (for staff, the
        # team's last) closed. Another tab, or staff switching threads, keeps it online.
        events = [{"type": "typing", "is_typing": False}]
        if team_went_offline if self.user.is_staff else went_offline:
            events.append({"type": "presence", "status": "offline"})
        for event in events:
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

        if is_readonly_demo(self.user):
            return  # the demo admin can watch chats but never write to them (apps/users/demo.py)

        if event_type == 'read_receipt':
            # Marks the other side's messages read and tells the thread (and the staff
            # inbox, for a support thread) when anything changed.
            await self.mark_read()
            return

        if self.silent:
            return  # staff watching a client↔seller conversation can't type or write in it

        if event_type == 'typing':
            # To this thread's sockets, the members' ws/me/ and (support) the staff inbox.
            await self.send_typing(data.get('is_typing') is True)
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
        except APIException as exc:  # invalid message, or not allowed to write here
            await self.send_error(validation_detail(exc))

    async def send_error(self, detail):
        await self.send(text_data=json.dumps({"type": "error", "detail": detail}))

    async def chat_message(self, event):
        """Handler invoked by the channel layer for every group_send. File links are signed for this user."""
        await self.send(text_data=json.dumps({"message": sign_message_payload(event['message'], self.user.pk)}))

    async def chat_event(self, event):
        """Forward typed events like presence, typing or read receipts."""
        await self.send(text_data=json.dumps(event['event']))

    # ── Database helpers (run in a thread pool) ──────────────────────────────

    @database_sync_to_async
    def get_thread_if_allowed(self, user, thread_id):
        """The thread if `user` may open it (services.can_view_thread), else None."""
        thread = ChatThread.objects.filter(pk=thread_id).first()
        return thread if thread and can_view_thread(user, thread) else None

    @database_sync_to_async
    def save_chat_message(self, text, reply_to=None):
        """Through services.post_message, like REST: it checks who may write here and in what role."""
        thread = ChatThread.objects.get(pk=self.thread_id)
        return post_message(thread, self.user, text, reply_to=reply_to)

    @database_sync_to_async
    def mark_read(self):
        thread = ChatThread.objects.get(pk=self.thread_id)
        return mark_thread_read(thread, self.user)

    @database_sync_to_async
    def send_typing(self, is_typing):
        send_typing(self.thread, self.user, is_typing)


def parse_thread_id(value):
    """A thread id from a frame: a positive int (not a bool, not a string), else None."""
    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
        return None
    return value


def parse_ref(value):
    """The client's own tag for a message it sends, echoed back so it can match its draft."""
    return value if isinstance(value, str) and 0 < len(value) <= 64 else None


class UserSocketConsumer(SocketConsumer):
    """
    One socket per signed-in user and tab: ws/me/?token=<jwt>. It carries every
    conversation the user takes part in, so a page needs no socket per thread and the
    badge, the chat widget and the Messages tab can share it.

    In:  {"type": "message", "thread_id", "text", "reply_to"?, "role"?, "ref"?}
         {"type": "typing", "thread_id", "is_typing"}  (repeat every TYPING_INTERVAL_SECONDS)
         {"type": "draft", "thread_id", "text"}  (own support thread only; goes to staff alone)
         {"type": "read", "thread_id"}
         {"type": "ping"}
    Out: {"type": "hello", ...} once, then "message", "sent", "typing", "read",
         "presence", "pong" and "error" frames (docs/12-realtime-chat.md).

    Everything about the sender comes from the authenticated user, and every frame is
    checked against the threads the user may open (services.can_view_thread).
    """

    async def connect(self):
        self.user = self.scope.get('user')
        if not self.user or isinstance(self.user, AnonymousUser):
            await self.close(code=4001)
            return

        self.threads = {}  # thread id → ChatThread this user may open, looked up once per socket
        self.groups_joined = [user_group(self.user.pk)]
        if not self.user.is_staff:
            self.groups_joined.append(SUPPORT_PRESENCE_GROUP)
        for group in self.groups_joined:
            await self.channel_layer.group_add(group, self.channel_name)
        await self.accept()

        await count_connect(self.user)
        self.counted = True
        await self.send_json(await self.hello())

    async def disconnect(self, close_code):
        if not hasattr(self, 'groups_joined'):
            return  # rejected before joining
        if getattr(self, 'counted', False):
            await count_disconnect(self.user)
        for group in self.groups_joined:
            await self.channel_layer.group_discard(group, self.channel_name)

    async def send_json(self, payload):
        await self.send(text_data=json.dumps(payload))

    async def send_error(self, detail, thread_id=None, ref=None):
        frame = {"type": "error", "detail": detail}
        if thread_id is not None:
            frame["thread_id"] = thread_id
        if ref is not None:
            frame["ref"] = ref
        await self.send_json(frame)

    async def receive(self, text_data=None, bytes_data=None):
        data = parse_frame(text_data)
        if data is None:
            return
        event_type = data.get('type')

        if event_type == 'ping':
            await sync_to_async(presence.refresh)(self.user)
            await self.send_json({"type": "pong"})
            return
        if event_type not in ('message', 'typing', 'draft', 'read'):
            return  # unknown event: ignore
        if is_readonly_demo(self.user):
            return  # the demo admin is read-only (apps/users/demo.py)

        thread_id = parse_thread_id(data.get('thread_id'))
        thread = await self.thread_for(thread_id) if thread_id else None

        if event_type == 'typing':
            if thread is None:
                return
            if await rate_limited(f"ws_typing:{self.user.id}", WS_TYPING_PER_MINUTE, 60):
                return  # a flood of typing events is dropped, not answered
            await database_sync_to_async(send_typing)(thread, self.user, data.get('is_typing') is True)
            return

        if event_type == 'draft':
            if thread is None:
                return
            if await rate_limited(f"ws_draft:{self.user.id}", WS_DRAFT_PER_MINUTE, 60):
                return  # dropped, like typing
            await database_sync_to_async(send_draft)(thread, self.user, data.get('text'))
            return

        ref = parse_ref(data.get('ref'))
        if thread is not None:
            # Reads and messages write: look the thread up again, so one deleted by
            # staff since it was cached is refused instead of being saved back.
            thread = self.threads[thread_id] = await self.load_thread(thread_id)
        if thread is None:
            await self.send_error("Conversation not found.", thread_id, ref)
            return

        if event_type == 'read':
            await database_sync_to_async(mark_thread_read)(thread, self.user)
            return

        # A message: through services.post_message, exactly like REST.
        text = data.get('text')
        if not isinstance(text, str) or not text.strip():
            await self.send_error("Cannot send an empty message.", thread_id, ref)
            return
        reply_to = data.get('reply_to')
        if reply_to is not None and (not isinstance(reply_to, int) or isinstance(reply_to, bool)):
            await self.send_error("reply_to must be a message id.", thread_id, ref)
            return
        role = data.get('role')
        role = role if role in ("client", "seller") else None
        if await rate_limited(f"ws_msg:{self.user.id}", WS_MESSAGES_PER_MINUTE, 60):
            await self.send_error(
                "You're sending messages too quickly. Wait a moment and try again.", thread_id, ref
            )
            return
        try:
            message = await database_sync_to_async(post_message)(thread, self.user, text, None, reply_to, role)
        except APIException as exc:  # invalid, or not allowed to write here (staff in a direct thread)
            await self.send_error(validation_detail(exc), thread_id, ref)
            return
        # The message itself reaches every member's ws/me/ (this one included) through
        # the broadcast; this tells the sending tab which draft it was.
        await self.send_json({"type": "sent", "thread_id": thread_id, "ref": ref, "message_id": message["id"]})

    async def chat_event(self, event):
        """Everything sent to user_<id> or support_presence: forwarded, with any file link signed for this user."""
        await self.send_json(sign_event(event['event'], self.user.pk))

    async def thread_for(self, thread_id):
        if thread_id not in self.threads:
            self.threads[thread_id] = await self.load_thread(thread_id)
        return self.threads[thread_id]

    @database_sync_to_async
    def load_thread(self, thread_id):
        thread = ChatThread.objects.filter(pk=thread_id).first()
        return thread if thread and can_view_thread(self.user, thread) else None

    @database_sync_to_async
    def hello(self):
        """The first frame: who the team and the user's conversation partners are online."""
        partners = set() if self.user.is_staff else direct_partner_ids(self.user)
        return {
            "type": "hello",
            "user_id": self.user.pk,
            "staff_online": presence.staff_online(),
            "online_user_ids": sorted(presence.online_ids(partners)),
            "typing": {"interval": TYPING_INTERVAL_SECONDS, "ttl": TYPING_TTL_SECONDS},
        }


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
        await count_connect(self.user)
        self.counted = True

    async def disconnect(self, close_code):
        if not hasattr(self, 'group_name'):
            return
        if getattr(self, 'counted', False):
            await count_disconnect(self.user)
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        data = parse_frame(text_data)
        if data is None:
            return
        event_type = data.get("type")
        session_id = parse_session_id(data.get("session_id"))
        if not session_id or is_readonly_demo(self.user):
            return  # the demo admin can't reply to real visitors (apps/users/demo.py)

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
        """
        Forward guest events (presence, typing, new message) to the connected admin.
        Member messages (client_message, direct_message) get file links signed for them.
        """
        await self.send(text_data=json.dumps(sign_event(event["event"], self.user.pk)))
