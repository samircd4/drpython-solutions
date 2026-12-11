"""
GET /client/chat/threads/{id}/peer/ and /seller/chat/threads/{id}/peer/: the other side's
profile and the orders between exactly the two members of a client↔seller conversation.
"""
from decimal import Decimal

from rest_framework import status

from apps.chat import services
from apps.chat.models import ChatThread
from apps.chat.test_threads import ChatThreadBase
from apps.projects.models import Project


class PeerTests(ChatThreadBase):
    def setUp(self):
        super().setUp()
        self.thread = self.started_thread()
        self.client_a.client_profile.country = "Bangladesh"
        self.client_a.client_profile.timezone = "Asia/Dhaka"
        self.client_a.client_profile.save()
        self.seller_profile.timezone = "Europe/Berlin"
        self.seller_profile.save()

        def project(client, seller, title, state, value="100.00", paid="0.00"):
            return Project.objects.create(
                client=client.client_profile, assigned_to=seller, title=title, status=state,
                value=Decimal(value), paid_amount=Decimal(paid),
            )

        self.open_order = project(self.client_a, self.seller, "Scraper", "active", "1000.00", "400.00")
        self.done_order = project(self.client_a, self.seller, "Old ETL", "completed")
        # Not between these two: client B with the seller, client A with another seller, client A unassigned.
        project(self.client_b, self.seller, "B's project", "active")
        project(self.client_a, self.other_seller, "Elsewhere", "active")
        project(self.client_a, None, "Unassigned", "needs_approval")

    def url(self, side, thread=None):
        return f"/{side}/chat/threads/{(thread or self.thread).pk}/peer/"

    def titles(self, body):
        return {o["title"] for group in body["orders"].values() for o in group}

    def test_client_sees_the_seller_and_only_their_shared_orders(self):
        self.as_user(self.client_a)
        res = self.api.get(self.url("client"))
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        body = res.json()
        self.assertEqual(body["role"], "seller")
        self.assertEqual(body["name"], "Seller_S Studio")
        self.assertEqual(body["timezone"], "Europe/Berlin")
        self.assertEqual(body["seller"]["slug"], self.seller_profile.slug)
        self.assertEqual([o["title"] for o in body["orders"]["active"]], ["Scraper"])
        self.assertEqual([o["title"] for o in body["orders"]["past"]], ["Old ETL"])
        self.assertEqual(body["orders"]["active"][0]["paid_amount"], "400.00")
        self.assertEqual(body["orders"]["active"][0]["value"], "1000.00")

    def test_seller_sees_the_client_profile(self):
        self.as_user(self.seller)
        res = self.api.get(self.url("seller"))
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        body = res.json()
        self.assertEqual(body["role"], "client")
        self.assertEqual(body["name"], "Ada lovelace")
        self.assertEqual(body["country"], "Bangladesh")
        self.assertEqual(body["timezone"], "Asia/Dhaka")
        self.assertIsNone(body["seller"])
        self.assertEqual(self.titles(body), {"Scraper", "Old ETL"})

    def test_a_private_seller_has_no_public_slug(self):
        thread = ChatThread.objects.create(kind=ChatThread.Kind.DIRECT, client=self.client_a, seller=self.private_seller)
        self.as_user(self.client_a)
        res = self.api.get(self.url("client", thread))
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertIsNone(res.json()["seller"]["slug"])

    def test_non_members_and_wrong_sides_get_404(self):
        for user, side in (
            (self.client_b, "client"),
            (self.other_seller, "seller"),
            (self.client_a, "seller"),  # the client isn't a seller: 403 from the permission
            (self.seller, "client"),  # the seller's side of the thread isn't the client side
        ):
            self.as_user(user)
            res = self.api.get(self.url(side))
            self.assertIn(res.status_code, (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND), (user, side))
        self.as_user(self.client_b)
        self.assertEqual(self.api.get(self.url("client")).status_code, status.HTTP_404_NOT_FOUND)

    def test_support_thread_has_no_peer(self):
        self.as_user(self.client_a)
        support = services.support_thread_for(self.client_a, create=True)
        self.assertEqual(self.api.get(self.url("client", support)).status_code, status.HTTP_404_NOT_FOUND)

    def test_anonymous_and_staff_are_refused(self):
        self.api.force_authenticate(None)
        self.assertEqual(self.api.get(self.url("client")).status_code, status.HTTP_401_UNAUTHORIZED)
        self.as_user(self.staff)
        self.assertEqual(self.api.get(self.url("client")).status_code, status.HTTP_403_FORBIDDEN)
