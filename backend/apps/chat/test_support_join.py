"""
Asking Dr Python Support to join a client↔seller conversation (phase 8, slice 8a).

Role matrix for the member endpoint (POST/DELETE …/chat/threads/{id}/support-request/)
and the staff endpoints (join, send_message, resolve under /admin/direct-conversations/),
the request's lifecycle, the system notices, unread counts and notices for staff
messages, and what reaches the staff inbox live.
"""
from rest_framework import status

from apps.chat import services
from apps.chat.models import ChatMessage, SupportJoinRequest
from apps.chat.test_threads import ChatThreadBase
from apps.notifications.models import Notification

Status = SupportJoinRequest.Status
Role = ChatMessage.Role


class SupportJoinBase(ChatThreadBase):
    def setUp(self):
        super().setUp()
        self.thread = self.started_thread()

    def ask(self, user, mode="client", reason=""):
        self.as_user(user)
        return self.api.post(
            f"/{mode}/chat/threads/{self.thread.pk}/support-request/", {"reason": reason}, format="json"
        )

    def cancel(self, user, mode="client"):
        self.as_user(user)
        return self.api.delete(f"/{mode}/chat/threads/{self.thread.pk}/support-request/")

    def staff_post(self, action, user=None, data=None):
        self.as_user(user or self.staff)
        return self.api.post(f"/admin/direct-conversations/{self.thread.pk}/{action}/", data or {}, format="json")

    def system_texts(self):
        return list(
            self.thread.messages.filter(sender_role=Role.SYSTEM).order_by("id").values_list("text", flat=True)
        )

    def inbox_events(self):
        events = []
        for call in self.layer.group_send.call_args_list:
            group, message = call.args
            if group == "guest_admin_watch":
                events.append(message["event"])
        return events


class RequestSupportTests(SupportJoinBase):
    def test_client_asks_with_a_reason(self):
        res = self.ask(self.client_a, reason="The files I got don't match the brief.")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        support = res.json()["support"]
        self.assertEqual(support["status"], "pending")
        self.assertEqual(support["requested_by_role"], "client")
        self.assertEqual(support["reason"], "The files I got don't match the brief.")
        self.assertEqual(len(self.system_texts()), 1)
        self.assertIn("asked Dr Python Support to join", self.system_texts()[0])

    def test_seller_asks_from_seller_mode(self):
        res = self.ask(self.seller, mode="seller")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertEqual(res.json()["support"]["requested_by_role"], "seller")

    def test_reason_is_optional_and_capped(self):
        self.assertEqual(self.ask(self.client_a).status_code, status.HTTP_201_CREATED)
        SupportJoinRequest.objects.all().delete()
        res = self.ask(self.client_a, reason="x" * 501)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("reason", res.json())

    def test_second_open_request_is_refused(self):
        self.ask(self.client_a)
        res = self.ask(self.seller, mode="seller")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(SupportJoinRequest.objects.count(), 1)

    def test_outsiders_get_404(self):
        self.assertEqual(self.ask(self.client_b).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.ask(self.other_seller, mode="seller").status_code, status.HTTP_404_NOT_FOUND)
        # The client of the thread can't use seller mode on it either.
        self.assertEqual(self.ask(self.seller, mode="client").status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(SupportJoinRequest.objects.exists())

    def test_anonymous_and_staff_are_refused(self):
        self.api.force_authenticate(None)
        res = self.api.post(f"/client/chat/threads/{self.thread.pk}/support-request/", {}, format="json")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.ask(self.staff).status_code, status.HTTP_403_FORBIDDEN)

    def test_support_thread_cannot_be_used(self):
        support = services.support_thread_for(self.client_a, create=True)
        self.as_user(self.client_a)
        res = self.api.post(f"/client/chat/threads/{support.pk}/support-request/", {}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_list_shows_the_request_to_both_parties_and_the_reason_to_the_asker_only(self):
        self.ask(self.client_a, reason="Help")
        for user, mode, reason in ((self.client_a, "client", "Help"), (self.seller, "seller", "")):
            self.as_user(user)
            row = self.api.get(f"/{mode}/chat/threads/").json()[0]
            self.assertEqual(row["support"]["status"], "pending")
            self.assertEqual(row["support"]["reason"], reason)

    def test_system_notices_are_not_unread(self):
        self.ask(self.client_a)
        self.as_user(self.seller)
        row = self.api.get("/seller/chat/threads/").json()[0]
        self.assertEqual(row["unread_count"], 1)  # the client's first message only

    def test_inbox_hears_about_the_request(self):
        self.ask(self.client_a)
        types = [e["type"] for e in self.inbox_events()]
        self.assertIn("direct_support", types)
        self.assertIn("direct_message", types)  # the system notice, now that a request is open


class CancelSupportTests(SupportJoinBase):
    def test_asker_cancels_a_pending_request(self):
        self.ask(self.client_a)
        res = self.cancel(self.client_a)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(SupportJoinRequest.objects.get().status, Status.CANCELLED)
        self.assertIn("cancelled the request", self.system_texts()[-1])
        # A new request can be made afterwards.
        self.assertEqual(self.ask(self.seller, mode="seller").status_code, status.HTTP_201_CREATED)

    def test_only_the_asker_can_cancel(self):
        self.ask(self.client_a)
        self.assertEqual(self.cancel(self.seller, mode="seller").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.cancel(self.client_b).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(SupportJoinRequest.objects.get().status, Status.PENDING)

    def test_cannot_cancel_after_staff_joined(self):
        self.ask(self.client_a)
        self.staff_post("join")
        self.assertEqual(self.cancel(self.client_a).status_code, status.HTTP_400_BAD_REQUEST)


class StaffJoinTests(SupportJoinBase):
    def test_staff_cannot_write_before_joining(self):
        self.assertEqual(self.staff_post("send_message", data={"text": "Hi"}).status_code, status.HTTP_403_FORBIDDEN)
        self.ask(self.client_a)
        # Pending is not enough.
        self.assertEqual(self.staff_post("send_message", data={"text": "Hi"}).status_code, status.HTTP_403_FORBIDDEN)

    def test_join_needs_a_pending_request(self):
        self.assertEqual(self.staff_post("join").status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_join_write_and_resolve(self):
        self.ask(self.client_a, reason="Dispute")
        res = self.staff_post("join")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(res.json()["support"]["status"], "joined")
        self.assertIn("joined the conversation", self.system_texts()[-1])

        res = self.staff_post("send_message", data={"text": "Let's sort this out."})
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertEqual(res.json()["sender_role"], "staff")

        res = self.staff_post("resolve")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(SupportJoinRequest.objects.get().status, Status.RESOLVED)
        self.assertIn("resolved", self.system_texts()[-1])
        # Read-only again; the staff message stays.
        self.assertEqual(self.staff_post("send_message", data={"text": "More"}).status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(self.thread.messages.filter(sender_role=Role.STAFF).exists())

    def test_staff_message_is_unread_and_noticed_for_both_parties(self):
        self.ask(self.client_a)
        self.staff_post("join")
        # One unread notice per conversation: clear the seller's notice of the client's message.
        Notification.objects.update(read_at="2026-01-01T00:00:00Z")
        self.staff_post("send_message", data={"text": "Hello both"})
        self.as_user(self.client_a)
        client_row = self.api.get("/client/chat/threads/").json()[0]
        self.assertEqual(client_row["unread_count"], 1)
        self.as_user(self.seller)
        seller_row = self.api.get("/seller/chat/threads/").json()[0]
        self.assertGreaterEqual(seller_row["unread_count"], 1)
        self.assertTrue(
            Notification.objects.filter(recipient=self.client_a, title__contains="Dr Python Support").exists()
        )
        self.assertTrue(
            Notification.objects.filter(recipient=self.seller, title__contains="Dr Python Support").exists()
        )
        # Reading clears the staff message for the client.
        self.as_user(self.client_a)
        self.api.post(f"/client/chat/threads/{self.thread.pk}/read/")
        self.assertEqual(self.api.get("/client/chat/threads/").json()[0]["unread_count"], 0)

    def test_messages_reach_the_inbox_only_while_open(self):
        self.ask(self.client_a)
        self.staff_post("join")
        self.layer.group_send.reset_mock()
        self.as_user(self.client_a)
        self.api.post(f"/client/chat/threads/{self.thread.pk}/messages/", {"text": "Thanks"}, format="json")
        self.assertIn("direct_message", [e["type"] for e in self.inbox_events()])

        self.staff_post("resolve")
        self.layer.group_send.reset_mock()
        self.as_user(self.client_a)
        self.api.post(f"/client/chat/threads/{self.thread.pk}/messages/", {"text": "Bye"}, format="json")
        self.assertNotIn("direct_message", [e["type"] for e in self.inbox_events()])

    def test_staff_typing_only_while_joined(self):
        self.layer.group_send.reset_mock()
        services.send_typing(self.thread, self.staff, True)
        self.layer.group_send.assert_not_called()
        self.ask(self.client_a)
        self.staff_post("join")
        self.layer.group_send.reset_mock()
        services.send_typing(self.thread, self.staff, True)
        self.assertTrue(self.layer.group_send.called)

    def test_non_staff_cannot_use_staff_endpoints(self):
        self.ask(self.client_a)
        for user in (self.client_a, self.seller, self.client_b):
            self.assertEqual(self.staff_post("join", user=user).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.staff_post("resolve", user=user).status_code, status.HTTP_403_FORBIDDEN)
        self.api.force_authenticate(None)
        res = self.api.post(f"/admin/direct-conversations/{self.thread.pk}/join/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_staff_list_filters_on_needs_support(self):
        self.as_user(self.staff)
        self.assertEqual(self.api.get("/admin/direct-conversations/?needs_support=1").json(), [])
        self.ask(self.client_a, reason="Help")
        self.as_user(self.staff)
        rows = self.api.get("/admin/direct-conversations/?needs_support=1").json()
        self.assertEqual([r["id"] for r in rows], [self.thread.pk])
        self.assertEqual(rows[0]["support"]["reason"], "Help")
        all_rows = self.api.get("/admin/direct-conversations/").json()
        self.assertEqual(all_rows[0]["support"]["status"], "pending")
