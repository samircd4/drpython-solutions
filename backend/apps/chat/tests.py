import io
import shutil
import tempfile
from unittest import mock

from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.chat.models import ChatThread, ChatMessage, GuestChatMessage, GuestChatSession
from apps.chat.services import MAX_ATTACHMENT_BYTES, MAX_TEXT_LENGTH
from apps.users.models import ClientProfile, CustomUser, SellerProfile

CLIENT_SEND_URL = "/client/communications/send_message/"
CLIENT_MESSAGES_URL = "/client/communications/messages/"

TEMP_MEDIA = tempfile.mkdtemp(prefix="chat-tests-")


def png_file(name="shot.png"):
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), "teal").save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


def pdf_file(name="brief.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4\n%fake but valid header\n", content_type="application/pdf")


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class ChatAttachmentTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()  # reset throttle counters
        self.layer = mock.Mock()
        self.layer.group_send = mock.AsyncMock()
        patcher = mock.patch("apps.chat.services.get_channel_layer", return_value=self.layer)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.api = APIClient()
        self.client_a = CustomUser.objects.create_user(username="client_a", email="a@example.com", password="pw-a-12345")
        self.client_b = CustomUser.objects.create_user(username="client_b", email="b@example.com", password="pw-b-12345")
        self.staff = CustomUser.objects.create_user(username="staff", email="s@example.com", password="pw-s-12345", is_staff=True)
        self.thread_b = ChatThread.objects.create(client=self.client_b)

    # ── Permissions ────────────────────────────────────────────────────────
    def test_anonymous_cannot_send(self):
        res = self.api.post(CLIENT_SEND_URL, {"attachment": pdf_file()}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(ChatMessage.objects.count(), 0)

    def test_client_message_lands_in_own_thread_only(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(
            CLIENT_SEND_URL,
            {"text": "hi", "attachment": pdf_file(), "thread": self.thread_b.pk},
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        msg = ChatMessage.objects.get()
        self.assertEqual(msg.thread.client, self.client_a)
        self.assertEqual(self.thread_b.messages.count(), 0)

    def test_client_history_excludes_other_threads(self):
        ChatMessage.objects.create(thread=self.thread_b, sender=self.client_b, text="secret")
        self.api.force_authenticate(self.client_a)
        res = self.api.get(CLIENT_MESSAGES_URL)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, [])

    def test_non_staff_cannot_use_admin_send(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(
            f"/admin/communications/{self.thread_b.pk}/send_message/",
            {"text": "x"},
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # ── Validation ─────────────────────────────────────────────────────────
    def test_valid_pdf_is_saved_and_broadcast(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(CLIENT_SEND_URL, {"attachment": pdf_file()}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data["attachment"])
        self.assertRegex(res.data["attachment_name"], r"^brief(_\w+)?\.pdf$")
        self.assertGreater(res.data["attachment_size"], 0)
        self.assertTrue(res.data["from_client"])

        group_send = self.layer.group_send
        groups = [c.args[0] for c in group_send.call_args_list]
        thread = ChatThread.objects.get(client=self.client_a)
        self.assertIn(f"chat_{thread.pk}", groups)
        self.assertIn("guest_admin_watch", groups)

    def test_valid_png_is_accepted(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(CLIENT_SEND_URL, {"text": "look", "attachment": png_file()}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_disallowed_extension_rejected(self):
        self.api.force_authenticate(self.client_a)
        bad = SimpleUploadedFile("run.exe", b"MZ\x90\x00", content_type="application/octet-stream")
        res = self.api.post(CLIENT_SEND_URL, {"attachment": bad}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(ChatMessage.objects.count(), 0)

    def test_html_rejected(self):
        self.api.force_authenticate(self.client_a)
        bad = SimpleUploadedFile("page.html", b"<script>alert(1)</script>", content_type="text/html")
        res = self.api.post(CLIENT_SEND_URL, {"attachment": bad}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_fake_image_rejected(self):
        self.api.force_authenticate(self.client_a)
        fake = SimpleUploadedFile("cat.png", b"<?php echo 1; ?>", content_type="image/png")
        res = self.api.post(CLIENT_SEND_URL, {"attachment": fake}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_fake_pdf_rejected(self):
        self.api.force_authenticate(self.client_a)
        fake = SimpleUploadedFile("doc.pdf", b"not a pdf", content_type="application/pdf")
        res = self.api.post(CLIENT_SEND_URL, {"attachment": fake}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_oversize_file_rejected(self):
        self.api.force_authenticate(self.client_a)
        big = SimpleUploadedFile("big.pdf", b"%PDF-" + b"0" * MAX_ATTACHMENT_BYTES, content_type="application/pdf")
        res = self.api.post(CLIENT_SEND_URL, {"attachment": big}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_empty_message_rejected(self):
        self.api.force_authenticate(self.client_a)
        res = self.api.post(CLIENT_SEND_URL, {"text": "   "}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # ── Staff ──────────────────────────────────────────────────────────────
    def test_staff_send_with_file_is_broadcast(self):
        self.api.force_authenticate(self.staff)
        res = self.api.post(
            f"/admin/communications/{self.thread_b.pk}/send_message/",
            {"text": "here you go", "attachment": pdf_file("invoice.pdf")},
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res.data["from_client"])
        groups = [c.args[0] for c in self.layer.group_send.call_args_list]
        self.assertIn(f"chat_{self.thread_b.pk}", groups)

    def test_staff_send_also_validates(self):
        self.api.force_authenticate(self.staff)
        bad = SimpleUploadedFile("x.sh", b"rm -rf /", content_type="text/x-sh")
        res = self.api.post(
            f"/admin/communications/{self.thread_b.pk}/send_message/",
            {"attachment": bad},
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # ── Throttling ─────────────────────────────────────────────────────────
    def test_client_send_is_throttled(self):
        from rest_framework.throttling import SimpleRateThrottle
        rates = {"chat_message": "2/hour", "chat_upload": "30/hour"}
        with mock.patch.object(SimpleRateThrottle, "THROTTLE_RATES", rates):
            self.api.force_authenticate(self.client_a)
            for _ in range(2):
                self.assertEqual(
                    self.api.post(CLIENT_SEND_URL, {"text": "x"}, format="multipart").status_code,
                    status.HTTP_201_CREATED,
                )
            res = self.api.post(CLIENT_SEND_URL, {"text": "x"}, format="multipart")
            self.assertEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_the_upload_limit_counts_only_files(self):
        """Text messages aren't held to the hourly upload limit (they used to be: 30 messages an hour)."""
        from rest_framework.throttling import SimpleRateThrottle
        rates = {"chat_message": "100/hour", "chat_upload": "1/hour"}
        with mock.patch.object(SimpleRateThrottle, "THROTTLE_RATES", rates):
            self.api.force_authenticate(self.client_a)
            ok = self.api.post(CLIENT_SEND_URL, {"attachment": pdf_file()}, format="multipart")
            self.assertEqual(ok.status_code, status.HTTP_201_CREATED)
            again = self.api.post(CLIENT_SEND_URL, {"attachment": pdf_file()}, format="multipart")
            self.assertEqual(again.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
            for _ in range(3):
                self.assertEqual(
                    self.api.post(CLIENT_SEND_URL, {"text": "x"}, format="multipart").status_code,
                    status.HTTP_201_CREATED,
                )


class AdminThreadLookupTests(TestCase):
    """The admin thread endpoints: reading never creates, staff can't be targets."""

    def setUp(self):
        self.layer = mock.Mock()
        self.layer.group_send = mock.AsyncMock()
        for target in ("apps.chat.services.get_channel_layer", "channels.layers.get_channel_layer"):
            patcher = mock.patch(target, return_value=self.layer)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.api = APIClient()
        self.staff = CustomUser.objects.create_user(username="staff", email="s@example.com", password="pw-s-12345", is_staff=True)
        self.other_staff = CustomUser.objects.create_user(username="staff2", email="s2@example.com", password="pw-s-12345", is_staff=True)
        self.client_user = CustomUser.objects.create_user(username="newbie", email="n@example.com", password="pw-n-12345")
        self.api.force_authenticate(self.staff)

    def test_reading_a_missing_thread_creates_nothing(self):
        res = self.api.get("/admin/communications/newbie/messages/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json(), [])
        self.assertFalse(ChatThread.objects.filter(client=self.client_user).exists())

    def test_sending_starts_the_thread(self):
        res = self.api.post("/admin/communications/newbie/send_message/", {"text": "Welcome"}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(ChatThread.objects.filter(client=self.client_user).exists())

    def test_staff_cannot_be_a_thread_target(self):
        res = self.api.post("/admin/communications/staff2/send_message/", {"text": "hi"}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(ChatThread.objects.filter(client=self.other_staff).exists())

    def test_unknown_target_is_404(self):
        res = self.api.post("/admin/communications/nobody/send_message/", {"text": "hi"}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_deleting_a_missing_thread_is_404_and_creates_nothing(self):
        for url in ("/admin/communications/newbie/delete_thread/", "/admin/communications/newbie/clear_messages/"):
            self.assertEqual(self.api.delete(url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(ChatThread.objects.exists())

    def test_threads_cannot_be_created_or_edited_directly(self):
        thread = ChatThread.objects.create(client=self.client_user)
        self.assertEqual(
            self.api.post("/admin/communications/", {"client": self.client_user.pk}).status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertEqual(
            self.api.patch(f"/admin/communications/{thread.pk}/", {}).status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertEqual(
            self.api.delete(f"/admin/communications/{thread.pk}/").status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )


class GuestReplyTests(TestCase):
    def setUp(self):
        self.layer = mock.Mock()
        self.layer.group_send = mock.AsyncMock()
        patcher = mock.patch("channels.layers.get_channel_layer", return_value=self.layer)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.api = APIClient()
        self.staff = CustomUser.objects.create_user(username="staff", email="s@example.com", password="pw-s-12345", is_staff=True)
        self.api.force_authenticate(self.staff)
        self.session = GuestChatSession.objects.create()

    def url(self, pk=None, suffix="reply/"):
        return f"/admin/guest-communications/{pk or self.session.pk}/{suffix}"

    def test_reply_is_saved(self):
        res = self.api.post(self.url(), {"text": " thanks "}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        msg = GuestChatMessage.objects.get()
        self.assertEqual(msg.text, "thanks")
        self.assertFalse(msg.from_guest)

    def test_overlong_reply_is_rejected(self):
        res = self.api.post(self.url(), {"text": "x" * (MAX_TEXT_LENGTH + 1)}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(GuestChatMessage.objects.count(), 0)

    def test_empty_reply_is_rejected(self):
        res = self.api.post(self.url(), {"text": "   "}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_malformed_session_id_is_404(self):
        self.assertEqual(self.api.get("/admin/guest-communications/not-a-uuid/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.api.post(self.url("not-a-uuid"), {"text": "hi"}, format="json").status_code, status.HTTP_404_NOT_FOUND)

    def test_non_staff_cannot_reply(self):
        user = CustomUser.objects.create_user(username="client", email="c@example.com", password="pw-c-12345")
        self.api.force_authenticate(user)
        res = self.api.post(self.url(), {"text": "hi"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)


class ChatListAndPagingTests(TestCase):
    """Phase 2: list summaries are annotations (fixed query count) and history pages."""

    def setUp(self):
        cache.clear()
        self.api = APIClient()
        self.staff = CustomUser.objects.create_user(username="staff", email="s@example.com", password="pw-s-12345", is_staff=True)
        self.api.force_authenticate(self.staff)

    def make_client(self, n, messages=2, unread=1):
        user = CustomUser.objects.create_user(username=f"c{n}", email=f"c{n}@example.com", password="pw-c-12345")
        ClientProfile.objects.get_or_create(user=user)
        thread = ChatThread.objects.create(client=user)
        for i in range(messages):
            ChatMessage.objects.create(thread=thread, sender=user, text=f"hi {i}", is_read=i >= unread)
        ChatMessage.objects.create(thread=thread, sender=self.staff, text="", is_read=False, attachment="chat_attachments/x.pdf")
        return user, thread

    # ── Client and seller lists ──────────────────────────────────────────
    def test_client_list_summary(self):
        user, thread = self.make_client(1, messages=3, unread=2)
        row = next(r for r in self.api.get("/admin/clients/").json() if r["user_id"] == user.id)
        self.assertEqual(row["chat_thread_id"], thread.id)
        self.assertEqual(row["unread_count"], 2)
        self.assertEqual(row["last_message"]["text"], "Sent an attachment")  # attachment-only, from staff
        self.assertFalse(row["last_message"]["from_client"])
        self.assertFalse(row["last_message"]["is_read"])

    def test_client_list_query_count_does_not_grow_with_rows(self):
        self.make_client(1)
        with CaptureQueriesContext(connection) as one:
            self.assertEqual(self.api.get("/admin/clients/").status_code, 200)
        for n in range(2, 7):
            self.make_client(n)
        with CaptureQueriesContext(connection) as six:
            self.assertEqual(len(self.api.get("/admin/clients/").json()), 6)
        self.assertEqual(len(six), len(one))

    def test_listing_never_creates_threads(self):
        user = CustomUser.objects.create_user(username="quiet", email="q@example.com", password="pw-q-12345")
        ClientProfile.objects.get_or_create(user=user)
        row = next(r for r in self.api.get("/admin/clients/").json() if r["user_id"] == user.id)
        self.assertIsNone(row["chat_thread_id"])
        self.assertEqual(row["unread_count"], 0)
        self.assertIsNone(row["last_message"])
        self.assertFalse(ChatThread.objects.filter(client=user).exists())

    def test_seller_list_summary(self):
        user = CustomUser.objects.create_user(username="sel", email="sel@example.com", password="pw-s-12345")
        SellerProfile.objects.get_or_create(user=user)
        thread = ChatThread.objects.create(client=user)
        ChatMessage.objects.create(thread=thread, sender=user, text="ready", is_read=False)
        row = next(r for r in self.api.get("/admin/sellers/").json() if r["user_id"] == user.id)
        self.assertEqual((row["chat_thread_id"], row["unread_count"]), (thread.id, 1))
        self.assertEqual(row["last_message"]["text"], "ready")
        self.assertTrue(row["last_message"]["from_client"])

    def test_thread_list_query_count_does_not_grow_with_rows(self):
        self.make_client(1)
        with CaptureQueriesContext(connection) as one:
            self.api.get("/admin/communications/")
        for n in range(2, 7):
            self.make_client(n)
        with CaptureQueriesContext(connection) as six:
            res = self.api.get("/admin/communications/")
        self.assertEqual(len(res.json()), 6)
        self.assertEqual(len(six), len(one))

    # ── Visitor list ─────────────────────────────────────────────────────
    def test_guest_list_is_a_summary_without_messages(self):
        session = GuestChatSession.objects.create(name="Ada")
        GuestChatMessage.objects.create(session=session, text="first", from_guest=True)
        last = GuestChatMessage.objects.create(session=session, text="second", from_guest=True)
        GuestChatSession.objects.create(name="Empty")
        rows = self.api.get("/admin/guest-communications/").json()
        row = next(r for r in rows if r["id"] == str(session.pk))
        self.assertNotIn("messages", row)
        self.assertEqual(row["unread_count"], 2)
        self.assertEqual(row["last_message"]["id"], last.id)
        self.assertEqual(row["last_message"]["text"], "second")
        empty = next(r for r in rows if r["name"] == "Empty")
        self.assertIsNone(empty["last_message"])

    def test_guest_detail_returns_messages_already_marked_read(self):
        session = GuestChatSession.objects.create()
        GuestChatMessage.objects.create(session=session, text="hello", from_guest=True)
        with mock.patch("channels.layers.get_channel_layer", return_value=None):
            data = self.api.get(f"/admin/guest-communications/{session.pk}/").json()
        self.assertEqual([m["text"] for m in data["messages"]], ["hello"])
        self.assertTrue(data["messages"][0]["is_read"])
        self.assertEqual(data["unread_count"], 0)

    # ── History paging ───────────────────────────────────────────────────
    def test_admin_history_pages_newest_first_by_cursor(self):
        user, thread = self.make_client(1, messages=0)
        ChatMessage.objects.filter(thread=thread).delete()
        ids = [ChatMessage.objects.create(thread=thread, sender=user, text=f"m{i}").id for i in range(5)]
        url = f"/admin/communications/{thread.id}/messages/"
        with mock.patch("channels.layers.get_channel_layer", return_value=None):
            first = self.api.get(url, {"limit": 2}).json()
            self.assertEqual([m["text"] for m in first["results"]], ["m3", "m4"])  # oldest first within a page
            self.assertTrue(first["has_more"])
            second = self.api.get(url, {"limit": 2, "before": first["results"][0]["id"]}).json()
            self.assertEqual([m["text"] for m in second["results"]], ["m1", "m2"])
            last = self.api.get(url, {"limit": 2, "before": ids[1]}).json()
            self.assertEqual([m["text"] for m in last["results"]], ["m0"])
            self.assertFalse(last["has_more"])
            # Without limit: the whole history as a list, as before.
            self.assertEqual(len(self.api.get(url).json()), 5)

    def test_bad_paging_params_are_400(self):
        _, thread = self.make_client(1)
        url = f"/admin/communications/{thread.id}/messages/"
        for params in ({"limit": 0}, {"limit": 101}, {"limit": "x"}, {"limit": 5, "before": "y"}):
            self.assertEqual(self.api.get(url, params).status_code, 400, params)

    def test_paged_history_of_a_missing_thread_is_empty(self):
        CustomUser.objects.create_user(username="nothread", email="nt@example.com", password="pw-n-12345")
        res = self.api.get("/admin/communications/nothread/messages/", {"limit": 50})
        self.assertEqual(res.json(), {"results": [], "has_more": False})

    def test_client_history_pages_too(self):
        user, thread = self.make_client(1, messages=3, unread=0)
        self.api.force_authenticate(user)
        page = self.api.get(CLIENT_MESSAGES_URL, {"limit": 2}).json()
        self.assertEqual(len(page["results"]), 2)
        self.assertTrue(page["has_more"])
        # Loading history marks nothing read: the unread badge and the site widget load it
        # in the background. The open conversation marks messages read over the socket.
        self.assertTrue(ChatMessage.objects.filter(thread=thread, sender=self.staff, is_read=False).exists())
