import io
import shutil
import tempfile
from unittest import mock

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.chat.models import ChatThread, ChatMessage, GuestChatMessage, GuestChatSession
from apps.chat.services import MAX_ATTACHMENT_BYTES, MAX_TEXT_LENGTH
from apps.users.models import CustomUser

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
        from rest_framework.throttling import ScopedRateThrottle
        with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", {"chat_upload": "2/hour"}):
            self.api.force_authenticate(self.client_a)
            for _ in range(2):
                self.assertEqual(
                    self.api.post(CLIENT_SEND_URL, {"text": "x"}, format="multipart").status_code,
                    status.HTTP_201_CREATED,
                )
            res = self.api.post(CLIENT_SEND_URL, {"text": "x"}, format="multipart")
            self.assertEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)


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
