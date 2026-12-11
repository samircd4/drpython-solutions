"""Phase 9b: projects that need approval, delivery, and a signed-in client's start-project request.

Role matrix: anonymous, client A (the project's), client B, the assigned seller, another seller, staff.
"""

import secrets
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.projects.models import ActivityLog, Project
from apps.services.models import Service
from apps.users.models import ClientProfile, SellerProfile

User = get_user_model()


def make_user(username, **extra):
    return User.objects.create_user(username=username, email=f"{username}@example.test", password=secrets.token_urlsafe(16), **extra)


class ApprovalBase(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.staff = make_user("staff", is_staff=True)
        self.client_a = make_user("client_a")
        self.profile_a = ClientProfile.objects.create(user=self.client_a, company_name="A Co")
        self.client_b = make_user("client_b")
        ClientProfile.objects.create(user=self.client_b, company_name="B Co")
        self.seller = make_user("seller")
        SellerProfile.objects.create(user=self.seller)
        self.other_seller = make_user("other_seller")
        SellerProfile.objects.create(user=self.other_seller)
        self.service = Service.objects.create(id="SVC-AP", title="Scraper", slug="scraper", is_published=True, seller_user=self.seller)
        self.order = Project.objects.create(
            client=self.profile_a, title="Scraper (Basic)", service=self.service, assigned_to=self.seller,
            status="needs_approval", value=Decimal("200"), paid_amount=Decimal("100"),
        )

    def as_(self, user):
        self.api.force_authenticate(user)
        return self.api

    def refresh(self):
        self.order.refresh_from_db()
        return self.order


class SellerApprovalTests(ApprovalBase):
    def url(self, action, project=None):
        return f"/seller/projects/{(project or self.order).id}/{action}/"

    def test_only_the_assigned_seller_or_staff_can_approve(self):
        self.api.force_authenticate(None)
        self.assertIn(self.api.post(self.url("approve")).status_code, (401, 403))
        self.assertEqual(self.as_(self.client_a).post(self.url("approve")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.as_(self.other_seller).post(self.url("approve")).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.refresh().status, "needs_approval")

        res = self.as_(self.seller).post(self.url("approve"))
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(res.data["status"], "active")
        self.assertTrue(ActivityLog.objects.filter(project=self.order, action_text__startswith="Approved by").exists())
        # The client hears about it; the seller doesn't hear about their own action.
        self.assertTrue(Notification.objects.filter(recipient=self.client_a, kind="project_status").exists())
        self.assertFalse(Notification.objects.filter(recipient=self.seller, kind="project_status").exists())

    def test_approving_twice_is_refused(self):
        self.as_(self.seller).post(self.url("approve"))
        self.assertEqual(self.as_(self.seller).post(self.url("approve")).status_code, status.HTTP_400_BAD_REQUEST)

    def test_decline_needs_a_reason_and_cancels(self):
        self.assertEqual(self.as_(self.seller).post(self.url("decline"), {"reason": "  "}).status_code, 400)
        res = self.as_(self.seller).post(self.url("decline"), {"reason": "Fully booked this month"})
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(self.refresh().status, "cancelled")
        log = ActivityLog.objects.filter(project=self.order, action_text__startswith="Declined").get().action_text
        self.assertIn("Fully booked this month", log)
        self.assertIn("refund due", log)
        notice = Notification.objects.get(recipient=self.client_a, kind="project_status")
        self.assertIn("declined", notice.title)
        self.assertIn("refunded", notice.body)

    def test_deliver_only_from_active_then_client_accepts(self):
        self.assertEqual(self.as_(self.seller).post(self.url("deliver")).status_code, 400)
        self.as_(self.seller).post(self.url("approve"))
        self.assertEqual(self.as_(self.seller).post(self.url("deliver")).status_code, 200)
        self.assertEqual(self.refresh().status, "delivered")

        accept = f"/client/projects/{self.order.id}/accept-delivery/"
        self.assertEqual(self.as_(self.client_b).post(accept).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.as_(self.seller).post(accept).status_code, status.HTTP_404_NOT_FOUND)
        res = self.as_(self.client_a).post(accept)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        project = self.refresh()
        self.assertEqual((project.status, project.stage), ("completed", "Complete"))
        self.assertIsNotNone(project.completed_at)
        self.assertEqual(self.as_(self.client_a).post(accept).status_code, 400)

    def test_seller_patch_cannot_skip_the_actions(self):
        detail = f"/seller/projects/{self.order.id}/"
        res = self.as_(self.seller).patch(detail, {"status": "active"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.as_(self.seller).post(self.url("approve"))
        for body in ({"status": "completed"}, {"status": "delivered"}, {"status": "needs_approval"}, {"stage": "Complete"}):
            res = self.as_(self.seller).patch(detail, body, format="json")
            self.assertEqual(res.status_code, 400, body)
        self.assertEqual(self.refresh().status, "active")
        # Ordinary moves still work.
        self.assertEqual(self.as_(self.seller).patch(detail, {"status": "on_hold"}, format="json").status_code, 200)

    def test_unpaid_orders_stay_out_of_the_sellers_list(self):
        unpaid = Project.objects.create(
            client=self.profile_a, title="Abandoned", service=self.service, assigned_to=self.seller,
            status="needs_approval", value=Decimal("200"),
        )
        ids = {row["id"] for row in self.as_(self.seller).get("/seller/projects/").data}
        self.assertIn(self.order.id, ids)
        self.assertNotIn(unpaid.id, ids)
        self.assertEqual(self.as_(self.seller).get(f"/seller/projects/{unpaid.id}/").status_code, 404)
        self.assertEqual(self.as_(self.seller).post(self.url("approve", unpaid)).status_code, 404)


class AdminApprovalTests(ApprovalBase):
    def setUp(self):
        super().setUp()
        self.request = Project.objects.create(client=self.profile_a, title="Automation Project", status="needs_approval")

    def test_staff_only(self):
        url = f"/admin/projects/{self.request.id}/approve/"
        self.assertEqual(self.as_(self.seller).post(url, {"assigned_to": self.seller.id}).status_code, 403)
        self.assertEqual(self.as_(self.client_a).post(url, {"assigned_to": self.seller.id}).status_code, 403)

    def test_approve_requires_a_seller_and_assigns_one(self):
        url = f"/admin/projects/{self.request.id}/approve/"
        self.assertEqual(self.as_(self.staff).post(url, {}).status_code, 400)
        self.assertEqual(self.as_(self.staff).post(url, {"assigned_to": self.client_b.id}).status_code, 400)  # not a seller
        res = self.as_(self.staff).post(url, {"assigned_to": self.seller.id}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.request.refresh_from_db()
        self.assertEqual((self.request.status, self.request.assigned_to), ("active", self.seller))

    def test_staff_can_answer_a_sellers_order(self):
        res = self.as_(self.staff).post(f"/admin/projects/{self.order.id}/decline/", {"reason": "Seller unavailable"})
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(self.refresh().status, "cancelled")

    def test_status_filter_and_list_fields(self):
        rows = self.as_(self.staff).get("/admin/projects/", {"status": "needs_approval"}).data
        self.assertEqual({r["id"] for r in rows}, {self.order.id, self.request.id})
        row = next(r for r in rows if r["id"] == self.order.id)
        self.assertEqual(row["service_title"], "Scraper")
        self.assertEqual(row["seller_name"], "seller")
        self.assertEqual(Decimal(row["paid_amount"]), Decimal("100"))


class ClientRequestAndBriefTests(ApprovalBase):
    url = "/client/projects/"
    body = {"kind": "Automation", "description": "Replace our weekly spreadsheet export.", "budget": "$1k - $5k", "timeline": "ASAP"}

    def test_signed_in_client_creates_a_project_waiting_for_approval(self):
        self.api.force_authenticate(None)
        self.assertIn(self.api.post(self.url, self.body).status_code, (401, 403))
        res = self.as_(self.client_b).post(self.url, self.body, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        project = Project.objects.get(id=res.data["id"])
        self.assertEqual((project.status, project.title, project.assigned_to), ("needs_approval", "Automation Project", None))
        self.assertEqual(project.client.user, self.client_b)
        self.assertIn("Budget: $1k - $5k", project.description)
        self.assertIn("Timeline: ASAP", project.description)
        self.assertEqual(project.value, 0)
        self.assertEqual(project.milestones.count(), 4)

    def test_request_validation_and_staff(self):
        self.assertEqual(self.as_(self.client_b).post(self.url, {**self.body, "kind": "Hacking"}).status_code, 400)
        self.assertEqual(self.as_(self.client_b).post(self.url, {**self.body, "description": "short"}).status_code, 400)
        # value or a seller can't be smuggled in
        res = self.as_(self.client_b).post(self.url, {**self.body, "value": 1, "assigned_to": self.seller.id}, format="json")
        project = Project.objects.get(id=res.data["id"])
        self.assertEqual((project.value, project.assigned_to), (0, None))
        self.assertEqual(self.as_(self.staff).post(self.url, self.body).status_code, 403)

    def test_brief_editable_only_while_waiting(self):
        detail = f"/client/projects/{self.order.id}/"
        self.assertEqual(self.as_(self.client_b).patch(detail, {"description": "x"}, format="json").status_code, 404)
        res = self.as_(self.client_a).patch(detail, {"description": "Scrape 3 sites daily.", "deadline": "2027-02-01"}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        project = self.refresh()
        self.assertEqual(project.description, "Scrape 3 sites daily.")
        self.assertEqual(str(project.deadline), "2027-02-01")
        # Price and other fields stay staff-only.
        self.assertEqual(self.as_(self.client_a).patch(detail, {"description": "y", "value": 1}, format="json").status_code, 400)
        self.assertEqual(self.as_(self.client_a).patch(detail, {"status": "cancelled", "description": "y"}, format="json").status_code, 400)
        Project.objects.filter(pk=self.order.pk).update(status="active")
        self.assertEqual(self.as_(self.client_a).patch(detail, {"description": "z"}, format="json").status_code, 400)

    def test_client_cannot_cancel_a_paid_order_waiting_for_approval_or_a_delivery(self):
        detail = f"/client/projects/{self.order.id}/"
        self.assertEqual(self.as_(self.client_a).patch(detail, {"status": "cancelled"}, format="json").status_code, 400)
        Project.objects.filter(pk=self.order.pk).update(status="delivered")
        self.assertEqual(self.as_(self.client_a).patch(detail, {"status": "cancelled"}, format="json").status_code, 400)
        # An unpaid request can still be withdrawn.
        Project.objects.filter(pk=self.order.pk).update(status="needs_approval", paid_amount=0)
        self.assertEqual(self.as_(self.client_a).patch(detail, {"status": "cancelled"}, format="json").status_code, 200)
