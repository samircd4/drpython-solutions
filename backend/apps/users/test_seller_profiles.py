"""Public seller profiles (phase 6a): visibility gate, private fields, editor, leads, ratings."""
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from apps.cms.models import BlogPost, PortfolioItem
from apps.leads.models import Lead
from apps.projects.models import Project, ProjectReview
from apps.services.models import Service, ServiceReview
from apps.users.models import ClientProfile, SellerProfile
from apps.users.tests import STRONG, make_user


def make_seller(name, public=True, **extra):
    user = make_user(name, first_name=name.title(), last_name="Seller")
    extra.setdefault("display_name", f"{name.title()} Seller")
    profile = SellerProfile.objects.create(user=user, **extra)
    if public:
        profile.is_public = True
        profile.save(update_fields=["is_public"])
    return profile


def make_client(name, first="Sarah", last="Khan"):
    user = make_user(name, first_name=first, last_name=last)
    return ClientProfile.objects.create(user=user)


def review(project, q=5, c=5, t=5, comment="Great"):
    return ProjectReview.objects.create(
        project=project, rating_quality=q, rating_communication=c, rating_timeliness=t, comment=comment
    )


class SellerTestBase(APITestCase):
    def setUp(self):
        cache.clear()
        self.seller = make_seller("alice", skills=["Python", "Django"], seller_level="Level 2 Seller")
        self.client_profile = make_client("buyer")


class SlugTests(SellerTestBase):
    def test_slug_is_generated_and_unique(self):
        other = make_seller("alice2", display_name="Alice Seller")
        self.assertEqual(self.seller.slug, "alice-seller")
        self.assertEqual(other.slug, "alice-seller-2")

    def test_reserved_display_name_gets_a_suffix(self):
        profile = make_seller("adm", display_name="Admin")
        self.assertEqual(profile.slug, "admin-seller")


class VisibilityGateTests(SellerTestBase):
    url = "/public/sellers/alice-seller/"

    def assertHidden(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.get("/public/sellers/").json(), [])

    def test_public_profile_is_visible(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_200_OK)
        self.assertEqual(len(self.client.get("/public/sellers/").json()), 1)

    def test_not_opted_in_is_hidden(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(is_public=False)
        self.assertHidden()

    def test_hidden_by_staff_is_hidden(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(hidden_by_staff=True)
        self.assertHidden()

    def test_inactive_status_is_hidden(self):
        for value in ("pending", "suspended", "inactive"):
            SellerProfile.objects.filter(pk=self.seller.pk).update(status=value)
            self.assertHidden()

    def test_inactive_user_is_hidden(self):
        self.seller.user.is_active = False
        self.seller.user.save()
        self.assertHidden()

    def test_private_fields_are_not_exposed(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(hourly_rate=99)
        data = self.client.get(self.url).json()
        for key in ("email", "hourly_rate", "status", "id", "user_id", "username",
                    "is_public", "hidden_by_staff", "otp_secret"):
            self.assertNotIn(key, data)
        self.assertNotIn("alice@example.com", str(data))
        self.assertEqual(data["name"], "Alice Seller")


class DirectoryTests(SellerTestBase):
    def setUp(self):
        super().setUp()
        self.bob = make_seller("bob", display_name="Bob Builder", skills=["React"], seller_level="Level 1 Seller")

    def slugs(self, **params):
        return [row["slug"] for row in self.client.get("/public/sellers/", params).json()]

    def test_skill_filter_matches_whole_skill_case_insensitively(self):
        self.assertEqual(self.slugs(skill="python"), ["alice-seller"])
        self.assertEqual(self.slugs(skill="pyth"), [])

    def test_search_and_level(self):
        self.assertEqual(self.slugs(search="react"), ["bob-builder"])
        self.assertEqual(self.slugs(level="level 2 seller"), ["alice-seller"])

    def test_ordering_by_completed_projects(self):
        Project.objects.create(client=self.client_profile, title="Done", assigned_to=self.bob.user, stage="Complete")
        self.assertEqual(self.slugs(ordering="-completed_projects"), ["bob-builder", "alice-seller"])

    def test_services_count_counts_only_live_services(self):
        Service.objects.create(title="Live one", seller_profile=self.seller)
        Service.objects.create(title="Live two", seller_profile=self.seller)
        Service.objects.create(title="Draft", seller_profile=self.seller, is_published=False)
        Service.objects.create(
            title="Pending", seller_profile=self.seller, approval_status=Service.Approval.PENDING
        )
        # A completed project must not multiply the count (two joined Counts).
        Project.objects.create(client=self.client_profile, title="Done", assigned_to=self.seller.user, stage="Complete")
        rows = {row["slug"]: row for row in self.client.get("/public/sellers/").json()}
        self.assertEqual(rows["alice-seller"]["services_count"], 2)
        self.assertEqual(rows["alice-seller"]["completed_projects"], 1)
        self.assertEqual(rows["bob-builder"]["services_count"], 0)
        detail = self.client.get("/public/sellers/alice-seller/").json()
        self.assertEqual(detail["services_count"], 2)

    def test_facets_only_count_public_sellers(self):
        make_seller("hidden", public=False, skills=["Rust"])
        facets = self.client.get("/public/sellers/facets/").json()
        names = [s["name"] for s in facets["skills"]]
        self.assertIn("Python", names)
        self.assertNotIn("Rust", names)


class RatingTests(SellerTestBase):
    def test_rating_recomputes_on_review_save_and_delete(self):
        p1 = Project.objects.create(client=self.client_profile, title="A", assigned_to=self.seller.user)
        p2 = Project.objects.create(client=self.client_profile, title="B", assigned_to=self.seller.user)
        r1 = review(p1, 5, 5, 5)
        review(p2, 3, 3, 3)
        self.seller.refresh_from_db()
        self.assertEqual((self.seller.rating, self.seller.reviews_count), (4.0, 2))
        r1.delete()
        self.seller.refresh_from_db()
        self.assertEqual((self.seller.rating, self.seller.reviews_count), (3.0, 1))

    def test_reassigning_a_reviewed_project_moves_the_rating(self):
        bob = make_seller("bob")
        project = Project.objects.create(client=self.client_profile, title="A", assigned_to=self.seller.user)
        review(project, 4, 4, 4)
        project.assigned_to = bob.user
        project.save()
        self.seller.refresh_from_db()
        bob.refresh_from_db()
        self.assertEqual(self.seller.reviews_count, 0)
        self.assertEqual((bob.rating, bob.reviews_count), (4.0, 1))

    def test_new_seller_has_no_rating(self):
        self.assertEqual((self.seller.rating, self.seller.reviews_count), (0, 0))


class ReviewListTests(SellerTestBase):
    def test_reviewer_name_is_masked(self):
        project = Project.objects.create(client=self.client_profile, title="Secret client project", assigned_to=self.seller.user)
        review(project, comment="Excellent")
        rows = self.client.get("/public/sellers/alice-seller/reviews/").json()["results"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["reviewer_name"], "Sarah K.")
        self.assertIsNone(rows[0]["service_title"])  # no service → the private project title stays private
        self.assertNotIn("Khan", str(rows))
        self.assertNotIn("Secret client project", str(rows))

    def test_hidden_seller_reviews_404(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(is_public=False)
        self.assertEqual(self.client.get("/public/sellers/alice-seller/reviews/").status_code, 404)


class ContactTests(SellerTestBase):
    payload = {
        "client_name": "Ann", "client_email": "ann@example.com",
        "title": "Need a scraper", "description": "Details",
    }

    def test_contact_creates_a_lead_tagged_to_the_seller(self):
        res = self.client.post("/public/sellers/alice-seller/contact/", self.payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        lead = Lead.objects.get()
        self.assertEqual(lead.seller, self.seller)
        self.assertEqual(lead.status, "New")

    def test_cannot_set_status_or_seller_through_the_form(self):
        bob = make_seller("bob")
        self.client.post("/public/sellers/alice-seller/contact/",
                         {**self.payload, "status": "Converted", "seller": bob.pk}, format="json")
        lead = Lead.objects.get()
        self.assertEqual((lead.status, lead.seller), ("New", self.seller))

    def test_hidden_seller_cannot_be_contacted(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(hidden_by_staff=True)
        res = self.client.post("/public/sellers/alice-seller/contact/", self.payload, format="json")
        self.assertEqual(res.status_code, 404)
        self.assertFalse(Lead.objects.exists())

    def test_contact_is_throttled(self):
        codes = [self.client.post("/public/sellers/alice-seller/contact/", self.payload, format="json").status_code
                 for _ in range(11)]
        self.assertEqual(codes[-1], status.HTTP_429_TOO_MANY_REQUESTS)


class SellerEditorTests(SellerTestBase):
    url = "/seller/profile/"

    def test_role_matrix(self):
        self.assertIn(self.client.get(self.url).status_code, (401, 403))
        self.client.force_authenticate(self.client_profile.user)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        staff = make_user("staffer", is_staff=True)
        self.client.force_authenticate(staff)
        self.assertEqual(self.client.get(self.url).status_code, 404)  # staff without a seller profile
        self.client.force_authenticate(self.seller.user)
        data = self.client.get(self.url).json()
        self.assertEqual((data["slug"], data["is_visible"]), ("alice-seller", True))

    def test_seller_edits_own_profile_only(self):
        bob = make_seller("bob")
        self.client.force_authenticate(self.seller.user)
        res = self.client.patch(self.url, {
            "bio": "Hi", "skills": [" Python ", "python", "Go"],
            "languages": [{"name": "English", "level": "Fluent"}],
            "slug": "alice-dev", "is_public": False,
        }, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.seller.refresh_from_db()
        bob.refresh_from_db()
        self.assertEqual(self.seller.skills, ["Python", "Go"])
        self.assertEqual(self.seller.languages, [{"name": "English", "level": "fluent"}])
        self.assertEqual(self.seller.slug, "alice-dev")
        self.assertFalse(self.seller.is_public)
        self.assertEqual(res.json()["hidden_reason"], "not_public")
        self.assertEqual(bob.bio, "")

    def test_seller_cannot_set_staff_fields(self):
        self.client.force_authenticate(self.seller.user)
        self.client.patch(self.url, {
            "hidden_by_staff": True, "rating": 5, "reviews_count": 99,
            "seller_level": "Top Rated", "status": "suspended",
        }, format="json")
        self.seller.refresh_from_db()
        self.assertFalse(self.seller.hidden_by_staff)
        self.assertEqual((self.seller.rating, self.seller.reviews_count), (0, 0))
        self.assertEqual((self.seller.seller_level, self.seller.status), ("Level 2 Seller", "active"))

    def test_slug_validation(self):
        make_seller("bob", display_name="Bob")
        self.client.force_authenticate(self.seller.user)
        for bad in ("bob", "admin", "Has Spaces", "ab", "double--hyphen", "-edge"):
            res = self.client.patch(self.url, {"slug": bad}, format="json")
            self.assertEqual(res.status_code, 400, bad)
            self.assertIn("slug", res.json())

    def test_skill_and_language_limits(self):
        self.client.force_authenticate(self.seller.user)
        res = self.client.patch(self.url, {"skills": [f"s{i}" for i in range(16)]}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.patch(self.url, {"languages": [{"name": "English", "level": "god"}]}, format="json")
        self.assertEqual(res.status_code, 400)


class SellerLeadsTests(SellerTestBase):
    def test_seller_sees_only_own_leads(self):
        bob = make_seller("bob")
        Lead.objects.create(seller=self.seller, client_name="A", client_email="a@example.com", title="Mine")
        Lead.objects.create(seller=bob, client_name="B", client_email="b@example.com", title="Bob's")
        Lead.objects.create(client_name="C", client_email="c@example.com", title="General")
        self.client.force_authenticate(self.seller.user)
        titles = [row["title"] for row in self.client.get("/seller/leads/").json()]
        self.assertEqual(titles, ["Mine"])

    def test_client_cannot_list_seller_leads(self):
        self.client.force_authenticate(self.client_profile.user)
        self.assertEqual(self.client.get("/seller/leads/").status_code, 403)


class AdminSellerDetailTests(SellerTestBase):
    def url(self):
        return f"/admin/sellers/{self.seller.pk}/"

    def test_only_staff(self):
        self.client.force_authenticate(self.seller.user)
        self.assertEqual(self.client.get(self.url()).status_code, 403)

    def test_staff_can_force_hide_and_edit_but_not_opt_in(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(is_public=False)
        self.client.force_authenticate(make_user("staffer", is_staff=True))
        res = self.client.patch(self.url(), {
            "hidden_by_staff": True, "seller_level": "Top Rated", "is_public": True,
        }, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.seller.refresh_from_db()
        self.assertTrue(self.seller.hidden_by_staff)
        self.assertEqual(self.seller.seller_level, "Top Rated")
        self.assertFalse(self.seller.is_public)


class SellerLinksAndFiltersTests(SellerTestBase):
    def setUp(self):
        super().setUp()
        self.service = Service.objects.create(title="Scraping", seller_profile=self.seller)
        PortfolioItem.objects.create(title="Case", author=self.seller.user, is_published=True)
        BlogPost.objects.create(title="Post", content_markdown="x", author=self.seller.user, published=True)
        self.bob = make_seller("bob")
        Service.objects.create(title="Other", seller_profile=self.bob)

    def test_service_carries_slug_only_while_public(self):
        row = self.client.get(f"/public/services/{self.service.slug}/").json()
        self.assertEqual(row["seller"]["slug"], "alice-seller")
        SellerProfile.objects.filter(pk=self.seller.pk).update(is_public=False)
        row = self.client.get(f"/public/services/{self.service.slug}/").json()
        self.assertIsNone(row["seller"]["slug"])

    def test_seller_filter_on_public_lists(self):
        services = self.client.get("/public/services/", {"seller": "alice-seller"}).json()
        self.assertEqual([s["title"] for s in services], ["Scraping"])
        portfolio = self.client.get("/public/portfolio/", {"seller": "alice-seller"}).json()
        self.assertEqual([p["author_seller_slug"] for p in portfolio], ["alice-seller"])
        blog = self.client.get("/public/blog/", {"seller": "alice-seller"}).json()
        self.assertEqual(len(blog), 1)

    def test_seller_filter_returns_nothing_for_hidden_profiles(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(hidden_by_staff=True)
        self.assertEqual(self.client.get("/public/services/", {"seller": "alice-seller"}).json(), [])
        self.assertEqual(self.client.get("/public/portfolio/", {"seller": "alice-seller"}).json(), [])


class ServiceRatingRegressionTests(SellerTestBase):
    def test_service_rating_is_its_own_not_the_sellers(self):
        SellerProfile.objects.filter(pk=self.seller.pk).update(rating=4.9, reviews_count=50)
        self.seller.refresh_from_db()
        service = Service.objects.create(title="Mine", seller_profile=self.seller)
        service.refresh_from_db()
        self.assertEqual((service.rating, service.reviews_count), (0, 0))

    def test_service_review_save_recomputes_without_crashing(self):
        service = Service.objects.create(title="Mine", seller_profile=self.seller)
        ServiceReview.objects.create(service=service, client_name="X", text="ok", rating=4)
        service.refresh_from_db()
        self.assertEqual((service.rating, service.reviews_count), (4.0, 1))
