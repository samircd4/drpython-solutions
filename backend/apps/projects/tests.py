"""Admin project endpoints used by the redesigned /admin/projects pages."""

import secrets

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.projects.models import Milestone, Project, ProjectReview
from apps.users.models import ClientProfile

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

    def test_seller_complete_follows_the_lifecycle_rules(self):
        res = self.api.patch(self.url, {"status": "completed"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.project.refresh_from_db()
        self.assertEqual(self.project.stage, "Complete")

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
