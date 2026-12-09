"""
Client and seller conversations: /client/chat/… and /seller/chat/….

Role matrix for every endpoint (anonymous, client A, client B, the seller, another
seller, staff), the rule that only a client can start a conversation with a seller,
read state per side, the role each message is sent in, notices, and the admin inbox
staying on support threads.
"""
from unittest import mock

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.chat import services
from apps.chat.models import ChatMessage, ChatThread
from apps.notifications.models import Notification
from apps.projects.models import Project
from apps.users.models import ClientProfile, CustomUser, SellerProfile

Kind = ChatThread.Kind
Role = ChatMessage.Role


def make_user(username, **extra):
    return CustomUser.objects.create_user(
        username=username, email=f"{username}@example.test", password="pw-test-12345", **extra
    )


def make_seller(username, public=True, **extra):
    user = make_user(username, **extra)
    profile = SellerProfile.objects.create(
        user=user, display_name=f"{username.title()} Studio", is_public=public, status="active"
    )
    return user, profile


class ChatThreadBase(TestCase):
    def setUp(self):
        cache.clear()
        layer = mock.Mock()
        layer.group_send = mock.AsyncMock()
        patcher = mock.patch("apps.chat.services.get_channel_layer", return_value=layer)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.layer = layer

        self.api = APIClient()
        self.client_a = make_user("client_a", first_name="Ada", last_name="lovelace")
        ClientProfile.objects.create(user=self.client_a)
        self.client_b = make_user("client_b")
        ClientProfile.objects.create(user=self.client_b)
        self.seller, self.seller_profile = make_seller("seller_s", first_name="Sid")
        self.other_seller, _ = make_seller("seller_o")
        self.private_seller, self.private_profile = make_seller("seller_p", public=False)
        self.staff = make_user("staff", is_staff=True)

    def as_user(self, user):
        self.api.force_authenticate(user)

    def start(self, client_user, ref=None, text="Hello, can you help?"):
        self.as_user(client_user)
        return self.api.post(
            f"/client/chat/sellers/{ref or self.seller_profile.slug}/messages/", {"text": text}, format="json"
        )

    def started_thread(self):
        res = self.start(self.client_a)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        return ChatThread.objects.get(pk=res.json()["thread_id"])


class StartConversationTests(ChatThreadBase):
    def test_client_starts_a_conversation_with_a_public_seller(self):
        res = self.start(self.client_a)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        thread = ChatThread.objects.get(pk=res.json()["thread_id"])
        self.assertEqual((thread.kind, thread.client, thread.seller), (Kind.DIRECT, self.client_a, self.seller))
        message = res.json()["message"]
        self.assertEqual(message["sender_role"], "client")
        self.assertEqual(message["sender"]["id"], self.client_a.pk)

    def test_the_second_message_reuses_the_conversation(self):
        first = self.start(self.client_a).json()["thread_id"]
        second = self.start(self.client_a, ref=self.seller_profile.pk, text="Also…").json()["thread_id"]
        self.assertEqual(first, second)
        self.assertEqual(ChatThread.objects.filter(kind=Kind.DIRECT).count(), 1)

    def test_an_invalid_first_message_leaves_no_thread(self):
        res = self.start(self.client_a, text="   ")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(ChatThread.objects.filter(kind=Kind.DIRECT).exists())

    def test_a_private_seller_is_not_found(self):
        res = self.start(self.client_a, ref=self.private_profile.pk)
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(ChatThread.objects.filter(kind=Kind.DIRECT).exists())

    def test_a_private_seller_can_be_reached_from_a_shared_project(self):
        Project.objects.create(
            client=self.client_a.client_profile, title="Scraper", assigned_to=self.private_seller
        )
        res = self.start(self.client_a, ref=self.private_profile.pk)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        # Another client without that project still can't.
        self.assertEqual(self.start(self.client_b, ref=self.private_profile.pk).status_code, 404)

    def test_unknown_seller_is_not_found(self):
        self.assertEqual(self.start(self.client_a, ref="nobody").status_code, status.HTTP_404_NOT_FOUND)

    def test_a_seller_cannot_message_themselves(self):
        res = self.start(self.seller)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_a_seller_only_account_writes_as_a_client_and_gets_a_client_profile(self):
        self.assertFalse(ClientProfile.objects.filter(user=self.other_seller).exists())
        res = self.start(self.other_seller)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertEqual(res.json()["message"]["sender_role"], "client")
        self.assertTrue(ClientProfile.objects.filter(user=self.other_seller).exists())

    def test_seller_card_before_and_after_the_first_message(self):
        self.as_user(self.client_a)
        url = f"/client/chat/sellers/{self.seller_profile.slug}/"
        before = self.api.get(url).json()
        self.assertIsNone(before["thread_id"])
        self.assertEqual(before["seller"]["seller_id"], self.seller_profile.pk)
        self.assertEqual(before["seller"]["name"], "Seller_S Studio")
        self.assertFalse(ChatThread.objects.filter(kind=Kind.DIRECT).exists())  # looking creates nothing
        thread = self.started_thread()
        self.as_user(self.client_a)
        self.assertEqual(self.api.get(url).json()["thread_id"], thread.pk)

    def test_who_can_start(self):
        url = f"/client/chat/sellers/{self.seller_profile.slug}/messages/"
        self.api.force_authenticate(None)
        self.assertEqual(self.api.post(url, {"text": "hi"}, format="json").status_code, 401)
        self.as_user(self.staff)
        self.assertEqual(self.api.post(url, {"text": "hi"}, format="json").status_code, 403)
        # Sellers have no way to open a conversation with a client.
        self.as_user(self.seller)
        self.assertEqual(
            self.api.post(f"/seller/chat/clients/{self.client_a.pk}/messages/", {"text": "hi"}).status_code, 404
        )


class DirectConversationAccessTests(ChatThreadBase):
    def setUp(self):
        super().setUp()
        self.thread = self.started_thread()
        self.msg_url = f"/client/chat/threads/{self.thread.pk}/messages/"
        self.seller_msg_url = f"/seller/chat/threads/{self.thread.pk}/messages/"

    def test_the_seller_replies_as_seller(self):
        self.as_user(self.seller)
        res = self.api.post(self.seller_msg_url, {"text": "Sure, what do you need?"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertEqual(res.json()["sender_role"], "seller")

    def test_role_matrix_for_reading_and_writing(self):
        cases = [
            (None, self.msg_url, 401),
            (self.client_a, self.msg_url, 200),
            (self.client_b, self.msg_url, 404),
            (self.seller, self.seller_msg_url, 200),
            (self.seller, self.msg_url, 404),  # the seller's side is /seller/chat/
            (self.other_seller, self.seller_msg_url, 404),
            (self.staff, self.msg_url, 403),
            (self.staff, self.seller_msg_url, 403),
        ]
        for user, url, expected in cases:
            with self.subTest(user=getattr(user, "username", None), url=url):
                self.api.force_authenticate(user)
                self.assertEqual(self.api.get(url).status_code, expected)
                posted = self.api.post(url, {"text": "x"}, format="json").status_code
                self.assertEqual(posted, 201 if expected == 200 else expected)

    def test_staff_cannot_write_in_a_direct_conversation(self):
        with self.assertRaises(services.PermissionDenied):
            services.post_message(self.thread, self.staff, "Hello from staff")
        self.assertTrue(services.can_view_thread(self.staff, self.thread))

    def test_lists_show_only_conversations_with_messages(self):
        ChatThread.objects.create(kind=Kind.DIRECT, client=self.client_b, seller=self.seller)  # empty
        self.as_user(self.seller)
        rows = self.api.get("/seller/chat/threads/").json()
        self.assertEqual([r["id"] for r in rows], [self.thread.pk])
        other = rows[0]["other"]
        self.assertEqual((other["role"], other["name"], other["user_id"]), ("client", "Ada L.", self.client_a.pk))
        self.assertEqual(rows[0]["unread_count"], 1)
        self.assertFalse(rows[0]["last_message"]["from_me"])

        self.as_user(self.client_a)
        rows = self.api.get("/client/chat/threads/").json()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["other"]["seller_slug"], self.seller_profile.slug)
        self.assertEqual(rows[0]["unread_count"], 0)  # their own message
        self.assertTrue(rows[0]["last_message"]["from_me"])

        self.as_user(self.client_b)
        self.assertEqual(self.api.get("/client/chat/threads/").json(), [])

    def test_client_list_hides_the_slug_of_a_private_seller(self):
        self.seller_profile.is_public = False
        self.seller_profile.save()
        self.as_user(self.client_a)
        row = self.api.get("/client/chat/threads/").json()[0]
        self.assertIsNone(row["other"]["seller_slug"])
        self.assertEqual(row["other"]["seller_id"], self.seller_profile.pk)

    def test_seller_area_needs_a_seller_profile(self):
        self.as_user(self.client_a)
        self.assertEqual(self.api.get("/seller/chat/threads/").status_code, 403)
        self.assertEqual(self.api.get("/seller/chat/support/").status_code, 403)


class ReadStateTests(ChatThreadBase):
    def setUp(self):
        super().setUp()
        self.thread = self.started_thread()
        self.as_user(self.seller)
        self.api.post(f"/seller/chat/threads/{self.thread.pk}/messages/", {"text": "Hi Ada"}, format="json")

    def unread(self, user):
        return ChatMessage.objects.filter(services.unread_for(user, self.thread)).count()

    def test_history_does_not_mark_anything_read(self):
        self.as_user(self.client_a)
        res = self.api.get(f"/client/chat/threads/{self.thread.pk}/messages/", {"limit": 50})
        self.assertEqual(len(res.json()["results"]), 2)
        self.assertEqual(self.unread(self.client_a), 1)

    def test_read_marks_only_the_other_sides_messages(self):
        self.as_user(self.client_a)
        res = self.api.post(f"/client/chat/threads/{self.thread.pk}/read/")
        self.assertEqual(res.json(), {"marked_read": 1})
        self.assertTrue(ChatMessage.objects.get(text="Hi Ada").is_read)
        self.assertFalse(ChatMessage.objects.get(text="Hello, can you help?").is_read)
        self.assertEqual(self.unread(self.seller), 1)

    def test_reading_with_nothing_new_sends_no_receipt(self):
        self.as_user(self.client_a)
        self.api.post(f"/client/chat/threads/{self.thread.pk}/read/")
        self.layer.group_send.reset_mock()
        self.assertEqual(self.api.post(f"/client/chat/threads/{self.thread.pk}/read/").json(), {"marked_read": 0})
        self.layer.group_send.assert_not_called()

    def test_another_client_cannot_mark_it_read(self):
        self.as_user(self.client_b)
        self.assertEqual(self.api.post(f"/client/chat/threads/{self.thread.pk}/read/").status_code, 404)


class NoticeTests(ChatThreadBase):
    def notices(self, user):
        return Notification.objects.filter(recipient=user, kind=Notification.Kind.CHAT_MESSAGE)

    def test_the_seller_gets_one_notice_per_conversation_until_read(self):
        thread = self.started_thread()
        self.start(self.client_a, text="Second message")
        notices = self.notices(self.seller)
        self.assertEqual(notices.count(), 1)
        notice = notices.get()
        self.assertEqual(notice.role, "seller")
        self.assertEqual(notice.title, "New message from Ada L.")
        self.assertEqual(notice.link, f"/dashboard/comms?thread={thread.pk}")

        # Opening the conversation reads the notice; the next message brings a new one.
        self.as_user(self.seller)
        self.api.post(f"/seller/chat/threads/{thread.pk}/read/")
        self.assertIsNotNone(self.notices(self.seller).get().read_at)
        self.start(self.client_a, text="Third")
        self.assertEqual(self.notices(self.seller).filter(read_at__isnull=True).count(), 1)

    def test_the_client_hears_about_the_sellers_reply(self):
        thread = self.started_thread()
        self.as_user(self.seller)
        self.api.post(f"/seller/chat/threads/{thread.pk}/messages/", {"text": "On it"}, format="json")
        notice = self.notices(self.client_a).get()
        self.assertEqual((notice.role, notice.title), ("buyer", "New message from Seller_S Studio"))
        self.assertFalse(self.notices(self.seller).filter(title__contains="Seller_S").exists())

    def test_support_messages_send_no_notice(self):
        self.as_user(self.client_a)
        self.api.post("/client/chat/support/messages/", {"text": "Hi team"}, format="json")
        self.assertFalse(Notification.objects.filter(kind=Notification.Kind.CHAT_MESSAGE).exists())


class SupportThreadTests(ChatThreadBase):
    def setUp(self):
        super().setUp()
        self.both = make_user("both_user")
        ClientProfile.objects.create(user=self.both)
        SellerProfile.objects.create(user=self.both)

    def test_summary_creates_nothing(self):
        self.as_user(self.client_a)
        res = self.api.get("/client/chat/support/").json()
        self.assertEqual(res["thread_id"], None)
        self.assertEqual(res["unread_count"], 0)
        self.assertFalse(ChatThread.objects.filter(client=self.client_a).exists())

    def test_one_shared_thread_and_each_message_keeps_its_mode(self):
        self.as_user(self.both)
        as_client = self.api.post("/client/chat/support/messages/", {"text": "About my order"}, format="json").json()
        as_seller = self.api.post("/seller/chat/support/messages/", {"text": "About my payout"}, format="json").json()
        self.assertEqual(as_client["thread_id"], as_seller["thread_id"])
        self.assertEqual(as_client["message"]["sender_role"], "client")
        self.assertEqual(as_seller["message"]["sender_role"], "seller")
        self.assertEqual(ChatThread.objects.filter(client=self.both, kind=Kind.SUPPORT).count(), 1)

    def test_staff_replies_count_as_unread_for_the_member(self):
        thread = services.support_thread_for(self.client_a, create=True)
        services.post_message(thread, self.staff, "Hello from the team")
        self.as_user(self.client_a)
        summary = self.api.get("/client/chat/support/").json()
        self.assertEqual(summary["thread_id"], thread.pk)
        self.assertEqual(summary["unread_count"], 1)
        self.assertEqual(summary["last_message"]["sender_role"], "staff")
        self.api.post(f"/client/chat/threads/{thread.pk}/read/")
        self.assertEqual(self.api.get("/client/chat/support/").json()["unread_count"], 0)

    def test_support_thread_is_open_from_either_side_but_not_to_others(self):
        thread = services.support_thread_for(self.both, create=True)
        self.as_user(self.both)
        self.assertEqual(self.api.get(f"/client/chat/threads/{thread.pk}/messages/").status_code, 200)
        self.assertEqual(self.api.get(f"/seller/chat/threads/{thread.pk}/messages/").status_code, 200)
        self.as_user(self.client_a)
        self.assertEqual(self.api.get(f"/client/chat/threads/{thread.pk}/messages/").status_code, 404)

    def test_support_attachment_counts_against_the_upload_limit(self):
        from rest_framework.throttling import SimpleRateThrottle

        rates = {"chat_message": "100/hour", "chat_upload": "1/hour"}
        pdf = lambda: SimpleUploadedFile("brief.pdf", b"%PDF-1.4 test", content_type="application/pdf")
        with mock.patch.object(SimpleRateThrottle, "THROTTLE_RATES", rates):
            self.as_user(self.client_a)
            url = "/client/chat/support/messages/"
            self.assertEqual(self.api.post(url, {"attachment": pdf()}, format="multipart").status_code, 201)
            self.assertEqual(self.api.post(url, {"attachment": pdf()}, format="multipart").status_code, 429)
            self.assertEqual(self.api.post(url, {"text": "still fine"}, format="multipart").status_code, 201)


class AdminInboxScopeTests(ChatThreadBase):
    def test_admin_inbox_lists_support_threads_only(self):
        direct = self.started_thread()
        support = services.support_thread_for(self.client_b, create=True)
        services.post_message(support, self.client_b, "Hi team")
        self.as_user(self.staff)
        ids = [row["id"] for row in self.api.get("/admin/communications/").json()]
        self.assertIn(support.pk, ids)
        self.assertNotIn(direct.pk, ids)
        res = self.api.post(f"/admin/communications/{direct.pk}/send_message/", {"text": "x"})
        # A direct thread's id isn't a support thread: no client or seller matches it either.
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(ChatMessage.objects.filter(thread=direct, sender=self.staff).exists())

    def test_direct_messages_stay_out_of_the_staff_inbox_feed(self):
        self.started_thread()
        groups = [call.args[0] for call in self.layer.group_send.call_args_list]
        self.assertTrue(any(g.startswith("chat_") for g in groups))
        self.assertNotIn("guest_admin_watch", groups)


class SenderRoleTests(ChatThreadBase):
    def test_a_message_without_a_role_gets_one_from_its_sender(self):
        support = ChatThread.objects.create(client=self.seller)
        cases = [
            (support, None, Role.SYSTEM),
            (support, self.staff, Role.STAFF),
            (support, self.seller, Role.SELLER),  # seller-only account
        ]
        direct = ChatThread.objects.create(kind=Kind.DIRECT, client=self.client_a, seller=self.seller)
        cases += [(direct, self.client_a, Role.CLIENT), (direct, self.seller, Role.SELLER)]
        for thread, sender, expected in cases:
            with self.subTest(sender=getattr(sender, "username", None), kind=thread.kind):
                msg = ChatMessage.objects.create(thread=thread, sender=sender, text="x")
                self.assertEqual(msg.sender_role, expected)

    def test_a_system_notice_serializes_without_a_sender(self):
        thread = services.support_thread_for(self.client_a, create=True)
        data = services.create_chat_message(thread, None, "Your project is complete.", role=Role.SYSTEM)
        self.assertEqual(data["sender"], {"id": None, "name": "Dr Python", "avatar": None})
        self.assertFalse(data["from_client"])

    def test_one_support_thread_per_user_and_no_self_conversation(self):
        from django.db import IntegrityError, transaction

        services.support_thread_for(self.client_a, create=True)
        with self.assertRaises(IntegrityError), transaction.atomic():
            ChatThread.objects.create(client=self.client_a, kind=Kind.SUPPORT)
        with self.assertRaises(IntegrityError), transaction.atomic():
            ChatThread.objects.create(client=self.seller, seller=self.seller, kind=Kind.DIRECT)
        with self.assertRaises(IntegrityError), transaction.atomic():
            ChatThread.objects.create(client=self.client_a, kind=Kind.DIRECT)  # direct needs a seller


class AdminDirectConversationTests(ChatThreadBase):
    """Staff read client↔seller conversations (disputes) but never write, clear or mark them."""

    LIST = "/admin/direct-conversations/"

    def setUp(self):
        super().setUp()
        self.thread = self.started_thread()
        self.as_user(self.seller)
        self.api.post(f"/seller/chat/threads/{self.thread.pk}/messages/", {"text": "Sure, tell me more."}, format="json")
        # A started-then-empty conversation is not listed.
        self.empty = ChatThread.objects.create(kind=Kind.DIRECT, client=self.client_b, seller=self.other_seller)

    def history(self, query=""):
        return self.api.get(f"{self.LIST}{self.thread.pk}/messages/{query}")

    def test_role_matrix(self):
        for user, expected in (
            (None, status.HTTP_401_UNAUTHORIZED),
            (self.client_a, status.HTTP_403_FORBIDDEN),
            (self.client_b, status.HTTP_403_FORBIDDEN),
            (self.seller, status.HTTP_403_FORBIDDEN),
            (self.staff, status.HTTP_200_OK),
        ):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.get(self.LIST).status_code, expected, user)
            self.assertEqual(self.history().status_code, expected, user)

    def test_list_shows_both_sides_and_the_last_message(self):
        self.as_user(self.staff)
        rows = self.api.get(self.LIST).json()
        self.assertEqual([r["id"] for r in rows], [self.thread.pk])
        row = rows[0]
        self.assertEqual(row["client"]["name"], "Ada lovelace")
        self.assertEqual(row["client"]["email"], "client_a@example.test")
        self.assertEqual(row["client"]["profile_id"], self.client_a.client_profile.pk)
        self.assertEqual(row["seller"]["name"], "Seller_S Studio")
        self.assertEqual(row["seller"]["profile_id"], self.seller_profile.pk)
        self.assertEqual(row["message_count"], 2)
        self.assertEqual(row["last_message"]["text"], "Sure, tell me more.")
        self.assertEqual(row["last_message"]["sender_role"], Role.SELLER)

    def test_history_pages_and_marks_nothing_read(self):
        self.as_user(self.staff)
        res = self.history("?limit=1")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        body = res.json()
        self.assertTrue(body["has_more"])
        self.assertEqual([m["sender_role"] for m in body["results"]], [Role.SELLER])
        older = self.history(f"?limit=10&before={body['results'][0]['id']}").json()
        self.assertEqual([m["sender_role"] for m in older["results"]], [Role.CLIENT])
        self.assertFalse(ChatMessage.objects.filter(thread=self.thread, is_read=True).exists())
        self.layer.group_send.reset_mock()
        self.history()
        self.layer.group_send.assert_not_called()  # no read receipt

    def test_support_threads_and_unknown_ids_are_not_found(self):
        self.as_user(self.staff)
        support = services.support_thread_for(self.client_a, create=True)
        for pk in (support.pk, 999999, "abc"):
            self.assertEqual(self.api.get(f"{self.LIST}{pk}/messages/").status_code, status.HTTP_404_NOT_FOUND, pk)

    def test_staff_have_no_write_routes_here(self):
        self.as_user(self.staff)
        self.assertEqual(self.api.post(self.LIST, {}).status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        res = self.api.post(f"{self.LIST}{self.thread.pk}/messages/", {"text": "hi"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.api.delete(f"{self.LIST}{self.thread.pk}/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.thread.messages.count(), 2)

    def test_the_list_query_count_does_not_grow_with_rows(self):
        for i in range(3):
            client = make_user(f"extra_client_{i}")
            ClientProfile.objects.create(user=client)
            self.start(client)
        self.as_user(self.staff)
        with self.assertNumQueries(2):  # the rows, then their open support requests, however many rows
            self.api.get(self.LIST)
