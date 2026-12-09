"""
The per-user socket ws/me/ and presence counting (phase 7, slice 7b).

TransactionTestCase for the same reason as test_sockets: the consumers reach the
database from worker threads.
"""
from unittest import mock

from asgiref.sync import sync_to_async

from django.core.cache import cache
from django.test import SimpleTestCase, TransactionTestCase, override_settings

from apps.chat import presence
from apps.chat.models import ChatMessage, ChatThread
from apps.chat.services import TYPING_TTL_SECONDS, create_client_message
from apps.chat.test_sockets import APP, IN_MEMORY, WebsocketCommunicator, drain, receive_until, token_for
from apps.users.models import CustomUser


class FakeUser:
    def __init__(self, pk, is_staff=False):
        self.pk = pk
        self.is_staff = is_staff


class PresenceCountTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def test_online_until_the_last_socket_closes(self):
        user = FakeUser(1)
        self.assertEqual(presence.connect(user), (True, False))
        self.assertEqual(presence.connect(user), (False, False))
        self.assertEqual(presence.disconnect(user), (False, False))
        self.assertTrue(presence.is_online(1))
        self.assertEqual(presence.disconnect(user), (True, False))
        self.assertFalse(presence.is_online(1))

    def test_team_is_online_while_any_staff_socket_is_open(self):
        anna, ben = FakeUser(1, is_staff=True), FakeUser(2, is_staff=True)
        self.assertEqual(presence.connect(anna), (True, True))
        self.assertEqual(presence.connect(ben), (True, False))
        self.assertEqual(presence.disconnect(anna), (True, False))
        self.assertTrue(presence.staff_online())
        self.assertEqual(presence.disconnect(ben), (True, True))
        self.assertFalse(presence.staff_online())

    def test_extra_disconnects_never_go_below_zero(self):
        user = FakeUser(3)
        presence.disconnect(user)
        presence.disconnect(user)
        self.assertEqual(presence.connect(user), (True, False))
        self.assertTrue(presence.is_online(3))

    def test_online_ids(self):
        presence.connect(FakeUser(5))
        self.assertEqual(presence.online_ids([5, 6, None]), {5})
        self.assertEqual(presence.online_ids([]), set())


def make_user(name, **extra):
    return CustomUser.objects.create_user(username=name, email=f"{name}@example.com", password="pw-x-12345", **extra)


@override_settings(CHANNEL_LAYERS=IN_MEMORY)
class UserSocketTests(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.buyer = make_user("buyer")
        self.maker = make_user("maker")
        self.outsider = make_user("outsider")
        self.staff = make_user("staffer", is_staff=True)
        self.direct = ChatThread.objects.create(kind=ChatThread.Kind.DIRECT, client=self.buyer, seller=self.maker)
        self.support = ChatThread.objects.create(client=self.buyer)
        self.opened = []

    async def asyncTearDown(self):
        for comm in self.opened:
            await comm.disconnect()

    async def me(self, user, drain_frames=True):
        comm = WebsocketCommunicator(APP, f"/ws/me/?token={token_for(user)}")
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        self.opened.append(comm)
        if drain_frames:
            # ws/me/ always opens with "hello". Wait for it rather than for a quiet moment:
            # on a slow machine it can take longer than drain()'s 0.1 s, and then reach a
            # test that expects silence.
            await receive_until(comm, lambda f: f.get("type") == "hello", timeout=3.0)
            await drain(comm)
        return comm

    async def close(self, comm):
        self.opened.remove(comm)
        await comm.disconnect()

    # ── Connecting ───────────────────────────────────────────────────────
    async def test_anonymous_and_bad_tokens_are_rejected(self):
        for path in ("/ws/me/", "/ws/me/?token=not-a-jwt"):
            connected, code = await WebsocketCommunicator(APP, path).connect()
            self.assertFalse(connected)
            self.assertEqual(code, 4001)

    async def test_hello_says_who_is_online(self):
        await self.me(self.maker)
        await self.me(self.staff)
        buyer = await self.me(self.buyer, drain_frames=False)
        hello = await receive_until(buyer, lambda f: f.get("type") == "hello")
        self.assertEqual(hello, {
            "type": "hello",
            "user_id": self.buyer.pk,
            "staff_online": True,
            "online_user_ids": [self.maker.pk],  # a conversation partner; never an outsider
            "typing": {"interval": 3, "ttl": TYPING_TTL_SECONDS},
        })

    # ── Messages ─────────────────────────────────────────────────────────
    async def test_message_reaches_both_sides_and_the_sender_gets_an_ack(self):
        buyer, maker = await self.me(self.buyer), await self.me(self.maker)
        await buyer.send_json_to({
            "type": "message", "thread_id": self.direct.pk, "text": " Hi there ", "ref": "draft-1",
            "sender_id": self.maker.pk, "role": "seller",
        })
        frame = await receive_until(maker, lambda f: f.get("type") == "message")
        self.assertEqual(frame["thread_id"], self.direct.pk)
        self.assertEqual(frame["message"]["text"], "Hi there")
        self.assertEqual(frame["message"]["sender_role"], "client")  # the thread decides, not the frame
        self.assertEqual(frame["message"]["sender"]["id"], self.buyer.pk)
        ack = await receive_until(buyer, lambda f: f.get("type") == "sent")
        self.assertEqual(ack, {
            "type": "sent", "thread_id": self.direct.pk, "ref": "draft-1", "message_id": frame["message"]["id"],
        })

    async def test_outsider_cannot_write_type_or_read_in_someone_elses_thread(self):
        maker = await self.me(self.maker)
        outsider = await self.me(self.outsider)
        await outsider.send_json_to({"type": "message", "thread_id": self.direct.pk, "text": "hi", "ref": "x"})
        error = await receive_until(outsider, lambda f: f.get("type") == "error")
        self.assertEqual(error, {
            "type": "error", "detail": "Conversation not found.", "thread_id": self.direct.pk, "ref": "x",
        })
        await outsider.send_json_to({"type": "typing", "thread_id": self.direct.pk, "is_typing": True})
        await outsider.send_json_to({"type": "read", "thread_id": self.direct.pk})
        self.assertTrue(await maker.receive_nothing(timeout=0.3))
        self.assertFalse(await ChatMessage.objects.aexists())

    async def test_a_thread_deleted_after_use_is_refused_not_recreated(self):
        buyer = await self.me(self.buyer)
        await buyer.send_json_to({"type": "typing", "thread_id": self.direct.pk, "is_typing": True})  # cached now
        await buyer.receive_nothing(timeout=0.2)
        pk = self.direct.pk
        await ChatThread.objects.filter(pk=pk).adelete()
        await buyer.send_json_to({"type": "message", "thread_id": pk, "text": "still there?"})
        error = await receive_until(buyer, lambda f: f.get("type") == "error")
        self.assertEqual(error["detail"], "Conversation not found.")
        self.assertFalse(await ChatThread.objects.filter(pk=pk).aexists())

    async def test_staff_cannot_write_in_a_direct_thread(self):
        buyer = await self.me(self.buyer)
        staff = await self.me(self.staff)
        await receive_until(buyer, lambda f: f.get("scope") == "support")  # the team came online
        await staff.send_json_to({"type": "message", "thread_id": self.direct.pk, "text": "hello"})
        error = await receive_until(staff, lambda f: f.get("type") == "error")
        self.assertIn("can read this conversation", error["detail"])
        await staff.send_json_to({"type": "typing", "thread_id": self.direct.pk, "is_typing": True})
        self.assertTrue(await buyer.receive_nothing(timeout=0.3))

    async def test_bad_frames_are_ignored_or_refused(self):
        buyer = await self.me(self.buyer)
        for frame in ("not json", "[1]", '{"type": "dance"}', '{"type": "typing", "thread_id": "1"}'):
            await buyer.send_to(frame)
        self.assertTrue(await buyer.receive_nothing(timeout=0.2))
        for bad in ({"thread_id": True}, {"thread_id": self.direct.pk, "text": "  "},
                    {"thread_id": self.direct.pk, "text": "hi", "reply_to": "1"}):
            await buyer.send_json_to({"type": "message", **bad})
            self.assertEqual((await receive_until(buyer, lambda f: f.get("type") == "error"))["type"], "error")
        self.assertFalse(await ChatMessage.objects.aexists())

    async def test_rest_and_service_messages_reach_the_socket(self):
        buyer = await self.me(self.buyer)
        await self.me(self.staff)
        await sync_to_async(create_client_message)(self.buyer, "From another tab")
        frame = await receive_until(buyer, lambda f: f.get("type") == "message")
        self.assertEqual(frame["thread_id"], self.support.pk)
        self.assertEqual(frame["message"]["text"], "From another tab")

    # ── Typing ───────────────────────────────────────────────────────────
    async def test_typing_reaches_the_other_side_with_an_expiry(self):
        buyer, maker = await self.me(self.buyer), await self.me(self.maker)
        buyer_tab2 = await self.me(self.buyer)
        await buyer.send_json_to({
            "type": "typing", "thread_id": self.direct.pk, "is_typing": True, "sender_id": 999, "is_staff": True,
        })
        frame = await receive_until(maker, lambda f: f.get("type") == "typing")
        self.assertEqual(frame, {
            "type": "typing", "thread_id": self.direct.pk, "is_typing": True,
            "expires_in": TYPING_TTL_SECONDS, "is_staff": False, "sender_id": self.buyer.pk,
        })
        self.assertTrue(await buyer_tab2.receive_nothing(timeout=0.2))  # not echoed to your own tabs

    async def test_staff_typing_on_the_old_thread_socket_reaches_ws_me(self):
        buyer = await self.me(self.buyer)
        staff = WebsocketCommunicator(APP, f"/ws/chat/{self.support.pk}/?token={token_for(self.staff)}")
        self.assertTrue((await staff.connect())[0])
        self.opened.append(staff)
        await drain(buyer)
        await staff.send_json_to({"type": "typing", "is_typing": True})
        frame = await receive_until(buyer, lambda f: f.get("type") == "typing")
        self.assertEqual(frame["thread_id"], self.support.pk)
        self.assertTrue(frame["is_staff"])

    async def test_typing_is_rate_limited(self):
        buyer, maker = await self.me(self.buyer), await self.me(self.maker)
        with mock.patch("apps.chat.consumers.WS_TYPING_PER_MINUTE", 2):
            for _ in range(4):
                await buyer.send_json_to({"type": "typing", "thread_id": self.direct.pk, "is_typing": True})
            frames = []
            while not await maker.receive_nothing(timeout=0.3):
                frames.append(await maker.receive_json_from())
        self.assertEqual(len([f for f in frames if f.get("type") == "typing"]), 2)

    # ── Live drafts (phase 8b) ───────────────────────────────────────────
    async def watch(self):
        comm = WebsocketCommunicator(APP, f"/ws/guest-watch/?token={token_for(self.staff)}")
        self.assertTrue((await comm.connect())[0])
        self.opened.append(comm)
        await drain(comm)
        return comm

    async def test_support_draft_reaches_staff_only(self):
        buyer, buyer_tab2 = await self.me(self.buyer), await self.me(self.buyer)
        staff_me = await self.me(self.staff)
        watch = await self.watch()
        for comm in (buyer, buyer_tab2, staff_me):
            await drain(comm)  # presence frames from the later connections
        await buyer.send_json_to({"type": "draft", "thread_id": self.support.pk, "text": "Hello, I ne"})
        frame = await receive_until(watch, lambda f: f.get("type") == "client_draft")
        self.assertEqual(frame, {
            "type": "client_draft", "thread_id": self.support.pk, "client_id": self.buyer.pk, "text": "Hello, I ne",
        })
        # Never echoed to the member's own tabs, and staff's ws/me/ gets nothing either.
        self.assertTrue(await buyer.receive_nothing(timeout=0.2))
        self.assertTrue(await buyer_tab2.receive_nothing(timeout=0.2))
        self.assertTrue(await staff_me.receive_nothing(timeout=0.2))

    async def test_draft_in_a_direct_thread_is_dropped(self):
        buyer, maker = await self.me(self.buyer), await self.me(self.maker)
        watch = await self.watch()
        for comm in (buyer, maker):
            await drain(comm)  # presence frames from the later connections
        await buyer.send_json_to({"type": "draft", "thread_id": self.direct.pk, "text": "secret"})
        await maker.send_json_to({"type": "draft", "thread_id": self.direct.pk, "text": "secret"})
        self.assertTrue(await watch.receive_nothing(timeout=0.3))
        self.assertTrue(await maker.receive_nothing(timeout=0.2))
        self.assertTrue(await buyer.receive_nothing(timeout=0.2))

    async def test_draft_for_someone_elses_support_thread_is_dropped(self):
        outsider = await self.me(self.outsider)
        watch = await self.watch()
        await outsider.send_json_to({"type": "draft", "thread_id": self.support.pk, "text": "x"})
        self.assertTrue(await watch.receive_nothing(timeout=0.3))

    async def test_draft_is_cut_to_the_limit_and_non_text_clears(self):
        buyer = await self.me(self.buyer)
        watch = await self.watch()
        await buyer.send_json_to({"type": "draft", "thread_id": self.support.pk, "text": "a" * 2500})
        frame = await receive_until(watch, lambda f: f.get("type") == "client_draft")
        self.assertEqual(len(frame["text"]), 2000)
        await buyer.send_json_to({"type": "draft", "thread_id": self.support.pk, "text": {"bad": 1}})
        frame = await receive_until(watch, lambda f: f.get("type") == "client_draft")
        self.assertEqual(frame["text"], "")

    async def test_drafts_are_rate_limited(self):
        buyer = await self.me(self.buyer)
        watch = await self.watch()
        with mock.patch("apps.chat.consumers.WS_DRAFT_PER_MINUTE", 2):
            for i in range(4):
                await buyer.send_json_to({"type": "draft", "thread_id": self.support.pk, "text": f"d{i}"})
            frames = []
            while not await watch.receive_nothing(timeout=0.3):
                frames.append(await watch.receive_json_from())
        self.assertEqual(len([f for f in frames if f.get("type") == "client_draft"]), 2)

    # ── Read receipts ────────────────────────────────────────────────────
    async def test_read_marks_the_other_sides_messages_and_tells_both(self):
        buyer, maker = await self.me(self.buyer), await self.me(self.maker)
        await maker.send_json_to({"type": "message", "thread_id": self.direct.pk, "text": "Done!"})
        await receive_until(buyer, lambda f: f.get("type") == "message")
        await buyer.send_json_to({"type": "read", "thread_id": self.direct.pk})
        receipt = await receive_until(maker, lambda f: f.get("type") == "read")
        self.assertEqual(receipt, {"type": "read", "thread_id": self.direct.pk, "reader_id": self.buyer.pk, "is_staff": False})
        await receive_until(buyer, lambda f: f.get("type") == "read")
        self.assertFalse(await ChatMessage.objects.filter(is_read=False).aexists())

    # ── Presence ─────────────────────────────────────────────────────────
    async def test_closing_one_of_two_tabs_keeps_you_online(self):
        maker = await self.me(self.maker)
        tab1 = await self.me(self.buyer)
        online = await receive_until(maker, lambda f: f.get("type") == "presence")
        self.assertEqual(online, {"type": "presence", "user_id": self.buyer.pk, "status": "online"})
        tab2 = await self.me(self.buyer)
        await self.close(tab1)
        self.assertTrue(await maker.receive_nothing(timeout=0.3))
        self.assertTrue(presence.is_online(self.buyer.pk))
        await self.close(tab2)
        offline = await receive_until(maker, lambda f: f.get("type") == "presence")
        self.assertEqual(offline["status"], "offline")
        self.assertFalse(presence.is_online(self.buyer.pk))

    async def test_old_and_new_sockets_count_together(self):
        maker = await self.me(self.maker)
        legacy = WebsocketCommunicator(APP, f"/ws/chat/{self.support.pk}/?token={token_for(self.buyer)}")
        self.assertTrue((await legacy.connect())[0])
        self.opened.append(legacy)
        await receive_until(maker, lambda f: f.get("type") == "presence")
        await self.me(self.buyer)
        await self.close(legacy)
        self.assertTrue(await maker.receive_nothing(timeout=0.3))
        self.assertTrue(presence.is_online(self.buyer.pk))

    async def test_staff_switching_threads_stays_online(self):
        """The admin keeps guest-watch open and moves between thread sockets: no "offline"."""
        client = WebsocketCommunicator(APP, f"/ws/chat/{self.support.pk}/?token={token_for(self.buyer)}")
        self.assertTrue((await client.connect())[0])
        self.opened.append(client)
        watch = WebsocketCommunicator(APP, f"/ws/guest-watch/?token={token_for(self.staff)}")
        self.assertTrue((await watch.connect())[0])
        self.opened.append(watch)
        thread_socket = WebsocketCommunicator(APP, f"/ws/chat/{self.support.pk}/?token={token_for(self.staff)}")
        self.assertTrue((await thread_socket.connect())[0])
        await drain(client)
        await thread_socket.disconnect()
        frames = []
        while not await client.receive_nothing(timeout=0.3):
            frames.append(await client.receive_json_from())
        self.assertNotIn("offline", [f.get("status") for f in frames])
        self.assertTrue(presence.staff_online())

    async def test_members_hear_when_the_team_comes_and_goes(self):
        buyer = await self.me(self.buyer)
        staff = await self.me(self.staff)
        frame = await receive_until(buyer, lambda f: f.get("type") == "presence")
        self.assertEqual(frame, {"type": "presence", "scope": "support", "status": "online"})
        await self.close(staff)
        frame = await receive_until(buyer, lambda f: f.get("type") == "presence")
        self.assertEqual(frame, {"type": "presence", "scope": "support", "status": "offline"})

    async def test_ping_answers_pong(self):
        buyer = await self.me(self.buyer)
        await buyer.send_json_to({"type": "ping"})
        self.assertEqual(await buyer.receive_json_from(), {"type": "pong"})
