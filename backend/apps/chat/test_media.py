"""
Video attachments and protected chat media (phase 8, slice 8c).

Signed file links (/chat/files/<message_id>/): who can open them, forgery, expiry,
Range requests and the X-Accel-Redirect hand-off; the raw /media/chat_attachments/
path being closed; video validation (types, magic bytes, the 50 MB limit); and that
socket payloads are signed per recipient, never shared.
"""
import shutil
import tempfile
import time
from unittest import mock
from urllib.parse import parse_qs, urlsplit

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import status

from apps.chat import media, services
from apps.chat.models import ChatMessage
from apps.chat.test_threads import ChatThreadBase
from apps.chat.tests import pdf_file, png_file

TEMP_MEDIA = tempfile.mkdtemp(prefix="chat-media-tests-")

MP4_HEAD = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"
WEBM_HEAD = b"\x1a\x45\xdf\xa3\x9f\x42\x86\x81\x01"


def mp4_file(name="clip.mp4", size=2048):
    body = MP4_HEAD + bytes(range(256)) * (size // 256 + 1)
    return SimpleUploadedFile(name, body[:size], content_type="video/mp4")


def webm_file(name="clip.webm", size=1024):
    return SimpleUploadedFile(name, (WEBM_HEAD + b"\x00" * size)[:size], content_type="video/webm")


@override_settings(MEDIA_ROOT=TEMP_MEDIA, CHAT_MEDIA_ACCEL=False)
class MediaBase(ChatThreadBase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        super().setUp()
        self.thread = self.started_thread()  # client_a ↔ seller

    def send_file(self, user, upload, mode="client"):
        self.as_user(user)
        return self.api.post(
            f"/{mode}/chat/threads/{self.thread.pk}/messages/", {"attachment": upload}, format="multipart"
        )

    def message_with(self, upload):
        res = self.send_file(self.client_a, upload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        return ChatMessage.objects.get(pk=res.json()["id"]), res.json()

    def fetch(self, url, **headers):
        self.api.force_authenticate(None)  # the link alone is the credential
        self.api.cookies.clear()
        return self.api.get(url, **headers)

    def content(self, res):
        return b"".join(res.streaming_content) if res.streaming else res.content


class SignedLinkTests(MediaBase):
    def test_sender_gets_a_signed_link_not_the_raw_path(self):
        _, data = self.message_with(pdf_file())
        self.assertTrue(data["attachment"].startswith(f"/chat/files/{data['id']}/?u={self.client_a.pk}&exp="))
        self.assertNotIn("/media/", data["attachment"])
        self.assertEqual(data["attachment_name"].split(".")[-1], "pdf")

    def test_history_links_are_signed_for_the_reader(self):
        message, _ = self.message_with(pdf_file())
        for user, url in (
            (self.seller, f"/seller/chat/threads/{self.thread.pk}/messages/"),
            (self.staff, f"/admin/direct-conversations/{self.thread.pk}/messages/"),
        ):
            self.as_user(user)
            rows = self.api.get(url).json()
            link = next(m for m in rows if m["id"] == message.pk)["attachment"]
            self.assertEqual(parse_qs(urlsplit(link).query)["u"], [str(user.pk)])
            self.assertEqual(self.fetch(link).status_code, status.HTTP_200_OK)

    def test_participant_and_staff_can_open(self):
        message, _ = self.message_with(pdf_file())
        for user in (self.client_a, self.seller, self.staff):
            res = self.fetch(media.signed_attachment_url(message.pk, user.pk))
            self.assertEqual(res.status_code, status.HTTP_200_OK, user.username)
            self.assertTrue(self.content(res).startswith(b"%PDF-"))
            self.assertEqual(res["Content-Type"], "application/pdf")
            self.assertIn("inline", res["Content-Disposition"])

    def test_a_stranger_is_refused_even_with_a_valid_signature(self):
        message, _ = self.message_with(pdf_file())
        for user in (self.client_b, self.other_seller):
            res = self.fetch(media.signed_attachment_url(message.pk, user.pk))
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN, user.username)

    def test_a_link_for_someone_else_cannot_be_reused_under_another_id(self):
        message, data = self.message_with(pdf_file())
        forged = data["attachment"].replace(f"u={self.client_a.pk}", f"u={self.client_b.pk}")
        self.assertEqual(self.fetch(forged).status_code, status.HTTP_403_FORBIDDEN)
        other = data["attachment"].replace(f"/chat/files/{message.pk}/", f"/chat/files/{message.pk + 1}/")
        self.assertEqual(self.fetch(other).status_code, status.HTTP_403_FORBIDDEN)

    def test_a_tampered_or_missing_signature_is_refused(self):
        message, data = self.message_with(pdf_file())
        self.assertEqual(self.fetch(data["attachment"][:-3] + "abc").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.fetch(f"/chat/files/{message.pk}/").status_code, status.HTTP_403_FORBIDDEN)
        stretched = data["attachment"].replace("exp=", "exp=9")
        self.assertEqual(self.fetch(stretched).status_code, status.HTTP_403_FORBIDDEN)

    def test_an_expired_link_is_refused(self):
        message, _ = self.message_with(pdf_file())
        old = media.signed_attachment_url(message.pk, self.client_a.pk, now=time.time() - 2 * media.ATTACHMENT_LINK_SECONDS)
        self.assertEqual(self.fetch(old).status_code, status.HTTP_403_FORBIDDEN)

    def test_a_deactivated_user_loses_access(self):
        message, data = self.message_with(pdf_file())
        self.client_a.is_active = False
        self.client_a.save(update_fields=["is_active"])
        self.assertEqual(self.fetch(data["attachment"]).status_code, status.HTTP_403_FORBIDDEN)

    def test_download_flag_forces_a_download(self):
        _, data = self.message_with(png_file())
        res = self.fetch(data["attachment"] + "&download=1")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res["Content-Disposition"].startswith("attachment"))
        self.assertEqual(res["Content-Type"], "image/png")

    def test_non_media_files_always_download(self):
        upload = SimpleUploadedFile("notes.txt", b"hello", content_type="text/plain")
        _, data = self.message_with(upload)
        res = self.fetch(data["attachment"])
        self.assertTrue(res["Content-Disposition"].startswith("attachment"))
        self.assertIn("default-src 'none'", res["Content-Security-Policy"])

    def test_raw_media_path_is_closed(self):
        message, _ = self.message_with(pdf_file())
        name = message.attachment.name
        for path in (f"/media/{name}", f"/media/./{name}", f"/media/x/../{name}", f"/media/{name.upper()}"):
            self.assertEqual(self.fetch(path).status_code, status.HTTP_404_NOT_FOUND, path)

    def test_support_thread_files_follow_the_same_rules(self):
        self.as_user(self.client_b)
        res = self.api.post("/client/chat/support/messages/", {"attachment": pdf_file()}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        message_id = res.json()["message"]["id"]
        self.assertEqual(self.fetch(res.json()["message"]["attachment"]).status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.fetch(media.signed_attachment_url(message_id, self.staff.pk)).status_code, status.HTTP_200_OK
        )
        self.assertEqual(
            self.fetch(media.signed_attachment_url(message_id, self.client_a.pk)).status_code,
            status.HTTP_403_FORBIDDEN,
        )


class RangeAndAccelTests(MediaBase):
    def test_range_request_returns_206(self):
        message, data = self.message_with(mp4_file(size=4096))
        full = open(message.attachment.path, "rb").read()
        res = self.fetch(data["attachment"], HTTP_RANGE="bytes=100-199")
        self.assertEqual(res.status_code, status.HTTP_206_PARTIAL_CONTENT)
        self.assertEqual(res["Content-Range"], "bytes 100-199/4096")
        self.assertEqual(res["Content-Length"], "100")
        self.assertEqual(self.content(res), full[100:200])
        self.assertEqual(res["Content-Type"], "video/mp4")

    def test_open_ended_and_suffix_ranges(self):
        message, data = self.message_with(mp4_file(size=1000))
        full = open(message.attachment.path, "rb").read()
        self.assertEqual(self.content(self.fetch(data["attachment"], HTTP_RANGE="bytes=990-")), full[990:])
        self.assertEqual(self.content(self.fetch(data["attachment"], HTTP_RANGE="bytes=-10")), full[-10:])

    def test_unsatisfiable_range_returns_416(self):
        _, data = self.message_with(mp4_file(size=1000))
        res = self.fetch(data["attachment"], HTTP_RANGE="bytes=5000-")
        self.assertEqual(res.status_code, status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE)
        self.assertEqual(res["Content-Range"], "bytes */1000")

    def test_whole_file_advertises_ranges(self):
        _, data = self.message_with(mp4_file(size=1000))
        res = self.fetch(data["attachment"])
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res["Accept-Ranges"], "bytes")
        self.assertEqual(res["Content-Length"], "1000")

    @override_settings(CHAT_MEDIA_ACCEL=True, CHAT_MEDIA_ACCEL_PREFIX="/protected-media/")
    def test_production_hands_the_file_to_nginx(self):
        message, data = self.message_with(mp4_file())
        res = self.fetch(data["attachment"])
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res["X-Accel-Redirect"], f"/protected-media/{message.attachment.name}")
        self.assertEqual(res.content, b"")
        self.assertEqual(res["Content-Type"], "video/mp4")

    @override_settings(CHAT_MEDIA_ACCEL=True)
    def test_nginx_hand_off_still_checks_access(self):
        message, _ = self.message_with(mp4_file())
        res = self.fetch(media.signed_attachment_url(message.pk, self.client_b.pk))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertNotIn("X-Accel-Redirect", res)

    def test_parse_range(self):
        self.assertIsNone(media.parse_range(None, 100))
        self.assertIsNone(media.parse_range("bytes=0-1,5-6", 100))  # multi-part: whole file
        self.assertEqual(media.parse_range("bytes=0-", 100), (0, 99))
        self.assertEqual(media.parse_range("bytes=10-500", 100), (10, 99))
        self.assertEqual(media.parse_range("bytes=-500", 100), (0, 99))
        self.assertEqual(media.parse_range("bytes=50-10", 100), "invalid")


class VideoValidationTests(MediaBase):
    def test_mp4_mov_and_webm_are_accepted(self):
        for upload in (mp4_file(), mp4_file("phone.MOV"), webm_file()):
            res = self.send_file(self.client_a, upload)
            self.assertEqual(res.status_code, status.HTTP_201_CREATED, (upload.name, res.content))

    def test_old_quicktime_header_is_accepted_for_mov_only(self):
        body = b"\x00\x00\x00\x08wide" + b"\x00" * 64
        ok = self.send_file(self.client_a, SimpleUploadedFile("old.mov", body, content_type="video/quicktime"))
        self.assertEqual(ok.status_code, status.HTTP_201_CREATED, ok.content)
        bad = self.send_file(self.client_a, SimpleUploadedFile("old.mp4", body, content_type="video/mp4"))
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

    def test_a_renamed_executable_is_rejected(self):
        exe = SimpleUploadedFile("clip.mp4", b"MZ\x90\x00\x03\x00\x00\x00" + b"\x00" * 64, content_type="video/mp4")
        res = self.send_file(self.client_a, exe)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("valid .mp4 video", str(res.json()))
        fake_webm = SimpleUploadedFile("clip.webm", b"<html>" + b"\x00" * 32, content_type="video/webm")
        self.assertEqual(self.send_file(self.client_a, fake_webm).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(ChatMessage.objects.exclude(attachment="").exists())

    def test_video_limit_is_larger_than_the_file_limit(self):
        with mock.patch.object(services, "MAX_ATTACHMENT_BYTES", 1000), mock.patch.object(
            services, "MAX_VIDEO_BYTES", 5000
        ):
            self.assertEqual(self.send_file(self.client_a, mp4_file(size=4000)).status_code, status.HTTP_201_CREATED)
            too_big = self.send_file(self.client_a, mp4_file(size=5001))
            self.assertEqual(too_big.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("50 MB", str(too_big.json()))
            big_pdf = SimpleUploadedFile("big.pdf", b"%PDF-" + b"0" * 2000, content_type="application/pdf")
            res = self.send_file(self.client_a, big_pdf)
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("10 MB", str(res.json()))

    def test_limits_are_50_and_10_mb(self):
        self.assertEqual(services.MAX_VIDEO_BYTES, 50 * 1024 * 1024)
        self.assertEqual(services.MAX_ATTACHMENT_BYTES, 10 * 1024 * 1024)


class BroadcastSigningTests(MediaBase):
    def broadcast_messages(self):
        found = []
        for call in self.layer.group_send.call_args_list:
            _, payload = call.args
            msg = payload.get("message") or payload.get("event", {}).get("message")
            if isinstance(msg, dict) and msg.get("attachment_name"):
                found.append(msg)
        return found

    def test_broadcast_payload_carries_no_link(self):
        self.layer.group_send.reset_mock()
        self.message_with(pdf_file())
        sent = self.broadcast_messages()
        self.assertTrue(sent)
        self.assertTrue(all(m["attachment"] is None for m in sent))

    def test_sign_event_signs_for_the_receiving_user(self):
        message, _ = self.message_with(pdf_file())
        shared = self.broadcast_messages()[-1]
        event = {"type": "message", "thread_id": self.thread.pk, "message": shared}
        signed = media.sign_event(event, self.seller.pk)
        link = signed["message"]["attachment"]
        self.assertEqual(parse_qs(urlsplit(link).query)["u"], [str(self.seller.pk)])
        self.assertIsNone(event["message"]["attachment"])  # the shared payload is untouched
        self.assertEqual(self.fetch(link).status_code, status.HTTP_200_OK)

    def test_sign_event_leaves_other_events_alone(self):
        typing = {"type": "typing", "thread_id": 1, "is_typing": True}
        self.assertIs(media.sign_event(typing, 1), typing)
        guest = {"type": "message", "message": {"id": "abc", "text": "hi", "from_guest": True}}
        self.assertEqual(media.sign_event(guest, 1), guest)
        no_file = {"message": {"id": 5, "attachment": None, "attachment_name": None}}
        self.assertIsNone(media.sign_event(no_file, 1)["message"]["attachment"])
