"""Admin project endpoints used by the redesigned /admin/projects pages."""

import secrets

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.chat.models import ChatMessage, ChatThread
from apps.projects.models import Milestone, Project, ProjectReview
from apps.users.models import ClientProfile, SellerProfile

User = get_user_model()


def make_user(username, **extra):
    # Random password per run: no credential-looking literals in the repo (see PR #7).
    return User.objects.create_user(username=username, email=f"{username}@example.test", password=secrets.token_urlsafe(16), **extra)


class AdminProjectListTests(TestCase):
    url = reverse("admin_project_list")

    def setUp(self):
        self.api = APIClient()
        self.staff = make_user("staff", is_staff=True)
        self.client_user = make_user("buyer")
        self.client_profile = ClientProfile.objects.create(user=self.client_user, company_name="Acme")
        self.project = Project.objects.create(client=self.client_profile, title="Scraper", stage="Dev", value=1000)
        Milestone.objects.create(project=self.project, label="Spec", done=True, order_index=0)
        Milestone.objects.create(project=self.project, label="Build", done=False, order_index=1)
        Milestone.objects.create(project=self.project, label="Ship", done=True, order_index=2)
        self.empty = Project.objects.create(client=self.client_profile, title="Empty", stage="Analysis")

    def test_role_matrix(self):
        self.assertIn(self.api.get(self.url).status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.api.force_authenticate(self.client_user)
        self.assertEqual(self.api.get(self.url).status_code, status.HTTP_403_FORBIDDEN)
        self.api.force_authenticate(self.staff)
        self.assertEqual(self.api.get(self.url).status_code, status.HTTP_200_OK)

    def rows(self, **params):
        self.api.force_authenticate(self.staff)
        res = self.api.get(self.url, params)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.data["results"] if isinstance(res.data, dict) else res.data
        return {row["id"]: row for row in data}

    def test_filter_by_assigned_seller(self):
        seller = make_user("filterseller")
        SellerProfile.objects.create(user=seller)
        Project.objects.filter(id=self.project.id).update(assigned_to=seller)
        self.assertEqual(set(self.rows(assigned_to=seller.id)), {self.project.id})

    def test_rows_include_status_and_milestone_counts(self):
        rows = self.rows()
        row = rows[self.project.id]
        self.assertEqual(row["status"], "active")
        self.assertEqual(row["milestones_total"], 3)
        self.assertEqual(row["milestones_done"], 2)
        self.assertEqual(rows[self.empty.id]["milestones_total"], 0)
        self.assertEqual(rows[self.empty.id]["milestones_done"], 0)

    def test_list_query_count_does_not_grow_with_projects(self):
        self.api.force_authenticate(self.staff)
        with CaptureQueriesContext(connection) as before:
            self.api.get(self.url)
        for i in range(5):
            p = Project.objects.create(client=self.client_profile, title=f"P{i}", stage="QA")
            Milestone.objects.create(project=p, label="m", done=bool(i % 2))
        with CaptureQueriesContext(connection) as after:
            self.api.get(self.url)
        self.assertEqual(len(after), len(before))

    def test_filters_by_client(self):
        other = ClientProfile.objects.create(user=make_user("other"), company_name="Other")
        Project.objects.create(client=other, title="Not mine", stage="Dev")
        rows = self.rows(client=self.client_profile.id)
        self.assertEqual(set(rows), {self.project.id, self.empty.id})


class AdminProjectStatusTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.staff = make_user("staff", is_staff=True)
        self.buyer = make_user("buyer")
        profile = ClientProfile.objects.create(user=self.buyer)
        self.project = Project.objects.create(client=profile, title="Scraper", stage="Dev")
        self.url = reverse("admin_project_detail", kwargs={"id": self.project.id})

    def test_staff_can_cancel_with_a_status_patch(self):
        # api.cancelAdminProject sends exactly this body.
        self.api.force_authenticate(self.staff)
        res = self.api.patch(self.url, {"status": "cancelled"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, "cancelled")

    def test_client_cannot_use_the_admin_endpoint(self):
        self.api.force_authenticate(self.buyer)
        res = self.api.patch(self.url, {"status": "cancelled"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, "active")


class AdminReviewListTests(TestCase):
    def test_project_reviews_carry_the_project_id(self):
        api = APIClient()
        staff = make_user("staff", is_staff=True)
        profile = ClientProfile.objects.create(user=make_user("buyer"))
        project = Project.objects.create(client=profile, title="Done", stage="Complete", status="completed")
        ProjectReview.objects.create(project=project, comment="Great")
        api.force_authenticate(staff)
        res = api.get(reverse("admin_review_list"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        review = next(r for r in res.data if r["id"].startswith("proj_"))
        self.assertEqual(review["project_id"], project.id)


class ClientProjectPatchTests(TestCase):
    """PATCH /client/projects/<id>/ only cancels. It used to accept every admin field."""

    def setUp(self):
        self.api = APIClient()
        self.owner = make_user("owner")
        self.other = make_user("other")
        self.profile = ClientProfile.objects.create(user=self.owner)
        self.other_profile = ClientProfile.objects.create(user=self.other)
        self.project = Project.objects.create(client=self.profile, title="Scraper", stage="Dev", value=1000)
        self.url = reverse("client_project_detail", kwargs={"id": self.project.id})

    def test_owner_cannot_change_price_stage_progress_or_client(self):
        self.api.force_authenticate(self.owner)
        for body in (
            {"value": 1},
            {"stage": "Complete"},
            {"progress": 100},
            {"client": self.other_profile.id},
            {"status": "completed"},
            {"status": "cancelled", "value": 1},
        ):
            res = self.api.patch(self.url, body, format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, body)
        self.project.refresh_from_db()
        self.assertEqual((self.project.value, self.project.stage, self.project.status), (1000, "Dev", "active"))
        self.assertEqual(self.project.client_id, self.profile.id)

    def test_owner_can_cancel_an_open_project(self):
        # api.cancelClientProject sends exactly this body.
        self.api.force_authenticate(self.owner)
        res = self.api.patch(self.url, {"status": "cancelled"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["status"], "cancelled")
        self.assertTrue(self.project.activities.filter(action_text__contains="Cancelled (by the client)").exists())

    def test_cannot_cancel_a_completed_project(self):
        Project.objects.filter(id=self.project.id).update(status="completed", stage="Complete")
        self.api.force_authenticate(self.owner)
        res = self.api.patch(self.url, {"status": "cancelled"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_other_client_gets_404_and_anonymous_is_rejected(self):
        res = self.api.patch(self.url, {"status": "cancelled"}, format="json")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.api.force_authenticate(self.other)
        res = self.api.patch(self.url, {"status": "cancelled"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, "active")

    def test_put_is_not_allowed(self):
        self.api.force_authenticate(self.owner)
        res = self.api.put(self.url, {"status": "cancelled"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class ProjectLifecycleTests(TestCase):
    """Board moves by staff: any project to any stage, Complete ↔ completed stay in step, reopening works, moves are logged."""

    def setUp(self):
        self.api = APIClient()
        self.staff = make_user("staff", is_staff=True)
        self.api.force_authenticate(self.staff)
        profile = ClientProfile.objects.create(user=make_user("buyer"))
        self.project = Project.objects.create(client=profile, title="Scraper", stage="QA")
        self.url = reverse("admin_project_detail", kwargs={"id": self.project.id})

    def patch(self, body):
        res = self.api.patch(self.url, body, format="json")
        self.project.refresh_from_db()
        return res

    def test_stage_move_is_logged_with_labels(self):
        self.assertEqual(self.patch({"stage": "Dev"}).status_code, status.HTTP_200_OK)
        self.assertTrue(self.project.activities.filter(action_text="Stage: QA → Dev.").exists())
        self.assertFalse(self.project.activities.filter(action_text__contains="details updated").exists())

    def test_moving_to_complete_marks_the_project_completed(self):
        self.assertEqual(self.patch({"stage": "Complete"}).status_code, status.HTTP_200_OK)
        self.assertEqual(self.project.status, "completed")
        self.assertIsNotNone(self.project.completed_at)

    def test_completing_moves_the_card_to_complete(self):
        # api.completeAdminProject sends a status-only PATCH.
        self.assertEqual(self.patch({"status": "completed"}).status_code, status.HTTP_200_OK)
        self.assertEqual(self.project.stage, "Complete")
        self.assertIsNotNone(self.project.completed_at)

    def test_admin_can_move_a_cancelled_project_anywhere(self):
        Project.objects.filter(id=self.project.id).update(status="cancelled")
        self.assertEqual(self.patch({"stage": "Dev"}).status_code, status.HTTP_200_OK)
        self.assertEqual((self.project.stage, self.project.status), ("Dev", "cancelled"))

    def test_dragging_a_completed_project_out_of_complete_reopens_it(self):
        self.patch({"status": "completed"})
        self.assertIsNotNone(self.project.completed_at)
        self.assertEqual(self.patch({"stage": "QA"}).status_code, status.HTTP_200_OK)
        self.assertEqual((self.project.stage, self.project.status), ("QA", "active"))
        self.assertIsNone(self.project.completed_at)

    def test_reopening_from_the_status_menu_moves_the_card_back_to_qa(self):
        self.patch({"status": "completed"})
        self.assertEqual(self.patch({"status": "active"}).status_code, status.HTTP_200_OK)
        self.assertEqual((self.project.stage, self.project.status), ("QA", "active"))
        self.assertIsNone(self.project.completed_at)
        self.assertTrue(self.project.activities.filter(action_text="Status: Completed → Active.").exists())

    def test_cancelled_back_to_active_keeps_its_stage(self):
        Project.objects.filter(id=self.project.id).update(status="cancelled")
        self.assertEqual(self.patch({"status": "active"}).status_code, status.HTTP_200_OK)
        self.assertEqual((self.project.stage, self.project.status), ("QA", "active"))

    def test_dropping_a_cancelled_project_on_complete_completes_it(self):
        Project.objects.filter(id=self.project.id).update(status="cancelled")
        self.patch({"stage": "Complete"})
        self.assertEqual(self.project.status, "completed")

    def messages(self):
        return ChatMessage.objects.filter(thread__client=self.project.client.user)

    def test_completing_sends_the_client_a_chat_message(self):
        self.assertFalse(ChatThread.objects.filter(client=self.project.client.user).exists())
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.patch({"status": "completed"}).status_code, status.HTTP_200_OK)
        msgs = list(self.messages())
        self.assertEqual(len(msgs), 1)
        # A system notice from Dr Python, whoever completed the project.
        self.assertIsNone(msgs[0].sender)
        self.assertEqual(msgs[0].sender_role, "system")
        self.assertIn(self.project.id, msgs[0].text)
        self.assertIn("is complete", msgs[0].text)

    def test_dropping_on_complete_also_sends_the_message(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.patch({"stage": "Complete"})
        self.assertEqual(self.messages().count(), 1)

    def test_no_message_for_other_changes(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.patch({"status": "completed"})
            self.patch({"priority": "High"})  # already completed: no second message
            self.patch({"status": "cancelled"})
        self.assertEqual(self.messages().count(), 1)

    def test_staff_can_replace_and_unassign_the_seller(self):
        first = make_user("seller1", first_name="Ann", last_name="Lee")
        SellerProfile.objects.create(user=first)
        second = make_user("seller2")
        SellerProfile.objects.create(user=second)
        self.assertEqual(self.patch({"assigned_to": first.id}).status_code, status.HTTP_200_OK)
        self.assertEqual(self.patch({"assigned_to": second.id}).status_code, status.HTTP_200_OK)
        self.assertEqual(self.project.assigned_to, second)
        self.assertTrue(self.project.activities.filter(action_text="Seller: Ann Lee → seller2.").exists())
        self.assertEqual(self.patch({"assigned_to": None}).status_code, status.HTTP_200_OK)
        self.assertIsNone(self.project.assigned_to)
        res = self.api.get(self.url)
        self.assertIn("assigned_to", res.data)

    def test_only_sellers_or_staff_can_be_assigned(self):
        plain = make_user("plainbuyer")
        self.assertEqual(self.patch({"assigned_to": plain.id}).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsNone(self.project.assigned_to)

    def test_a_seller_cannot_reassign_their_project(self):
        seller = make_user("seller3")
        SellerProfile.objects.create(user=seller)
        other = make_user("seller4")
        SellerProfile.objects.create(user=other)
        Project.objects.filter(id=self.project.id).update(assigned_to=seller)
        self.api.force_authenticate(seller)
        url = reverse("seller_project_detail", kwargs={"id": self.project.id})
        self.api.patch(url, {"assigned_to": other.id}, format="json")
        self.project.refresh_from_db()
        self.assertEqual(self.project.assigned_to, seller)

    def test_edit_form_resending_the_same_stage_changes_nothing(self):
        Project.objects.filter(id=self.project.id).update(status="cancelled")
        self.assertEqual(self.patch({"title": "Renamed", "stage": "QA"}).status_code, status.HTTP_200_OK)
        self.assertEqual((self.project.title, self.project.stage, self.project.status), ("Renamed", "QA", "cancelled"))

    def test_progress_is_not_writable(self):
        Milestone.objects.create(project=self.project, label="a", done=True)
        Milestone.objects.create(project=self.project, label="b", done=False)
        self.patch({"progress": 99})
        self.assertEqual(self.project.progress, 50)

    def test_dashboard_counts_open_projects_by_status(self):
        profile = self.project.client
        Project.objects.create(client=profile, title="Held", stage="Dev", status="on_hold")
        Project.objects.create(client=profile, title="Dropped", stage="Dev", status="cancelled")
        Project.objects.create(client=profile, title="Done", stage="Complete", status="completed")
        res = self.api.get(reverse("admin_stats"))
        self.assertEqual(res.data["active_projects"], 2)  # Scraper (active) + Held (on hold)


class SellerProjectPatchTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.seller = make_user("seller", user_role="seller")
        profile = ClientProfile.objects.create(user=make_user("buyer"))
        self.project = Project.objects.create(client=profile, title="Scraper", stage="Dev", value=1000, assigned_to=self.seller)
        self.url = reverse("seller_project_detail", kwargs={"id": self.project.id})
        self.api.force_authenticate(self.seller)

    def test_seller_cannot_change_value(self):
        self.api.patch(self.url, {"value": 1, "title": "Cheap"}, format="json")
        self.project.refresh_from_db()
        self.assertEqual((self.project.value, self.project.title), (1000, "Scraper"))

    def test_seller_delivers_instead_of_completing(self):
        # Phase 9: the client accepts a delivery (or staff close the project); a seller can't complete it.
        res = self.api.patch(self.url, {"status": "completed"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        res = self.api.post(reverse("seller_project_deliver", kwargs={"id": self.project.id}))
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.project.refresh_from_db()
        self.assertEqual((self.project.status, self.project.stage), ("delivered", "Dev"))

    def test_seller_cannot_move_a_closed_project(self):
        Project.objects.filter(id=self.project.id).update(status="cancelled")
        res = self.api.patch(self.url, {"stage": "QA"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("stage", res.data)
        self.project.refresh_from_db()
        self.assertEqual(self.project.stage, "Dev")

    def test_unassigned_seller_gets_404(self):
        self.api.force_authenticate(make_user("seller2", user_role="seller"))
        res = self.api.patch(self.url, {"status": "cancelled"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_deliverable_image_upload_stores_it(self):
        # The "Mark delivered" dialog uploads the optional image (multipart PATCH), then delivers.
        import io
        import shutil
        import tempfile
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (4, 4), "teal").save(buf, format="PNG")
        media = tempfile.mkdtemp(prefix="project-tests-")
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        with override_settings(MEDIA_ROOT=media):
            res = self.api.patch(
                self.url,
                {"portfolio_image": SimpleUploadedFile("done.png", buf.getvalue(), content_type="image/png")},
                format="multipart",
            )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, "active")
        self.assertRegex(self.project.portfolio_image.name, r"^portfolio_images/[0-9a-f]{32}\.png$")

    def test_completion_image_must_be_a_real_image_under_5_mb(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from unittest import mock

        fake = SimpleUploadedFile("x.png", b"not an image", content_type="image/png")
        res = self.api.patch(self.url, {"status": "completed", "portfolio_image": fake}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("portfolio_image", res.data)
        with mock.patch("apps.cms.services.MAX_IMAGE_BYTES", 1):
            import io
            from PIL import Image
            buf = io.BytesIO()
            Image.new("RGB", (4, 4), "teal").save(buf, format="PNG")
            big = SimpleUploadedFile("big.png", buf.getvalue(), content_type="image/png")
            res = self.api.patch(self.url, {"status": "completed", "portfolio_image": big}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("5 MB", str(res.data["portfolio_image"]))
        self.project.refresh_from_db()
        self.assertEqual(self.project.status, "active")

    def test_seller_invoice_converts_dollars_to_cents_without_losing_a_cent(self):
        url = reverse("seller_invoice_create", kwargs={"id": self.project.id})
        res = self.api.post(url, {"items": [{"description": "Delivery", "quantity": 1, "unit_amount": "19.99"}], "due_date": "2027-01-15"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        from apps.billing.models import Invoice
        inv = Invoice.objects.get(project=self.project)
        self.assertEqual(inv.amount_total_cents, 1999)
        self.assertEqual(str(inv.due_date), "2027-01-15")

    def test_seller_invoice_with_a_bad_amount_is_a_400(self):
        url = reverse("seller_invoice_create", kwargs={"id": self.project.id})
        for items in ([{"unit_amount": "abc"}], [{"unit_amount": "-5"}], [{"quantity": 0, "unit_amount": "5"}]):
            res = self.api.post(url, {"items": items}, format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, items)
        from apps.billing.models import Invoice
        self.assertFalse(Invoice.objects.filter(project=self.project).exists())


class ProjectReviewFlowTests(TestCase):
    """Client reviews a completed project once; then the assigned seller reviews the client once."""

    def setUp(self):
        self.api = APIClient()
        self.owner = make_user("owner")
        self.other_client = make_user("stranger")
        ClientProfile.objects.create(user=self.other_client)
        self.seller = make_user("seller")
        SellerProfile.objects.create(user=self.seller)
        self.other_seller = make_user("otherseller")
        SellerProfile.objects.create(user=self.other_seller)
        self.project = Project.objects.create(
            client=ClientProfile.objects.create(user=self.owner), title="Scraper", stage="QA", assigned_to=self.seller,
        )
        self.client_url = reverse("client_project_review", kwargs={"project_id": self.project.id})
        self.seller_url = reverse("seller_project_review", kwargs={"id": self.project.id})
        self.client_body = {"rating_communication": 5, "rating_quality": 4, "rating_timeliness": 5, "comment": "Great"}
        self.seller_body = {"rating_communication": 5, "rating_requirements": 4, "rating_payment": 5, "comment": "Clear brief"}

    def complete(self):
        Project.objects.filter(id=self.project.id).update(status="completed", stage="Complete")

    def post_as(self, user, url, body):
        self.api.force_authenticate(user)
        return self.api.post(url, body, format="json")

    def test_client_cannot_review_before_completion(self):
        self.assertEqual(self.post_as(self.owner, self.client_url, self.client_body).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(ProjectReview.objects.exists())

    def test_only_the_projects_client_can_review(self):
        self.complete()
        self.assertEqual(self.post_as(self.other_client, self.client_url, self.client_body).status_code, status.HTTP_404_NOT_FOUND)
        self.api.force_authenticate(None)
        self.assertIn(self.api.post(self.client_url, self.client_body, format="json").status_code,
                      (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.assertFalse(ProjectReview.objects.exists())

    def test_client_reviews_once_with_valid_ratings(self):
        self.complete()
        bad = dict(self.client_body, rating_quality=9)
        self.assertEqual(self.post_as(self.owner, self.client_url, bad).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.post_as(self.owner, self.client_url, self.client_body).status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.post_as(self.owner, self.client_url, self.client_body).status_code, status.HTTP_400_BAD_REQUEST)

    def test_client_cannot_set_the_completion_image(self):
        self.complete()
        self.post_as(self.owner, self.client_url, dict(self.client_body, completion_image_url="https://evil.test/x.png"))
        self.project.refresh_from_db()
        self.assertEqual(self.project.completion_image_url or "", "")

    def test_seller_reviews_only_after_the_client(self):
        self.complete()
        self.assertEqual(self.post_as(self.seller, self.seller_url, self.seller_body).status_code, status.HTTP_400_BAD_REQUEST)
        self.post_as(self.owner, self.client_url, self.client_body)
        res = self.post_as(self.seller, self.seller_url, self.seller_body)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["seller"], self.seller.id)
        self.assertEqual(self.post_as(self.seller, self.seller_url, self.seller_body).status_code, status.HTTP_400_BAD_REQUEST)

    def test_only_the_assigned_seller_can_review(self):
        self.complete()
        self.post_as(self.owner, self.client_url, self.client_body)
        self.assertEqual(self.post_as(self.other_seller, self.seller_url, self.seller_body).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.post_as(self.owner, self.seller_url, self.seller_body).status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_detail_includes_both_reviews(self):
        self.complete()
        self.post_as(self.owner, self.client_url, self.client_body)
        self.post_as(self.seller, self.seller_url, self.seller_body)
        staff = make_user("boss", is_staff=True)
        self.api.force_authenticate(staff)
        data = self.api.get(reverse("admin_project_detail", kwargs={"id": self.project.id})).data
        self.assertEqual(data["client_review"]["rating_quality"], 4)
        self.assertEqual(data["seller_review"]["rating_requirements"], 4)


class ProjectDetailPrivacyTests(TestCase):
    """R19: staff notes and the seller's review of the client stay out of the client's (and seller's) view."""

    def setUp(self):
        from apps.projects.models import ActivityLog, SellerReview
        self.api = APIClient()
        self.owner = make_user("owner")
        self.seller = make_user("seller")
        SellerProfile.objects.create(user=self.seller)
        self.staff = make_user("staff", is_staff=True)
        self.project = Project.objects.create(
            client=ClientProfile.objects.create(user=self.owner), title="Scraper", stage="Complete",
            status="completed", assigned_to=self.seller,
        )
        ActivityLog.objects.create(project=self.project, action_text="Seller added milestone: 'Deploy'")
        ActivityLog.objects.create(project=self.project, action_text=f"{ActivityLog.NOTE_PREFIX} client is slow to pay")
        ProjectReview.objects.create(project=self.project, rating_communication=5, rating_quality=5, rating_timeliness=5)
        SellerReview.objects.create(project=self.project, seller=self.seller, rating_communication=2,
                                    rating_requirements=2, rating_payment=1, comment="Paid late")

    def get_as(self, user, name):
        self.api.force_authenticate(user)
        res = self.api.get(reverse(name, kwargs={"id": self.project.id}))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        return res.json()

    def notes_in(self, data):
        return [a["action_text"] for a in data["activities"] if "client is slow" in a["action_text"]]

    def test_client_gets_no_notes_and_no_seller_review(self):
        data = self.get_as(self.owner, "client_project_detail")
        self.assertEqual(self.notes_in(data), [])
        self.assertEqual(len(data["activities"]), 1)
        self.assertIsNone(data["seller_review"])
        self.assertIsNotNone(data["client_review"])

    def test_seller_gets_no_notes_but_sees_their_own_review(self):
        data = self.get_as(self.seller, "seller_project_detail")
        self.assertEqual(self.notes_in(data), [])
        self.assertEqual(data["seller_review"]["comment"], "Paid late")

    def test_staff_see_notes_and_both_reviews(self):
        for name in ("client_project_detail", "admin_project_detail"):
            data = self.get_as(self.staff, name)
            self.assertEqual(len(self.notes_in(data)), 1, name)
            self.assertIsNotNone(data["seller_review"], name)
