"""
WebSocket tests for the chat consumers, run through the real routing and JWT
middleware with the in-memory channel layer.

TransactionTestCase, because the consumers reach the database from worker
threads (database_sync_to_async), outside a TestCase transaction.
"""
import asyncio
import json
import uuid
from unittest import mock
from urllib.parse import unquote, urlsplit

from asgiref.testing import ApplicationCommunicator
from channels.routing import URLRouter
from django.core.cache import cache
from django.test import TransactionTestCase, override_settings
from rest_framework_simplejwt.tokens import AccessToken

from apps.chat.middleware import JWTAuthMiddleware
from apps.chat.models import ChatMessage, ChatThread, GuestChatMessage, GuestChatSession
from apps.chat.routing import websocket_urlpatterns
from apps.chat.services import MAX_TEXT_LENGTH
from apps.users.models import CustomUser

APP = JWTAuthMiddleware(URLRouter(websocket_urlpatterns))
IN_MEMORY = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}


class WebsocketCommunicator(ApplicationCommunicator):
    """
    The subset of channels.testing.WebsocketCommunicator these tests use. Importing
    channels.testing needs daphne (for its live-server case), which this project
    doesn't install, so the same few calls are written here over asgiref.
    """

    def __init__(self, application, path, headers=None):
        parts = urlsplit(path)
        super().__init__(application, {
            "type": "websocket",
            "path": unquote(parts.path),
            "query_string": parts.query.encode(),
            "headers": headers or [],
            "subprotocols": [],
        })

    async def connect(self, timeout=1):
        """(True, subprotocol) once accepted, or (False, close code)."""
        await self.send_input({"type": "websocket.connect"})
        response = await self.receive_output(timeout)
        if response["type"] == "websocket.close":
            return False, response.get("code", 1000)
        return True, response.get("subprotocol")

    async def send_to(self, text_data):
        await self.send_input({"type": "websocket.receive", "text": text_data})

    async def send_json_to(self, data):
        await self.send_to(json.dumps(data))

    async def receive_from(self, timeout=1):
        response = await self.receive_output(timeout)
        assert response["type"] == "websocket.send", response
        return response.get("text")

    async def receive_json_from(self, timeout=1):
        return json.loads(await self.receive_from(timeout))

    async def disconnect(self, code=1000, timeout=1):
        await self.send_input({"type": "websocket.disconnect", "code": code})
        await self.wait(timeout)


def token_for(user):
    return str(AccessToken.for_user(user))


async def receive_until(comm, predicate, timeout=1.0):
    """Read frames until one matches `predicate`; fail if none arrives in time."""
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout
    while True:
        remaining = deadline - loop.time()
        if remaining <= 0:
            raise AssertionError("expected frame never arrived")
        frame = await comm.receive_json_from(timeout=remaining)
        if predicate(frame):
            return frame


async def drain(comm):
    """Discard every frame already queued (presence, history and so on)."""
    while not await comm.receive_nothing(timeout=0.1):
        await comm.receive_from()


@override_settings(CHANNEL_LAYERS=IN_MEMORY)
class ChatSocketTests(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.client_a = CustomUser.objects.create_user(username="client_a", email="a@example.com", password="pw-a-12345")
        self.client_b = CustomUser.objects.create_user(username="client_b", email="b@example.com", password="pw-b-12345")
        self.staff = CustomUser.objects.create_user(
            username="staff", email="s@example.com", password="pw-s-12345", is_staff=True
        )
        self.thread_a = ChatThread.objects.create(client=self.client_a)

    def chat(self, user=None, thread_id=None):
        path = f"/ws/chat/{thread_id or self.thread_a.pk}/"
        if user:
            path += f"?token={token_for(user)}"
        return WebsocketCommunicator(APP, path)

    async def connect_pair(self):
        """Client A and staff on thread A, with their connect frames drained."""
        client = self.chat(self.client_a)
        staff = self.chat(self.staff)
        self.assertTrue((await client.connect())[0])
        self.assertTrue((await staff.connect())[0])
        await drain(client)
        await drain(staff)
        return client, staff

    # ── Who may connect ──────────────────────────────────────────────────
    async def test_anonymous_is_rejected(self):
        comm = self.chat()
        connected, code = await comm.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4001)

    async def test_bad_token_is_rejected(self):
        comm = WebsocketCommunicator(APP, f"/ws/chat/{self.thread_a.pk}/?token=not-a-jwt")
        connected, code = await comm.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4001)

    async def test_client_cannot_join_another_clients_thread(self):
        comm = self.chat(self.client_b)
        connected, code = await comm.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4003)

    async def test_non_numeric_thread_id_is_refused(self):
        for path in ("/ws/chat/abc/", "/ws/chat/1;drop/", "/ws/nothing-here/"):
            comm = WebsocketCommunicator(APP, f"{path}?token={token_for(self.staff)}")
            connected, code = await comm.connect()
            self.assertFalse(connected)
            self.assertEqual(code, 4004)

    async def test_owner_and_staff_can_join(self):
        client, staff = await self.connect_pair()
        await client.disconnect()
        await staff.disconnect()

    # ── Spoofing ─────────────────────────────────────────────────────────
    async def test_client_cannot_spoof_staff_typing(self):
        client, staff = await self.connect_pair()
        await client.send_json_to({"type": "typing", "is_typing": True, "is_staff": True, "sender_id": 999})
        event = await receive_until(staff, lambda f: f.get("type") == "typing")
        self.assertEqual(event, {
            "type": "typing", "is_typing": True, "is_staff": False, "sender_id": self.client_a.id,
        })
        await client.disconnect()
        await staff.disconnect()

    async def test_client_cannot_spoof_staff_presence(self):
        client, staff = await self.connect_pair()
        await client.send_json_to({"type": "presence", "status": "online", "is_staff": True, "sender_id": 999})
        event = await receive_until(staff, lambda f: f.get("type") == "presence")
        self.assertEqual(event, {
            "type": "presence", "status": "online", "is_staff": False, "sender_id": self.client_a.id,
        })
        # A made-up status is dropped.
        await client.send_json_to({"type": "presence", "status": "<b>hacked</b>"})
        self.assertTrue(await staff.receive_nothing(timeout=0.2))
        await client.disconnect()
        await staff.disconnect()

    async def test_malformed_frames_are_ignored(self):
        client, staff = await self.connect_pair()
        await client.send_to("not json")
        await client.send_to("[1, 2]")
        await client.send_json_to({"type": "something_else", "message": "hi"})
        await client.send_json_to({"message": 12345})
        self.assertTrue(await staff.receive_nothing(timeout=0.2))
        self.assertEqual(await ChatMessage.objects.acount(), 0)
        await client.disconnect()
        await staff.disconnect()

    # ── Messages go through the service ──────────────────────────────────
    async def test_message_is_saved_and_broadcast(self):
        client, staff = await self.connect_pair()
        await client.send_json_to({"message": "  hello  ", "sender_id": self.staff.id})
        frame = await receive_until(staff, lambda f: "message" in f)
        self.assertEqual(frame["message"]["text"], "hello")
        self.assertTrue(frame["message"]["from_client"])
        msg = await ChatMessage.objects.select_related("sender").aget()
        self.assertEqual(msg.sender_id, self.client_a.id)  # never the client-sent sender_id
        await client.disconnect()
        await staff.disconnect()

    async def test_overlong_message_is_rejected(self):
        client, staff = await self.connect_pair()
        await client.send_json_to({"message": "x" * (MAX_TEXT_LENGTH + 1)})
        error = await receive_until(client, lambda f: f.get("type") == "error")
        self.assertIn(str(MAX_TEXT_LENGTH), error["detail"])
        self.assertEqual(await ChatMessage.objects.acount(), 0)
        await client.disconnect()
        await staff.disconnect()

    async def test_messages_are_rate_limited(self):
        client, staff = await self.connect_pair()
        with mock.patch("apps.chat.consumers.WS_MESSAGES_PER_MINUTE", 2):
            for i in range(3):
                await client.send_json_to({"message": f"m{i}"})
            error = await receive_until(client, lambda f: f.get("type") == "error")
        self.assertIn("too quickly", error["detail"])
        self.assertEqual(await ChatMessage.objects.acount(), 2)
        await client.disconnect()
        await staff.disconnect()

    async def test_read_receipt_marks_only_the_other_sides_messages(self):
        await ChatMessage.objects.acreate(thread=self.thread_a, sender=self.staff, text="from staff")
        await ChatMessage.objects.acreate(thread=self.thread_a, sender=self.client_a, text="from client")
        client, staff = await self.connect_pair()
        await client.send_json_to({"type": "read_receipt"})
        await receive_until(staff, lambda f: f.get("type") == "read_receipt")
        self.assertTrue((await ChatMessage.objects.aget(text="from staff")).is_read)
        self.assertFalse((await ChatMessage.objects.aget(text="from client")).is_read)
        await client.disconnect()
        await staff.disconnect()


@override_settings(CHANNEL_LAYERS=IN_MEMORY)
class GuestSocketTests(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.staff = CustomUser.objects.create_user(
            username="staff", email="s@example.com", password="pw-s-12345", is_staff=True
        )
        self.client_user = CustomUser.objects.create_user(username="client", email="c@example.com", password="pw-c-12345")

    def guest(self, session_id=None, ip="203.0.113.7"):
        sid = session_id or str(uuid.uuid4())
        return sid, WebsocketCommunicator(
            APP, f"/ws/guest/?session_id={sid}", headers=[(b"x-forwarded-for", ip.encode())]
        )

    def watch(self, user):
        return WebsocketCommunicator(APP, f"/ws/guest-watch/?token={token_for(user)}")

    async def connect_guest_and_watch(self):
        sid, guest = self.guest()
        watch = self.watch(self.staff)
        self.assertTrue((await watch.connect())[0])
        self.assertTrue((await guest.connect())[0])
        await drain(guest)
        await drain(watch)
        return sid, guest, watch

    async def test_session_id_must_be_a_uuid(self):
        _, comm = self.guest(session_id="not-a-uuid")
        connected, code = await comm.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4001)
        self.assertEqual(await GuestChatSession.objects.acount(), 0)

    async def test_watch_is_staff_only(self):
        comm = self.watch(self.client_user)
        connected, code = await comm.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4003)

    async def test_guest_typing_carries_only_server_fields(self):
        sid, guest, watch = await self.connect_guest_and_watch()
        await guest.send_json_to({"type": "typing", "is_typing": True, "session_id": "other", "is_staff": True})
        event = await receive_until(watch, lambda f: f.get("type") == "typing")
        self.assertEqual(event, {"type": "typing", "session_id": sid, "is_typing": True})
        await guest.disconnect()
        await watch.disconnect()

    async def test_guest_message_is_saved_and_reaches_staff(self):
        sid, guest, watch = await self.connect_guest_and_watch()
        await guest.send_json_to({"message": "hello there"})
        echo = await receive_until(guest, lambda f: f.get("type") == "message")
        self.assertEqual(echo["message"]["text"], "hello there")
        event = await receive_until(watch, lambda f: f.get("type") == "new_message")
        self.assertEqual(event["session_id"], sid)
        self.assertEqual(await GuestChatMessage.objects.acount(), 1)
        await guest.disconnect()
        await watch.disconnect()

    async def test_overlong_guest_message_is_rejected(self):
        _, guest, watch = await self.connect_guest_and_watch()
        await guest.send_json_to({"message": "x" * (MAX_TEXT_LENGTH + 1)})
        await receive_until(guest, lambda f: f.get("type") == "error")
        self.assertEqual(await GuestChatMessage.objects.acount(), 0)
        await guest.disconnect()
        await watch.disconnect()

    async def test_guest_messages_are_rate_limited_per_ip(self):
        _, guest, watch = await self.connect_guest_and_watch()
        with mock.patch("apps.chat.consumers.GUEST_MESSAGES_PER_MINUTE", 2):
            for i in range(3):
                await guest.send_json_to({"message": f"m{i}"})
            error = await receive_until(guest, lambda f: f.get("type") == "error")
        self.assertIn("too quickly", error["detail"])
        self.assertEqual(await GuestChatMessage.objects.acount(), 2)
        await guest.disconnect()
        await watch.disconnect()

    async def test_new_sessions_are_rate_limited_per_ip(self):
        with mock.patch("apps.chat.consumers.GUEST_SESSIONS_PER_HOUR", 1):
            first_sid, first = self.guest()
            self.assertTrue((await first.connect())[0])
            await first.disconnect()

            _, second = self.guest()
            connected, code = await second.connect()
            self.assertFalse(connected)
            self.assertEqual(code, 4029)

            # Someone on another IP can still start a chat...
            _, other_ip = self.guest(ip="198.51.100.9")
            self.assertTrue((await other_ip.connect())[0])
            await other_ip.disconnect()

            # ...and the first visitor can come back to their existing session.
            _, again = self.guest(session_id=first_sid)
            self.assertTrue((await again.connect())[0])
            await again.disconnect()
        self.assertEqual(await GuestChatSession.objects.acount(), 2)

    async def test_identify_stores_only_valid_details(self):
        sid, guest, watch = await self.connect_guest_and_watch()
        await guest.send_json_to({
            "type": "identify",
            "name": "N" * 500,
            "email": "not-an-email",
            "page": "javascript:alert(1)",
        })
        await guest.send_json_to({"type": "read_receipt"})  # a later frame, so identify has been handled
        await receive_until(watch, lambda f: f.get("type") == "read_receipt")
        session = await GuestChatSession.objects.aget(pk=sid)
        self.assertEqual(len(session.name), 120)
        self.assertIsNone(session.email)
        self.assertIsNone(session.page_url)

        await guest.send_json_to({"type": "identify", "email": "v@example.com", "page": "https://example.com/pricing"})
        await guest.send_json_to({"type": "read_receipt"})
        await receive_until(watch, lambda f: f.get("type") == "read_receipt")
        session = await GuestChatSession.objects.aget(pk=sid)
        self.assertEqual(session.email, "v@example.com")
        self.assertEqual(session.page_url, "https://example.com/pricing")
        await guest.disconnect()
        await watch.disconnect()

    async def test_identify_stores_timezone_and_country_and_tells_staff(self):
        sid, guest, watch = await self.connect_guest_and_watch()
        await guest.send_json_to({
            "type": "identify",
            "page": "https://example.com/services",
            "timezone": "Asia/Dhaka",
            "country": "Bangladesh",
        })
        frame = await receive_until(watch, lambda f: f.get("type") == "identify")
        self.assertEqual(frame["session_id"], sid)
        self.assertEqual(frame["page_url"], "https://example.com/services")
        self.assertEqual(frame["timezone"], "Asia/Dhaka")
        self.assertEqual(frame["country"], "Bangladesh")
        session = await GuestChatSession.objects.aget(pk=sid)
        self.assertEqual((session.timezone, session.country), ("Asia/Dhaka", "Bangladesh"))

        # Moving to another page sends only what changed.
        await guest.send_json_to({"type": "identify", "page": "https://example.com/pricing", "timezone": "Asia/Dhaka"})
        frame = await receive_until(watch, lambda f: f.get("type") == "identify")
        self.assertEqual(frame, {"type": "identify", "session_id": sid, "page_url": "https://example.com/pricing"})

        # Junk is dropped: an unknown zone, markup or digits as a country.
        await guest.send_json_to({"type": "identify", "timezone": "Mars/Olympus", "country": "<b>x</b>"})
        await guest.send_json_to({"type": "identify", "country": "12345"})
        await guest.send_json_to({"type": "identify", "country": "Bangla123"})
        await guest.send_json_to({"type": "identify", "country": "A_b"})
        await guest.send_json_to({"type": "read_receipt"})
        await receive_until(watch, lambda f: f.get("type") == "read_receipt")
        session = await GuestChatSession.objects.aget(pk=sid)
        self.assertEqual((session.timezone, session.country), ("Asia/Dhaka", "Bangladesh"))
        await guest.disconnect()
        await watch.disconnect()

    async def test_identify_is_rate_limited(self):
        sid, guest, watch = await self.connect_guest_and_watch()
        with mock.patch("apps.chat.consumers.GUEST_IDENTIFY_PER_MINUTE", 2):
            for n in range(4):
                await guest.send_json_to({"type": "identify", "page": f"https://example.com/p{n}"})
            await guest.send_json_to({"type": "read_receipt"})
            await receive_until(watch, lambda f: f.get("type") == "read_receipt")
        session = await GuestChatSession.objects.aget(pk=sid)
        self.assertEqual(session.page_url, "https://example.com/p1")  # the 3rd and 4th were dropped
        await guest.disconnect()
        await watch.disconnect()

    async def test_staff_typing_reaches_the_guest(self):
        sid, guest, watch = await self.connect_guest_and_watch()
        await watch.send_json_to({"type": "typing", "session_id": sid, "is_typing": True})
        event = await receive_until(guest, lambda f: f.get("type") == "typing")
        self.assertEqual(event, {"type": "typing", "is_typing": True, "from_guest": False, "is_staff": True})
        # A malformed session id from the watch socket is ignored, not an error.
        await watch.send_json_to({"type": "typing", "session_id": "../../x", "is_typing": True})
        self.assertTrue(await guest.receive_nothing(timeout=0.2))
        await guest.disconnect()
        await watch.disconnect()


class SendAfterCloseTests(TransactionTestCase):
    """A group event that reaches a socket the browser already closed is dropped, not fatal."""

    CLOSED = RuntimeError(
        "Unexpected ASGI message 'websocket.send', after sending 'websocket.close' or response already completed."
    )

    async def test_closed_socket_send_is_ignored(self):
        from channels.generic.websocket import AsyncWebsocketConsumer
        from apps.chat.consumers import ChatConsumer, GuestChatConsumer, GuestWatchConsumer

        for cls in (ChatConsumer, GuestChatConsumer, GuestWatchConsumer):
            consumer = cls()
            with mock.patch.object(AsyncWebsocketConsumer, "send", side_effect=self.CLOSED):
                await consumer.send(text_data="{}")  # no exception

    async def test_other_runtime_errors_still_raise(self):
        from channels.generic.websocket import AsyncWebsocketConsumer
        from apps.chat.consumers import ChatConsumer

        with mock.patch.object(AsyncWebsocketConsumer, "send", side_effect=RuntimeError("something else")):
            with self.assertRaisesRegex(RuntimeError, "something else"):
                await ChatConsumer().send(text_data="{}")

    async def test_chat_event_after_close_does_not_crash(self):
        from channels.generic.websocket import AsyncWebsocketConsumer
        from apps.chat.consumers import ChatConsumer

        with mock.patch.object(AsyncWebsocketConsumer, "send", side_effect=self.CLOSED) as sent:
            await ChatConsumer().chat_event({"event": {"type": "presence", "status": "online"}})
        sent.assert_called_once()


@override_settings(CHANNEL_LAYERS=IN_MEMORY)
class DirectThreadSocketTests(TransactionTestCase):
    """A client↔seller thread over the socket: both sides talk, outsiders are refused, staff only watch."""

    def setUp(self):
        cache.clear()
        make = lambda name, **extra: CustomUser.objects.create_user(
            username=name, email=f"{name}@example.com", password="pw-x-12345", **extra
        )
        self.client_user = make("buyer")
        self.seller = make("maker")
        self.outsider = make("outsider")
        self.staff = make("staffer", is_staff=True)
        self.thread = ChatThread.objects.create(kind=ChatThread.Kind.DIRECT, client=self.client_user, seller=self.seller)

    def chat(self, user):
        return WebsocketCommunicator(APP, f"/ws/chat/{self.thread.pk}/?token={token_for(user)}")

    async def test_client_and_seller_talk_and_outsiders_are_refused(self):
        buyer, maker = self.chat(self.client_user), self.chat(self.seller)
        self.assertTrue((await buyer.connect())[0])
        self.assertTrue((await maker.connect())[0])
        await drain(buyer)
        await drain(maker)

        await maker.send_json_to({"message": "Thanks for reaching out"})
        frame = await receive_until(buyer, lambda f: "message" in f)
        self.assertEqual(frame["message"]["sender_role"], "seller")
        self.assertEqual(frame["message"]["sender"]["id"], self.seller.pk)

        outsider = self.chat(self.outsider)
        connected, code = await outsider.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4003)
        await buyer.disconnect()
        await maker.disconnect()

    async def test_staff_watch_silently_and_cannot_write(self):
        buyer, staff = self.chat(self.client_user), self.chat(self.staff)
        self.assertTrue((await buyer.connect())[0])
        await drain(buyer)
        self.assertTrue((await staff.connect())[0])
        # No "staff online" presence reaches the client↔seller conversation.
        self.assertTrue(await buyer.receive_nothing(timeout=0.3))

        await staff.send_json_to({"type": "typing", "is_typing": True})
        await staff.send_json_to({"message": "Hello"})
        self.assertTrue(await buyer.receive_nothing(timeout=0.3))
        self.assertFalse(await ChatMessage.objects.filter(thread=self.thread).aexists())

        # Staff still see the conversation live.
        await buyer.send_json_to({"message": "Is anyone there?"})
        frame = await receive_until(staff, lambda f: "message" in f)
        self.assertEqual(frame["message"]["sender_role"], "client")
        await buyer.disconnect()
        await staff.disconnect()
