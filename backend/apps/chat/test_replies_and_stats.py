"""
Replies (reply_to), the sender block on messages, and the chat info-card stats
(/admin/communications/{id}/peer-stats/ and /client/communications/team-stats/).
"""
from unittest import mock

from django.core.cache import cache
from django.db import connection
from django.test import TestCase, TransactionTestCase, override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework import status
from rest_framework.test import APIClient

from apps.billing.models import Invoice
from apps.chat.models import ChatMessage, ChatThread
from apps.chat.serializers import REPLY_PREVIEW_LENGTH
from apps.chat.test_sockets import APP, IN_MEMORY, WebsocketCommunicator, drain, receive_until, token_for
from apps.projects.models import Project
from apps.users.models import ClientProfile, CustomUser, SellerProfile

CLIENT_SEND_URL = "/client/communications/send_message/"
CLIENT_MESSAGES_URL = "/client/communications/messages/"
TEAM_STATS_URL = "/client/communications/team-stats/"


def make_user(username, **extra):
    return CustomUser.objects.create_user(
        username=username, email=f"{username}@example.test", password="pw-test-12345", **extra
    )


class MuteChannelLayerMixin:
    """REST sends broadcast through the channel layer; tests don't need a real one."""

    def mute_channel_layer(self):
        layer = mock.Mock()
        layer.group_send = mock.AsyncMock()
        for target in ("apps.chat.services.get_channel_layer", "channels.layers.get_channel_layer"):
            patcher = mock.patch(target, return_value=layer)
            patcher.start()
            self.addCleanup(patcher.stop)


class ReplyRestTests(MuteChannelLayerMixin, TestCase):
    def setUp(self):
        cache.clear()
        self.mute_channel_layer()
        self.api = APIClient()
        self.client_a = make_user("client_a", first_name="Ada", last_name="Lovelace")
        self.client_b = make_user("client_b")
        self.staff = make_user("staff", is_staff=True, first_name="Sam")
        self.thread_a = ChatThread.objects.create(client=self.client_a)
        self.thread_b = ChatThread.objects.create(client=self.client_b)
        self.original = ChatMessage.objects.create(thread=self.thread_a, sender=self.staff, text="Which plan?")
        self.other_thread_msg = ChatMessage.objects.create(thread=self.thread_b, sender=self.client_b, text="secret")

    def test_client_reply_in_own_thread(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(CLIENT_SEND_URL, {"text": "The yearly one", "reply_to": str(self.original.id)}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        body = res.json()
        self.assertEqual(body["reply_to"]["id"], self.original.id)
        self.assertEqual(body["reply_to"]["text"], "Which plan?")
        self.assertFalse(body["reply_to"]["from_client"])
        self.assertEqual(body["reply_to"]["sender_name"], "Sam")
        self.assertEqual(body["sender"], {"id": self.client_a.pk, "name": "Ada Lovelace", "avatar": None})
        self.assertEqual(ChatMessage.objects.get(pk=body["id"]).reply_to_id, self.original.id)

    def test_client_cannot_quote_another_thread(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(CLIENT_SEND_URL, {"text": "peek", "reply_to": self.other_thread_msg.id}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("reply_to", res.json())
        self.assertFalse(ChatMessage.objects.filter(text="peek").exists())

    def test_bad_reply_ids_are_rejected(self):
        self.api.force_authenticate(self.client_a)
        for bad in ("abc", "999999", "1.5"):
            res = self.api.post(CLIENT_SEND_URL, {"text": "x", "reply_to": bad}, format="multipart")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, bad)
        self.assertFalse(ChatMessage.objects.filter(text="x").exists())

    def test_empty_reply_to_means_no_reply(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(CLIENT_SEND_URL, {"text": "plain", "reply_to": ""}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(res.json()["reply_to"])

    def test_staff_reply_and_cross_thread_check(self):
        self.api.force_authenticate(self.staff)
        url = f"/admin/communications/{self.thread_a.id}/send_message/"
        ok = self.api.post(url, {"text": "Got it", "reply_to": self.original.id}, format="multipart")
        self.assertEqual(ok.status_code, status.HTTP_201_CREATED)
        bad = self.api.post(url, {"text": "nope", "reply_to": self.other_thread_msg.id}, format="multipart")
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

    def test_preview_is_truncated_and_deleted_original_becomes_null(self):
        long_original = ChatMessage.objects.create(thread=self.thread_a, sender=self.staff, text="x" * 500)
        reply = ChatMessage.objects.create(thread=self.thread_a, sender=self.client_a, text="ok", reply_to=long_original)
        self.api.force_authenticate(self.client_a)
        rows = self.api.get(CLIENT_MESSAGES_URL).json()
        row = next(r for r in rows if r["id"] == reply.id)
        self.assertEqual(len(row["reply_to"]["text"]), REPLY_PREVIEW_LENGTH)

        long_original.delete()
        rows = self.api.get(CLIENT_MESSAGES_URL).json()
        row = next(r for r in rows if r["id"] == reply.id)
        self.assertIsNone(row["reply_to"])

    def test_history_query_count_does_not_grow_with_replies(self):
        self.api.force_authenticate(self.staff)
        url = f"/admin/communications/{self.thread_a.id}/messages/?limit=50"
        ChatMessage.objects.create(thread=self.thread_a, sender=self.client_a, text="r0", reply_to=self.original)
        with CaptureQueriesContext(connection) as few:
            self.assertEqual(self.api.get(url).status_code, 200)
        for i in range(1, 8):
            ChatMessage.objects.create(thread=self.thread_a, sender=self.client_a, text=f"r{i}", reply_to=self.original)
        with CaptureQueriesContext(connection) as many:
            self.assertEqual(len(self.api.get(url).json()["results"]), 9)
        self.assertEqual(len(many), len(few))


@override_settings(CHANNEL_LAYERS=IN_MEMORY)
class ReplySocketTests(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.client_a = make_user("client_a")
        self.client_b = make_user("client_b")
        self.staff = make_user("staff", is_staff=True)
        self.thread_a = ChatThread.objects.create(client=self.client_a)
        self.thread_b = ChatThread.objects.create(client=self.client_b)
        self.original = ChatMessage.objects.create(thread=self.thread_a, sender=self.staff, text="Question?")
        self.foreign = ChatMessage.objects.create(thread=self.thread_b, sender=self.client_b, text="other")

    async def connect(self):
        comm = WebsocketCommunicator(APP, f"/ws/chat/{self.thread_a.pk}/?token={token_for(self.client_a)}")
        self.assertTrue((await comm.connect())[0])
        await drain(comm)
        return comm

    async def test_reply_over_socket(self):
        comm = await self.connect()
        await comm.send_json_to({"message": "Answer", "reply_to": self.original.id})
        frame = await receive_until(comm, lambda f: "message" in f)
        self.assertEqual(frame["message"]["reply_to"]["id"], self.original.id)
        self.assertEqual(frame["message"]["reply_to"]["text"], "Question?")
        await comm.disconnect()

    async def test_socket_rejects_foreign_and_malformed_reply_ids(self):
        comm = await self.connect()
        for bad in (self.foreign.id, "1", True, 1.5):
            await comm.send_json_to({"message": "nope", "reply_to": bad})
            frame = await receive_until(comm, lambda f: f.get("type") == "error")
            self.assertTrue(frame["detail"])
        self.assertFalse(await ChatMessage.objects.filter(text="nope").aexists())
        await comm.disconnect()


class StatsTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.staff = make_user("staff", is_staff=True)
        self.buyer = make_user("buyer", first_name="Bea", last_name="Buyer")
        self.other_buyer = make_user("other_buyer")
        self.seller = make_user("seller")
        self.client_profile = ClientProfile.objects.create(user=self.buyer, timezone="Asia/Dhaka", country="BD")
        self.other_profile = ClientProfile.objects.create(user=self.other_buyer)
        self.seller_profile = SellerProfile.objects.create(user=self.seller, timezone="Not/AZone")

        def project(status_, client=self.client_profile, seller=self.seller):
            return Project.objects.create(client=client, assigned_to=seller, title=f"P {status_}", status=status_)

        active = project("active")
        on_hold = project("on_hold")
        done = project("completed")
        project("cancelled")
        other = project("active", client=self.other_profile, seller=None)

        def invoice(proj, status_, cents, n):
            Invoice.objects.create(project=proj, number=f"INV-T-{n:04d}", status=status_, amount_total_cents=cents)

        invoice(active, Invoice.Status.PAID, 10_000, 1)
        invoice(done, Invoice.Status.PAID, 25_050, 2)
        invoice(on_hold, Invoice.Status.SENT, 99_999, 3)   # not paid
        invoice(done, Invoice.Status.VOID, 50_000, 4)      # not paid
        invoice(other, Invoice.Status.PAID, 7_000, 5)      # another client, unassigned

    # ── Who may read ─────────────────────────────────────────────────────
    def test_peer_stats_role_matrix(self):
        url = f"/admin/communications/{self.client_profile.pk}/peer-stats/"
        self.assertIn(self.api.get(url).status_code, (401, 403))
        for user in (self.buyer, self.other_buyer, self.seller):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.get(url).status_code, status.HTTP_403_FORBIDDEN)
        self.api.force_authenticate(self.staff)
        self.assertEqual(self.api.get(url).status_code, status.HTTP_200_OK)

    def test_team_stats_needs_sign_in_and_is_the_callers_own(self):
        self.assertIn(self.api.get(TEAM_STATS_URL).status_code, (401, 403))
        self.api.force_authenticate(self.other_buyer)
        data = self.api.get(TEAM_STATS_URL).json()
        self.assertEqual(data["client"]["id"], self.other_profile.pk)
        self.assertEqual(data["client"]["total_spent_cents"], 7_000)
        self.assertIsNone(data["seller"])

    # ── Numbers ──────────────────────────────────────────────────────────
    def test_client_block_counts_and_paid_cents(self):
        self.api.force_authenticate(self.staff)
        data = self.api.get(f"/admin/communications/{self.client_profile.pk}/peer-stats/").json()
        self.assertEqual(data["name"], "Bea Buyer")
        self.assertIsNone(data["seller"])
        self.assertEqual(data["client"], {
            "id": self.client_profile.pk,
            "projects_created": 4,
            "projects_completed": 1,
            "active_orders": 2,              # active + on hold
            "total_spent_cents": 35_050,     # paid only: not sent, not void
            "timezone": "Asia/Dhaka",
            "country": "BD",
        })

    def test_seller_block_by_slr_id_and_invalid_timezone(self):
        self.api.force_authenticate(self.staff)
        data = self.api.get(f"/admin/communications/{self.seller_profile.pk}/peer-stats/").json()
        self.assertIsNone(data["client"])
        self.assertEqual(data["seller"], {
            "id": self.seller_profile.pk,
            "projects_completed": 1,
            "active_orders": 2,
            "earnings_cents": 35_050,
            "timezone": None,                # "Not/AZone" isn't a real zone
        })

    def test_peer_stats_by_thread_id_and_username_never_create_threads(self):
        self.api.force_authenticate(self.staff)
        by_name = self.api.get("/admin/communications/buyer/peer-stats/")
        self.assertEqual(by_name.status_code, 200)
        self.assertFalse(ChatThread.objects.filter(client=self.buyer).exists())
        thread = ChatThread.objects.create(client=self.buyer)
        by_thread = self.api.get(f"/admin/communications/{thread.pk}/peer-stats/")
        self.assertEqual(by_thread.json()["client"]["id"], self.client_profile.pk)

    def test_peer_stats_unknown_or_staff_target(self):
        self.api.force_authenticate(self.staff)
        self.assertEqual(self.api.get("/admin/communications/nobody/peer-stats/").status_code, 404)
        self.assertEqual(self.api.get("/admin/communications/staff/peer-stats/").status_code, 400)

    @override_settings(SUPPORT_TIMEZONE="Europe/London")
    def test_team_timezone_comes_from_settings(self):
        self.api.force_authenticate(self.seller)
        data = self.api.get(TEAM_STATS_URL).json()
        self.assertEqual(data["team_timezone"], "Europe/London")
        self.assertEqual(data["seller"]["earnings_cents"], 35_050)

    @override_settings(SUPPORT_TIMEZONE="Mars/Base")
    def test_bad_team_timezone_falls_back_to_utc(self):
        self.api.force_authenticate(self.buyer)
        self.assertEqual(self.api.get(TEAM_STATS_URL).json()["team_timezone"], "UTC")
