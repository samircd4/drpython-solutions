from unittest import mock

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.billing.models import Invoice, Proposal
from apps.projects import services as project_services
from apps.projects.models import Milestone, Project, ProjectReview
from apps.users.models import ClientProfile, SellerProfile

from . import services
from .models import Notification

User = get_user_model()
Role = Notification.Role
Kind = Notification.Kind


class Fixture(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user("staff", "s@x.test", "pw", is_staff=True)
        self.seller = User.objects.create_user("seller", "se@x.test", "pw")
        SellerProfile.objects.create(user=self.seller)
        self.client_a = User.objects.create_user("a", "a@x.test", "pw")
        self.client_b = User.objects.create_user("b", "b@x.test", "pw")
        self.project = Project.objects.create(
            client=ClientProfile.objects.create(user=self.client_a), assigned_to=self.seller, title="Shop"
        )
        ClientProfile.objects.create(user=self.client_b)

    def kinds(self, user, role):
        return list(Notification.objects.filter(recipient=user, role=role).values_list("kind", flat=True))


class EndpointPermissionTests(Fixture):
    def setUp(self):
        super().setUp()
        self.mine = services.notify(self.client_a, Role.BUYER, Kind.INVOICE_SENT, "Mine")
        self.theirs = services.notify(self.client_b, Role.BUYER, Kind.INVOICE_SENT, "Theirs")
        self.seller_note = services.notify(self.seller, Role.SELLER, Kind.INVOICE_PAID, "Seller")

    def test_anonymous_is_rejected(self):
        for url in ("/client/notifications/", "/client/notifications/unread-count/", "/seller/notifications/"):
            self.assertEqual(self.client.get(url).status_code, 401, url)
        self.assertEqual(self.client.post("/client/notifications/read-all/").status_code, 401)

    def test_client_lists_only_own_buyer_notices(self):
        self.client.force_authenticate(self.client_a)
        res = self.client.get("/client/notifications/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual([n["title"] for n in res.json()["results"]], ["Mine"])
        self.assertEqual(self.client.get("/client/notifications/unread-count/").json(), {"unread": 1})

    def test_client_cannot_mark_another_users_notice(self):
        self.client.force_authenticate(self.client_a)
        res = self.client.post(f"/client/notifications/{self.theirs.pk}/read/")
        self.assertEqual(res.status_code, 404)
        self.theirs.refresh_from_db()
        self.assertIsNone(self.theirs.read_at)

    def test_role_paths_are_separate(self):
        # The seller's notice is not reachable from the buyer path, even for its owner.
        self.client.force_authenticate(self.seller)
        self.assertEqual(self.client.post(f"/client/notifications/{self.seller_note.pk}/read/").status_code, 404)
        res = self.client.get("/seller/notifications/")
        self.assertEqual([n["title"] for n in res.json()["results"]], ["Seller"])

    def test_buyer_without_seller_profile_cannot_use_seller_path(self):
        self.client.force_authenticate(self.client_a)
        self.assertEqual(self.client.get("/seller/notifications/").status_code, 403)

    def test_mark_read_and_read_all(self):
        services.notify(self.client_a, Role.BUYER, Kind.PROPOSAL_SENT, "Second")
        self.client.force_authenticate(self.client_a)
        res = self.client.post(f"/client/notifications/{self.mine.pk}/read/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()["is_read"])
        self.assertEqual(self.client.get("/client/notifications/unread-count/").json(), {"unread": 1})
        self.assertEqual(self.client.post("/client/notifications/read-all/").json(), {"marked": 1})
        self.assertEqual(self.client.get("/client/notifications/unread-count/").json(), {"unread": 0})
        # Client B's notice is untouched.
        self.theirs.refresh_from_db()
        self.assertIsNone(self.theirs.read_at)


class EventTests(Fixture):
    def test_invoice_sent_then_paid(self):
        invoice = Invoice.objects.create(project=self.project, status=Invoice.Status.DRAFT, amount_total_cents=1999)
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [])
        invoice.status = Invoice.Status.SENT
        invoice.save()
        invoice.save()  # saving again without a change does not repeat it
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [Kind.INVOICE_SENT])
        self.assertIn("USD 19.99", Notification.objects.get(kind=Kind.INVOICE_SENT).body)

        invoice.status = Invoice.Status.PAID
        invoice.save()
        self.assertEqual(self.kinds(self.seller, Role.SELLER), [Kind.INVOICE_PAID])
        self.assertIn(Kind.INVOICE_PAID, self.kinds(self.client_a, Role.BUYER))

    def test_seller_invoice_notice_has_final_total(self):
        self.client.force_authenticate(self.seller)
        res = self.client.post(
            f"/seller/projects/{self.project.pk}/invoices/",
            {"items": [{"description": "Work", "quantity": 2, "unit_amount": "19.99"}]},
            format="json",
        )
        self.assertEqual(res.status_code, 201, res.content)
        notice = Notification.objects.get(recipient=self.client_a, kind=Kind.INVOICE_SENT)
        self.assertIn("USD 39.98", notice.body)
        self.assertIn(res.json()["number"], notice.title)

    def test_proposal_sent_and_answered(self):
        proposal = Proposal.objects.create(project=self.project, title="Phase 2", status=Proposal.Status.SENT)
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [Kind.PROPOSAL_SENT])
        self.client.force_authenticate(self.client_a)
        res = self.client.post(
            f"/client/projects/{self.project.pk}/proposals/{proposal.pk}/respond/", {"action": "reject"}, format="json"
        )
        self.assertEqual(res.status_code, 200, res.content)
        notice = Notification.objects.get(recipient=self.seller, kind=Kind.PROPOSAL_RESPONDED)
        self.assertEqual(notice.title, "Proposal declined")

    def test_staff_seller_is_not_notified(self):
        self.project.assigned_to = self.staff
        self.project.save()
        proposal = Proposal.objects.create(project=self.project, title="X", status=Proposal.Status.SENT)
        proposal.status = Proposal.Status.ACCEPTED
        proposal.save()
        self.assertFalse(Notification.objects.filter(recipient=self.staff).exists())

    def test_milestone_completed(self):
        m1 = Milestone.objects.create(project=self.project, label="Design")
        Milestone.objects.create(project=self.project, label="Build")
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [])
        m1.done = True
        m1.save()
        notice = Notification.objects.get(recipient=self.client_a, kind=Kind.MILESTONE_UPDATED)
        self.assertIn("1 of 2", notice.body)

    def test_project_status_change_by_seller_tells_client_only(self):
        self.client.force_authenticate(self.seller)
        res = self.client.patch(f"/seller/projects/{self.project.pk}/", {"stage": "Dev"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [Kind.PROJECT_STATUS])
        self.assertEqual(self.kinds(self.seller, Role.SELLER), [])

    def test_project_change_by_staff_tells_client_and_seller(self):
        old_stage, old_status = self.project.stage, self.project.status
        self.project.status = "on_hold"
        project_services.sync_stage_and_status(self.project, old_stage, old_status, actor=self.staff)
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [Kind.PROJECT_STATUS])
        self.assertEqual(self.kinds(self.seller, Role.SELLER), [Kind.PROJECT_STATUS])

    def test_client_cancel_tells_seller(self):
        project_services.cancel_project_by_client(self.project)
        self.assertEqual(self.kinds(self.seller, Role.SELLER), [Kind.PROJECT_STATUS])
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [])

    def test_reviews_notify_the_other_side(self):
        self.project.status = "completed"
        self.project.save()
        ratings = {"rating_communication": 5, "rating_quality": 4, "rating_timeliness": 5}
        project_services.submit_client_review(self.project, self.client_a, ratings)
        self.assertEqual(self.kinds(self.seller, Role.SELLER), [Kind.REVIEW_RECEIVED])
        project_services.submit_seller_review(
            self.project, self.seller, {"rating_communication": 5, "rating_requirements": 5, "rating_payment": 5}
        )
        self.assertEqual(self.kinds(self.client_a, Role.BUYER), [Kind.REVIEW_RECEIVED])
        self.assertTrue(ProjectReview.objects.filter(project=self.project).exists())


class FailureIsolationTests(Fixture):
    def test_a_failing_notice_does_not_block_the_payment(self):
        invoice = Invoice.objects.create(project=self.project, status=Invoice.Status.SENT, amount_total_cents=500)
        with mock.patch.object(Notification.objects, "create", side_effect=RuntimeError("db down")),                 self.assertLogs("apps.notifications", level="ERROR"):
            invoice.status = Invoice.Status.PAID
            invoice.save()
        invoice.refresh_from_db()
        self.assertEqual(invoice.status, Invoice.Status.PAID)
        self.assertFalse(Notification.objects.filter(kind=Kind.INVOICE_PAID).exists())
