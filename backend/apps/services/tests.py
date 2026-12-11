from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient
from apps.services.models import ServiceCategory, Service, ServiceReview


class ServiceAPITestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.category = ServiceCategory.objects.create(
            name="Development",
            description="Dev services"
        )
        self.service = Service.objects.create(
            id="test-service",
            title="Test Next.js Service",
            category=self.category,
            category_name="Development",
            description="Test short description",
            is_published=True,
            tiers={
                "basic": {"name": "Basic", "price": 100, "description": "Basic tier"}
            }
        )

    def test_public_services_list(self):
        url = reverse('public-services-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(response.data), 1)

    def test_public_services_list_exposes_updated_at(self):
        response = self.client.get(reverse('public-services-list'))
        row = next(r for r in response.data if r['id'] == 'test-service')
        self.assertIsNotNone(row['updated_at'])

    def test_service_view_count_does_not_bump_updated_at(self):
        before = Service.objects.get(pk='test-service').updated_at
        self.client.get(reverse('public-service-detail', kwargs={'identifier': 'test-service'}))
        self.assertEqual(Service.objects.get(pk='test-service').updated_at, before)

    def test_public_service_detail(self):
        url = reverse('public-service-detail', kwargs={'identifier': 'test-service'})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['title'], "Test Next.js Service")

    def test_public_service_favorite_toggle(self):
        url = reverse('public-service-favorite', kwargs={'identifier': 'test-service'})
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['service_id'], 'test-service')

    def test_authenticated_favorite_toggle(self):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        user = User.objects.create_user(username="testuser", password="password")
        self.client.force_authenticate(user=user)
        url = reverse('public-service-favorite', kwargs={'identifier': 'test-service'})
        
        # 1. Favorite
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['is_favorite'])
        self.assertIn('test-service', response.data['favorites'])

        # 2. Unfavorite
        response2 = self.client.post(url)
        self.assertEqual(response2.status_code, status.HTTP_200_OK)
        self.assertFalse(response2.data['is_favorite'])


# ─── Service editor: uploads (R13), write rules and ownership (slice 6d) ──────

import io
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image

from apps.cms import services as cms_services
from apps.users.models import ClientProfile, CustomUser, SellerProfile

TEMP_MEDIA = tempfile.mkdtemp(prefix="service-tests-")


def png_upload(name="pic.png"):
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), "teal").save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


def editor_payload(**overrides):
    payload = {
        "title": "Scraper pipeline",
        "category_name": "Web Scraping",
        "delivery_time": "Up to 5 days",
        "description": "Short summary",
        "long_description": "## Overview",
        "features": ["Proxy rotation", "CSV export"],
        "faqs": [{"q": "What do I get?", "a": "The code."}],
        "roadmap": [{"step": 9, "title": "Scope", "desc": ""}, {"title": "Build", "desc": "We build it."}],
        "tiers": {
            "basic": {"name": "Basic", "price": 199, "delivery_time": "3 days", "revisions": 1, "features": ["Proxy rotation"]},
            "premium": {"name": "Premium", "price": "499.50", "delivery_time": "7 days", "revisions": 3, "features": []},
        },
        "cover_image_url": "https://cdn.example.com/cover.png",
        "gallery": ["https://cdn.example.com/1.png"],
        "is_published": True,
    }
    payload.update(overrides)
    return payload


class ServiceEditorBase(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.staff = CustomUser.objects.create_user(username="staff", email="s@x.com", password="pw-12345678", is_staff=True)
        self.buyer = CustomUser.objects.create_user(username="buyer", email="b@x.com", password="pw-12345678")
        ClientProfile.objects.create(user=self.buyer)
        self.seller = CustomUser.objects.create_user(username="seller", email="sl@x.com", password="pw-12345678")
        SellerProfile.objects.create(user=self.seller)
        self.other_seller = CustomUser.objects.create_user(username="other", email="o@x.com", password="pw-12345678")
        SellerProfile.objects.create(user=self.other_seller)
        self.own = Service.objects.create(title="Mine", seller_user=self.seller, tiers={"basic": {"name": "B", "price": 10}})
        self.theirs = Service.objects.create(title="Theirs", seller_user=self.other_seller)


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class ServiceImageUploadTests(ServiceEditorBase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def test_admin_upload_validates_and_renames(self):
        self.api.force_authenticate(self.staff)
        res = self.api.post("/admin/services/upload-image/", {"file": png_upload("../../evil name.png")}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertRegex(res.data["url"], r"/media/services/\d{4}/\d{2}/[0-9a-f]{32}\.png$")
        self.assertNotIn("evil", res.data["url"])
        self.assertTrue(res.data["image_url"].startswith("http"))

    def test_admin_upload_rejects_non_images_and_large_files(self):
        self.api.force_authenticate(self.staff)
        fake = SimpleUploadedFile("x.png", b"<svg onload=alert(1)>", content_type="image/png")
        res = self.api.post("/admin/services/upload-image/", {"file": fake}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        big = SimpleUploadedFile("big.png", b"0" * (cms_services.MAX_IMAGE_BYTES + 1), content_type="image/png")
        res = self.api.post("/admin/services/upload-image/", {"file": big}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        res = self.api.post("/admin/services/upload-image/", {}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_upload_is_staff_only(self):
        res = self.api.post("/admin/services/upload-image/", {"file": png_upload()}, format="multipart")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        for user in (self.buyer, self.seller):
            self.api.force_authenticate(user)
            res = self.api.post("/admin/services/upload-image/", {"file": png_upload()}, format="multipart")
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_seller_upload(self):
        url = "/seller/services/upload-image/"
        res = self.api.post(url, {"file": png_upload()}, format="multipart")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.api.force_authenticate(self.buyer)
        self.assertEqual(self.api.post(url, {"file": png_upload()}, format="multipart").status_code, status.HTTP_403_FORBIDDEN)
        for user in (self.seller, self.staff):
            self.api.force_authenticate(user)
            res = self.api.post(url, {"file": png_upload()}, format="multipart")
            self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
            self.assertRegex(res.data["url"], r"/media/services/\d{4}/\d{2}/[0-9a-f]{32}\.png$")
        self.api.force_authenticate(self.seller)
        fake = SimpleUploadedFile("x.png", b"not an image", content_type="image/png")
        self.assertEqual(self.api.post(url, {"file": fake}, format="multipart").status_code, status.HTTP_400_BAD_REQUEST)


class SellerServiceWriteTests(ServiceEditorBase):
    def test_seller_creates_own_listing_and_cannot_set_curated_fields(self):
        self.api.force_authenticate(self.seller)
        payload = editor_payload(
            rating=5, reviews_count=999, views_count=10**6, is_featured=True, badges=["Top"],
            seller_user=self.other_seller.id, seller_name="other", slug="hijack",
        )
        res = self.api.post("/seller/services/", payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        svc = Service.objects.get(title="Scraper pipeline")
        self.assertEqual(svc.seller_user, self.seller)
        self.assertEqual(svc.seller_profile, self.seller.seller_profile)
        # Rating and review count come from the seller profile, never the request.
        profile = self.seller.seller_profile
        profile.refresh_from_db()
        self.assertEqual((svc.rating, svc.reviews_count, svc.views_count), (profile.rating, profile.reviews_count, 0))
        self.assertNotEqual(profile.reviews_count, 999)
        self.assertFalse(svc.is_featured)
        self.assertEqual(svc.badges, [])
        self.assertNotEqual(svc.slug, "hijack")
        # Waits for staff review, hidden from the marketplace.
        self.assertEqual(svc.approval_status, Service.Approval.PENDING)
        self.assertFalse(svc.is_published)
        self.assertIsNotNone(svc.submitted_at)
        self.assertEqual(res.data.get("approval_status"), None)  # write response has no review fields
        # JSON fields are normalised: roadmap renumbered, prices as numbers.
        self.assertEqual([s["step"] for s in svc.roadmap], [1, 2])
        self.assertEqual(svc.tiers["premium"]["price"], 499.5)
        self.assertEqual(set(svc.tiers), {"basic", "premium"})

    def test_seller_patch_ignores_curated_fields(self):
        self.api.force_authenticate(self.seller)
        res = self.api.patch(f"/seller/services/{self.own.id}/", {"is_featured": True, "rating": 5, "title": "Renamed"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.own.refresh_from_db()
        self.assertEqual(self.own.title, "Renamed")
        self.assertFalse(self.own.is_featured)
        self.assertEqual(self.own.rating, 0)

    def test_seller_cannot_touch_another_sellers_listing(self):
        self.api.force_authenticate(self.seller)
        url = f"/seller/services/{self.theirs.id}/"
        self.assertEqual(self.api.get(url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.api.patch(url, {"title": "x"}, format="json").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.api.delete(url).status_code, status.HTTP_404_NOT_FOUND)
        ids = [s["id"] for s in self.api.get("/seller/services/").data]
        self.assertEqual(ids, [self.own.id])

    def test_matching_seller_name_no_longer_grants_access(self):
        legacy = Service.objects.create(title="Legacy", seller_name="seller")
        self.api.force_authenticate(self.seller)
        self.assertEqual(self.api.get(f"/seller/services/{legacy.id}/").status_code, status.HTTP_404_NOT_FOUND)

    def test_clients_and_anonymous_are_refused(self):
        res = self.api.post("/seller/services/", editor_payload(), format="json")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.api.force_authenticate(self.buyer)
        self.assertEqual(self.api.post("/seller/services/", editor_payload(), format="json").status_code, status.HTTP_403_FORBIDDEN)

    def test_put_is_not_allowed(self):
        self.api.force_authenticate(self.seller)
        res = self.api.put(f"/seller/services/{self.own.id}/", editor_payload(), format="json")
        self.assertEqual(res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class AdminServiceWriteTests(ServiceEditorBase):
    def setUp(self):
        super().setUp()
        self.api.force_authenticate(self.staff)

    def test_admin_sets_featured_and_badges(self):
        res = self.api.post("/admin/services/", editor_payload(is_featured=True, badges=["Pro", "Pro", "Best value"]), format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        svc = Service.objects.get(title="Scraper pipeline")
        self.assertTrue(svc.is_featured)
        self.assertEqual(svc.badges, ["Pro", "Best value"])
        self.assertTrue(svc.id.startswith("SVC-"))

    def test_admin_cannot_write_computed_fields(self):
        res = self.api.patch(f"/admin/services/{self.own.id}/", {"rating": 5, "reviews_count": 50, "seller_user": self.staff.id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.own.refresh_from_db()
        self.assertEqual((self.own.rating, self.own.reviews_count, self.own.seller_user), (0, 0, self.seller))

    def test_publish_toggle_alone_still_works(self):
        res = self.api.patch(f"/admin/services/{self.own.id}/", {"is_published": False}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.own.refresh_from_db()
        self.assertFalse(self.own.is_published)

    def test_tier_errors_are_keyed_by_tier_and_field(self):
        bad = editor_payload(tiers={"basic": {"name": "", "price": -5, "delivery_time": "1 day", "revisions": "x"}})
        res = self.api.post("/admin/services/", bad, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        errs = res.data["tiers"]["basic"]
        self.assertEqual(set(errs), {"name", "price", "revisions"})

    def test_tier_shape_rules(self):
        cases = [
            {},
            {"gold": {"name": "G", "price": 1, "delivery_time": "1 day"}},
            {"basic": {"name": "B", "price": "1.005", "delivery_time": "1 day"}},
            {"basic": {"name": "B", "price": 2_000_000, "delivery_time": "1 day"}},
            {"basic": "cheap"},
        ]
        for tiers in cases:
            res = self.api.post("/admin/services/", editor_payload(tiers=tiers), format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, tiers)
            self.assertIn("tiers", res.data)

    def test_list_and_text_limits(self):
        cases = {
            "features": ["x" * 151],
            "faqs": [{"q": "Q", "a": ""}],
            "roadmap": [{"title": ""}],
            "gallery": ["javascript:alert(1)"],
            "cover_image_url": "javascript:alert(1)",
            "badges": [f"b{i}" for i in range(7)],
        }
        for field, value in cases.items():
            res = self.api.post("/admin/services/", editor_payload(**{field: value}), format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, field)
            self.assertIn(field, res.data)

    def test_images_stored_as_site_paths_can_be_saved_again(self):
        # Uploads and the seeded listings store "/media/…" and "/images/…"; re-saving must keep them.
        res = self.api.post(
            "/admin/services/",
            editor_payload(
                cover_image_url="/images/service-code.png",
                gallery=["/media/services/gallery/ab12_shot.png", "https://cdn.example.com/a.png"],
            ),
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        svc = Service.objects.get(pk=res.data["id"])
        self.assertEqual(svc.cover_image_url, "/images/service-code.png")
        self.assertEqual(svc.gallery[0], "/media/services/gallery/ab12_shot.png")

    def test_images_on_other_schemes_or_hosts_are_refused(self):
        for bad in ["//evil.test/x.png", "/media/../../etc/passwd", "blob:http://localhost/x", "data:image/png;base64,AA", "media/x.png"]:
            for field, value in (("cover_image_url", bad), ("gallery", [bad])):
                res = self.api.post("/admin/services/", editor_payload(**{field: value}), format="json")
                self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, (field, bad))
                self.assertIn(field, res.data)

    def test_saved_tier_prices_order_at_the_right_amount(self):
        res = self.api.post("/admin/services/", editor_payload(), format="json")
        svc = Service.objects.get(pk=res.data["id"])
        from apps.billing.services import resolve_tier_price
        self.assertEqual(resolve_tier_price(svc, "premium").amount_cents, 49950)



class ServiceReviewWorkflowTests(ServiceEditorBase):
    """Seller listings wait for staff approval; staff listings don't."""

    def submit_as_seller(self):
        self.api.force_authenticate(self.seller)
        res = self.api.post("/seller/services/", editor_payload(is_published=True), format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        return Service.objects.get(pk=res.data["id"])

    def review(self, svc, **body):
        self.api.force_authenticate(self.staff)
        return self.api.post(f"/admin/services/{svc.id}/review/", body, format="json")

    def test_pending_listing_is_hidden_everywhere_public(self):
        svc = self.submit_as_seller()
        self.assertFalse(svc.is_published)  # is_published from a seller is ignored
        self.api.force_authenticate(None)
        ids = [s["id"] for s in self.api.get("/public/services/").data]
        self.assertNotIn(svc.id, ids)
        self.assertEqual(self.api.get(f"/public/services/{svc.id}/").status_code, status.HTTP_404_NOT_FOUND)

    def test_seller_sees_status_and_staff_sees_queue(self):
        svc = self.submit_as_seller()
        res = self.api.get(f"/seller/services/{svc.id}/")
        self.assertEqual(res.data["approval_status"], "pending")
        self.api.force_authenticate(self.staff)
        row = next(r for r in self.api.get("/admin/services/").data if r["id"] == svc.id)
        self.assertEqual((row["approval_status"], row["seller_username"]), ("pending", "seller"))

    def test_approve_publishes(self):
        svc = self.submit_as_seller()
        res = self.review(svc, decision="approve")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        svc.refresh_from_db()
        self.assertEqual((svc.approval_status, svc.is_published, svc.reviewed_by), ("approved", True, self.staff))
        self.api.force_authenticate(None)
        self.assertEqual(self.api.get(f"/public/services/{svc.id}/").status_code, status.HTTP_200_OK)

    def test_reject_needs_a_note_and_the_seller_sees_it(self):
        svc = self.submit_as_seller()
        self.assertEqual(self.review(svc, decision="reject").status_code, status.HTTP_400_BAD_REQUEST)
        res = self.review(svc, decision="reject", note="Add a real cover image.")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.api.force_authenticate(self.seller)
        data = self.api.get(f"/seller/services/{svc.id}/").data
        self.assertEqual((data["approval_status"], data["review_note"]), ("rejected", "Add a real cover image."))

    def test_seller_edit_resubmits_but_a_no_op_save_does_not(self):
        svc = self.submit_as_seller()
        self.review(svc, decision="approve")
        self.api.force_authenticate(self.seller)
        same = {k: v for k, v in editor_payload().items() if k != "is_published"}
        same["roadmap"] = [{"title": "Scope", "desc": ""}, {"title": "Build", "desc": "We build it."}]
        same["tiers"] = Service.objects.get(pk=svc.pk).tiers
        self.api.patch(f"/seller/services/{svc.id}/", same, format="json")
        svc.refresh_from_db()
        self.assertEqual(svc.approval_status, "approved")
        self.api.patch(f"/seller/services/{svc.id}/", {"title": "Changed"}, format="json")
        svc.refresh_from_db()
        self.assertEqual(svc.approval_status, "pending")
        self.api.force_authenticate(None)
        self.assertEqual(self.api.get(f"/public/services/{svc.id}/").status_code, status.HTTP_404_NOT_FOUND)

    def test_rejected_listing_goes_back_to_pending_on_edit(self):
        svc = self.submit_as_seller()
        self.review(svc, decision="reject", note="Fix the price.")
        self.api.force_authenticate(self.seller)
        self.api.patch(f"/seller/services/{svc.id}/", {"title": "Fixed"}, format="json")
        svc.refresh_from_db()
        self.assertEqual((svc.approval_status, svc.review_note), ("pending", ""))

    def test_staff_cannot_publish_unapproved_listing_via_patch(self):
        svc = self.submit_as_seller()
        self.api.force_authenticate(self.staff)
        res = self.api.patch(f"/admin/services/{svc.id}/", {"is_published": True}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("is_published", res.data)

    def test_staff_listing_is_approved_and_live_at_once(self):
        self.api.force_authenticate(self.staff)
        res = self.api.post("/admin/services/", editor_payload(), format="json")
        svc = Service.objects.get(pk=res.data["id"])
        self.assertEqual((svc.approval_status, svc.is_published), ("approved", True))
        self.api.force_authenticate(None)
        self.assertEqual(self.api.get(f"/public/services/{svc.id}/").status_code, status.HTTP_200_OK)

    def test_only_staff_can_review(self):
        svc = self.submit_as_seller()
        url = f"/admin/services/{svc.id}/review/"
        self.api.force_authenticate(None)
        self.assertIn(self.api.post(url, {"decision": "approve"}, format="json").status_code, (401, 403))
        for user in (self.seller, self.buyer):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.post(url, {"decision": "approve"}, format="json").status_code, 403)
        self.assertEqual(self.review(svc, decision="maybe").status_code, status.HTTP_400_BAD_REQUEST)


class PublicReviewPrivacyTests(TestCase):
    """R21: /public/reviews/ shows project reviewers as "First L.", never a full name or username."""

    def setUp(self):
        from apps.projects.models import Project, ProjectReview
        from apps.users.models import ClientProfile, CustomUser

        self.api = APIClient()
        named = CustomUser.objects.create_user(
            username="sarah_k", email="sarah@x.com", password="pw-12345678", first_name="Sarah", last_name="khan"
        )
        nameless = CustomUser.objects.create_user(username="jdoe1984", email="j@x.com", password="pw-12345678")
        for user, title in ((named, "Scraper"), (nameless, "Bot")):
            project = Project.objects.create(
                client=ClientProfile.objects.create(user=user), title=title, stage="Complete", status="completed"
            )
            ProjectReview.objects.create(project=project, comment="Great")

    def test_reviewer_names_are_masked(self):
        res = self.api.get("/public/reviews/")
        self.assertEqual(res.status_code, 200)
        names = {r["client_name"] for r in res.json()}
        self.assertEqual(names, {"Sarah K.", "Client"})
        body = res.content.decode()
        for leaked in ("Sarah Khan", "Sarah khan", "khan", "sarah_k", "jdoe1984"):
            self.assertNotIn(leaked, body)
        self.assertTrue(all(r["name"] == r["client_name"] for r in res.json()))


class AdminServiceSalesTests(ServiceEditorBase):
    """GET /admin/services/ rows carry orders_count: paid orders that weren't cancelled (phase 9c)."""

    def setUp(self):
        super().setUp()
        from apps.projects.models import Project
        client = self.buyer.client_profile
        make = lambda **kw: Project.objects.create(client=client, title="Order", service=self.own, assigned_to=self.seller, **kw)
        make(status="active", paid_amount=50)
        make(status="completed", paid_amount=100)
        make(status="needs_approval", paid_amount=25)
        make(status="needs_approval", paid_amount=0)  # abandoned checkout: not a sale
        make(status="cancelled", paid_amount=50)  # declined and refunded: not a sale

    def test_staff_sees_sales_per_service(self):
        self.api.force_authenticate(self.staff)
        res = self.api.get("/admin/services/")
        self.assertEqual(res.status_code, 200)
        rows = {r["id"]: r for r in res.data}
        self.assertEqual(rows[self.own.id]["orders_count"], 3)
        self.assertEqual(rows[self.theirs.id]["orders_count"], 0)
        # The seller column reads the listing's seller profile.
        self.assertEqual(rows[self.own.id]["seller_username"], "seller")
        self.assertEqual(self.api.get(f"/admin/services/{self.own.id}/").data["orders_count"], 3)

    def test_only_staff_can_list(self):
        self.assertIn(self.api.get("/admin/services/").status_code, (401, 403))
        for user in (self.buyer, self.seller):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.get("/admin/services/").status_code, 403)

    def test_seller_listing_has_no_sales_field(self):
        self.api.force_authenticate(self.seller)
        res = self.api.get("/seller/services/")
        self.assertEqual(res.status_code, 200)
        rows = res.data.get("results", res.data) if isinstance(res.data, dict) else res.data
        self.assertTrue(rows)
        self.assertNotIn("orders_count", rows[0])
