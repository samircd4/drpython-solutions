from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient
from apps.cms.models import PortfolioItem, BlogPost, BlogComment, TechTag
from apps.users.models import CustomUser


class PublicCMSTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = CustomUser.objects.create_user(
            username="cmsuser",
            email="cms@drpython.com",
            password="cmspassword"
        )
        self.tag = TechTag.objects.create(name="Python")
        
        self.portfolio_item = PortfolioItem.objects.create(
            title="E-commerce Scraper Platform",
            slug="ecommerce-scraper-platform",
            category="web_scraping",
            description="Scalable scraper solution",
            impact_metric="10M+ rows/day",
            is_published=True
        )
        self.portfolio_item.tags.add(self.tag)

        self.blog_post = BlogPost.objects.create(
            title="High Velocity Async Scraping",
            slug="high-velocity-async-scraping",
            content_markdown="## Deep dive into Playwright and Scrapy concurrency.",
            author=self.user,
            published=True
        )
        self.blog_post.tags.add(self.tag)

    def test_portfolio_detail_by_slug_and_id(self):
        # 1. Fetch by Slug
        url_slug = reverse("public_portfolio_detail", kwargs={"identifier": self.portfolio_item.slug})
        res_slug = self.client.get(url_slug)
        self.assertEqual(res_slug.status_code, status.HTTP_200_OK)
        self.assertEqual(res_slug.data["id"], self.portfolio_item.id)

        # 2. Fetch by Custom ID (PF-001)
        url_id = reverse("public_portfolio_detail", kwargs={"identifier": self.portfolio_item.id})
        res_id = self.client.get(url_id)
        self.assertEqual(res_id.status_code, status.HTTP_200_OK)
        self.assertEqual(res_id.data["slug"], self.portfolio_item.slug)

    def test_blog_detail_by_slug_and_id(self):
        # 1. Fetch by Slug
        url_slug = reverse("public_blog_detail", kwargs={"identifier": self.blog_post.slug})
        res_slug = self.client.get(url_slug)
        self.assertEqual(res_slug.status_code, status.HTTP_200_OK)
        self.assertEqual(res_slug.data["id"], self.blog_post.id)
        self.assertEqual(res_slug.data["views_count"], 1)  # Incremented views

        # 2. Fetch by Custom ID (BLG-001)
        url_id = reverse("public_blog_detail", kwargs={"identifier": self.blog_post.id})
        res_id = self.client.get(url_id)
        self.assertEqual(res_id.status_code, status.HTTP_200_OK)
        self.assertEqual(res_id.data["slug"], self.blog_post.slug)

    def test_blog_like_endpoint(self):
        url_like = reverse("public_blog_like", kwargs={"identifier": self.blog_post.slug})
        res_like = self.client.post(url_like, {"action": "like"}, format="json")
        self.assertEqual(res_like.status_code, status.HTTP_200_OK)
        self.assertEqual(res_like.data["likes_count"], 1)

    def test_blog_comments_endpoint(self):
        url_comments = reverse("public_blog_comments", kwargs={"identifier": self.blog_post.slug})
        
        # 1. Post a new comment
        comment_payload = {
            "author_name": "Senior Dev",
            "author_email": "dev@company.com",
            "content": "Great explanation on asyncio tasks!"
        }
        res_post = self.client.post(url_comments, comment_payload, format="json")
        self.assertEqual(res_post.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_post.data["author_name"], "Senior Dev")

        # 2. Get comments list
        res_get = self.client.get(url_comments)
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_get.data), 1)
        self.assertEqual(res_get.data[0]["author_name"], "Senior Dev")


class SeedCommandGuardTests(TestCase):
    """`seed` makes accounts with well-known passwords: it must never run in production."""

    def test_refuses_when_debug_is_off(self):
        from django.core.management import call_command
        from django.core.management.base import CommandError
        from django.test import override_settings

        with override_settings(DEBUG=False):
            with self.assertRaises(CommandError):
                call_command("seed")
        self.assertFalse(CustomUser.objects.filter(username="admin").exists())


# ─── Admin CMS: images, galleries, comment moderation, tags ─────────────────────

import io
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image

from apps.cms import services as cms_services
from apps.users.models import ClientProfile, SellerProfile

TEMP_MEDIA = tempfile.mkdtemp(prefix="cms-tests-")


def png_upload(name="pic.png", size=(4, 4)):
    buf = io.BytesIO()
    Image.new("RGB", size, "teal").save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


class CmsAdminBase(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.staff = CustomUser.objects.create_user(username="staff", email="s@x.com", password="pw-12345678", is_staff=True)
        self.buyer = CustomUser.objects.create_user(username="buyer", email="b@x.com", password="pw-12345678")
        ClientProfile.objects.create(user=self.buyer)
        self.seller = CustomUser.objects.create_user(username="seller", email="sl@x.com", password="pw-12345678")
        SellerProfile.objects.create(user=self.seller)
        self.post = BlogPost.objects.create(title="Post", slug="post", content_markdown="x", author=self.staff, published=True)

    def as_staff(self):
        self.api.force_authenticate(self.staff)


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class CmsImageUploadTests(CmsAdminBase):
    url = "/admin/cms/upload-image/"

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def test_staff_uploads_png_under_cms_with_generated_name(self):
        self.as_staff()
        res = self.api.post(self.url, {"file": png_upload("../../evil name.png")}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertRegex(res.data["url"], r"/media/cms/\d{4}/\d{2}/[0-9a-f]{32}\.png$")
        self.assertTrue(res.data["image_url"].startswith("http"))
        self.assertNotIn("evil", res.data["url"])

    def test_rejects_non_image_with_image_name(self):
        self.as_staff()
        fake = SimpleUploadedFile("x.png", b"<svg onload=alert(1)>", content_type="image/png")
        res = self.api.post(self.url, {"file": fake}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_rejects_files_over_limit(self):
        self.as_staff()
        big = SimpleUploadedFile("big.png", b"0" * (cms_services.MAX_IMAGE_BYTES + 1), content_type="image/png")
        res = self.api.post(self.url, {"file": big}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("5 MB", str(res.data))

    def test_rejects_missing_file(self):
        self.as_staff()
        res = self.api.post(self.url, {}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_non_staff_cannot_upload(self):
        res = self.api.post(self.url, {"file": png_upload()}, format="multipart")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        for user in (self.buyer, self.seller):
            self.api.force_authenticate(user)
            res = self.api.post(self.url, {"file": png_upload()}, format="multipart")
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)


class CmsGalleryTests(CmsAdminBase):
    def test_blog_gallery_and_cover_url_round_trip_in_order(self):
        self.as_staff()
        urls = ["https://cdn.example.com/b.png", "https://cdn.example.com/a.png"]
        res = self.api.patch(
            f"/admin/cms/blog/{self.post.id}/",
            {"gallery": urls, "cover_image_url": "https://cdn.example.com/cover.png"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        public = self.client.get(f"/public/blog/{self.post.slug}/")
        self.assertEqual(public.data["gallery"], urls)
        self.assertEqual(public.data["cover_url"], "https://cdn.example.com/cover.png")

    def test_portfolio_gallery_on_create(self):
        self.as_staff()
        res = self.api.post(
            "/admin/cms/portfolio/",
            {"title": "Case", "content_markdown": "x", "gallery": ["https://cdn.example.com/1.png"]},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        item = PortfolioItem.objects.get(title="Case")
        self.assertEqual(item.gallery, ["https://cdn.example.com/1.png"])

    def test_gallery_limits_and_url_check(self):
        self.as_staff()
        too_many = [f"https://cdn.example.com/{i}.png" for i in range(cms_services.MAX_GALLERY_IMAGES + 1)]
        res = self.api.patch(f"/admin/cms/blog/{self.post.id}/", {"gallery": too_many}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        res = self.api.patch(f"/admin/cms/blog/{self.post.id}/", {"gallery": ["javascript:alert(1)"]}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class CmsCommentModerationTests(CmsAdminBase):
    def setUp(self):
        super().setUp()
        self.comment = BlogComment.objects.create(post=self.post, author_name="Ann", author_email="ann@x.com", content="Spam?")
        self.reply = BlogComment.objects.create(post=self.post, parent=self.comment, author_name="Bob", content="Reply")

    def test_staff_lists_hides_and_deletes(self):
        self.as_staff()
        res = self.api.get(f"/admin/cms/blog/{self.post.id}/comments/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual({c["id"] for c in res.data}, {self.comment.id, self.reply.id})

        res = self.api.patch(f"/admin/cms/comments/{self.comment.id}/", {"is_approved": False}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(res.data["is_approved"])
        public = self.client.get(f"/public/blog/{self.post.slug}/comments/")
        self.assertEqual(public.data, [])

        listing = self.api.get("/admin/cms/blog/")
        row = next(p for p in listing.data if p["id"] == self.post.id)
        self.assertEqual((row["comments_total"], row["comments_hidden"]), (2, 1))

        res = self.api.delete(f"/admin/cms/comments/{self.comment.id}/")
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(BlogComment.objects.filter(post=self.post).exists())  # reply cascades

    def test_moderation_only_changes_is_approved(self):
        self.as_staff()
        self.api.patch(f"/admin/cms/comments/{self.comment.id}/", {"content": "edited", "is_approved": False}, format="json")
        self.comment.refresh_from_db()
        self.assertEqual(self.comment.content, "Spam?")
        self.assertFalse(self.comment.is_approved)

    def test_non_staff_cannot_moderate(self):
        for user in (None, self.buyer, self.seller):
            self.api.force_authenticate(user)
            self.assertIn(self.api.get(f"/admin/cms/blog/{self.post.id}/comments/").status_code, (401, 403))
            self.assertIn(
                self.api.patch(f"/admin/cms/comments/{self.comment.id}/", {"is_approved": False}, format="json").status_code,
                (401, 403),
            )
            self.assertIn(self.api.delete(f"/admin/cms/comments/{self.comment.id}/").status_code, (401, 403))
        self.comment.refresh_from_db()
        self.assertTrue(self.comment.is_approved)


class CmsTagManagementTests(CmsAdminBase):
    def setUp(self):
        super().setUp()
        self.py = TechTag.objects.create(name="Python")
        self.py2 = TechTag.objects.create(name="python3")
        self.item = PortfolioItem.objects.create(title="Item", content_markdown="x")
        self.item.tags.add(self.py2)
        self.post.tags.add(self.py, self.py2)

    def test_list_has_usage_counts(self):
        self.as_staff()
        res = self.api.get("/admin/cms/tags/")
        counts = {t["name"]: (t["portfolio_count"], t["blog_count"]) for t in res.data}
        self.assertEqual(counts["python3"], (1, 1))
        self.assertEqual(counts["Python"], (0, 1))

    def test_merge_moves_relations_and_deletes_source(self):
        self.as_staff()
        res = self.api.post(f"/admin/cms/tags/{self.py2.id}/merge/", {"into": self.py.id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertFalse(TechTag.objects.filter(pk=self.py2.pk).exists())
        self.assertEqual(list(self.item.tags.values_list("name", flat=True)), ["Python"])
        self.assertEqual(list(self.post.tags.values_list("name", flat=True)), ["Python"])
        self.assertEqual((res.data["portfolio_count"], res.data["blog_count"]), (1, 1))

    def test_merge_into_itself_is_refused(self):
        self.as_staff()
        res = self.api.post(f"/admin/cms/tags/{self.py.id}/merge/", {"into": self.py.id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_rename_refuses_case_insensitive_duplicate(self):
        self.as_staff()
        res = self.api.patch(f"/admin/cms/tags/{self.py2.id}/", {"name": "PYTHON"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        res = self.api.patch(f"/admin/cms/tags/{self.py2.id}/", {"name": "Python 3"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_non_staff_cannot_merge_or_delete(self):
        for user in (self.buyer, self.seller):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.post(f"/admin/cms/tags/{self.py2.id}/merge/", {"into": self.py.id}, format="json").status_code, 403)
            self.assertEqual(self.api.delete(f"/admin/cms/tags/{self.py2.id}/").status_code, 403)
        self.assertTrue(TechTag.objects.filter(pk=self.py2.pk).exists())


class SellerBlogTagTests(CmsAdminBase):
    """Sellers tag their own posts by name; unknown names become tags (resolve_tag_names)."""

    def setUp(self):
        super().setUp()
        self.django = TechTag.objects.create(name="Django")
        self.api.force_authenticate(self.seller)

    def create(self, **extra):
        data = {"title": "Seller post", "content_markdown": "Body", "published": False, **extra}
        return self.api.post("/seller/blog/", data, format="json")

    def names(self, post_id):
        return list(BlogPost.objects.get(pk=post_id).tags.order_by("name").values_list("name", flat=True))

    def test_create_reuses_existing_tags_and_creates_new_ones(self):
        res = self.create(tags=["django", "Web  Scraping", "web scraping", " "])
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertEqual(self.names(res.data["id"]), ["Django", "Web Scraping"])
        self.assertEqual(TechTag.objects.count(), 2)
        # The response is the read shape, with tag objects.
        self.assertEqual(sorted(t["name"] for t in res.data["tags"]), ["Django", "Web Scraping"])
        self.assertEqual(BlogPost.objects.get(pk=res.data["id"]).author, self.seller)

    def test_patch_replaces_tags_and_omitting_them_keeps_them(self):
        post_id = self.create(tags=["Django"]).data["id"]
        res = self.api.patch(f"/seller/blog/{post_id}/", {"tags": ["Celery"]}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(self.names(post_id), ["Celery"])
        res = self.api.patch(f"/seller/blog/{post_id}/", {"title": "Renamed"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(self.names(post_id), ["Celery"])

    def test_too_many_or_too_long_tags_are_refused(self):
        before = TechTag.objects.count()
        self.assertEqual(self.create(tags=[f"t{i}" for i in range(11)]).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.create(tags=["x" * 51]).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(TechTag.objects.count(), before)
        self.assertFalse(BlogPost.objects.filter(author=self.seller).exists())

    def test_seller_cannot_retag_someone_elses_post(self):
        res = self.api.patch(f"/seller/blog/{self.post.id}/", {"tags": ["Hijack"]}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(TechTag.objects.filter(name="Hijack").exists())

    def test_non_sellers_cannot_post(self):
        for user in (None, self.buyer):
            self.api.force_authenticate(user)
            self.assertIn(self.create(tags=["Spam"]).status_code, (401, 403))
        self.assertFalse(TechTag.objects.filter(name="Spam").exists())

    def test_tag_list_is_for_sellers_and_staff_only(self):
        res = self.api.get("/seller/tags/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual([t["name"] for t in res.data], ["Django"])
        self.api.force_authenticate(self.staff)
        self.assertEqual(self.api.get("/seller/tags/").status_code, status.HTTP_200_OK)
        for user in (None, self.buyer):
            self.api.force_authenticate(user)
            self.assertIn(self.api.get("/seller/tags/").status_code, (401, 403))

    def test_tag_list_is_read_only(self):
        self.assertEqual(self.api.post("/seller/tags/", {"name": "New"}, format="json").status_code, 405)


class PublicCMSUpdatedAtTests(TestCase):
    """The sitemap reads updated_at from the public lists for <lastmod>."""

    def setUp(self):
        self.client = APIClient()
        self.user = CustomUser.objects.create_user(username="seo", email="seo@x.com", password="pw-12345678")
        self.item = PortfolioItem.objects.create(title="Live Item", slug="live-item", description="d", is_published=True)
        PortfolioItem.objects.create(title="Hidden Item", slug="hidden-item", description="d", is_published=False)
        self.post = BlogPost.objects.create(
            title="Live Post", slug="live-post", content_markdown="x", author=self.user, published=True
        )
        BlogPost.objects.create(title="Draft", slug="draft", content_markdown="x", author=self.user, published=False)

    def test_portfolio_list_exposes_updated_at_and_only_published(self):
        res = self.client.get(reverse("public_portfolio_list"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual([row["slug"] for row in res.data], ["live-item"])
        self.assertIsNotNone(res.data[0]["updated_at"])

    def test_blog_list_exposes_updated_at_and_only_published(self):
        res = self.client.get(reverse("public_blog_list"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual([row["slug"] for row in res.data], ["live-post"])
        self.assertIsNotNone(res.data[0]["updated_at"])

    def test_edit_bumps_updated_at_but_views_and_likes_do_not(self):
        before = BlogPost.objects.get(pk=self.post.pk).updated_at
        self.client.get(reverse("public_blog_detail", kwargs={"identifier": self.post.slug}))
        self.client.post(reverse("public_blog_like", kwargs={"identifier": self.post.slug}))
        self.assertEqual(BlogPost.objects.get(pk=self.post.pk).updated_at, before)

        self.post.title = "Live Post, edited"
        self.post.save()
        self.assertGreater(BlogPost.objects.get(pk=self.post.pk).updated_at, before)

    def test_updated_at_is_read_only(self):
        from apps.cms.serializers import BlogPostSerializer, PortfolioItemSerializer
        self.assertIn("updated_at", BlogPostSerializer.Meta.read_only_fields)
        self.assertIn("updated_at", PortfolioItemSerializer.Meta.read_only_fields)


class PublicCommentPrivacyTests(CmsAdminBase):
    """R20: the public comment shape never carries a commenter's email."""

    def setUp(self):
        super().setUp()
        top = BlogComment.objects.create(post=self.post, author_name="Ann", author_email="ann@x.com", content="Hi")
        BlogComment.objects.create(post=self.post, parent=top, author_name="Bob", author_email="bob@x.com", content="Re")
        self.url = f"/public/blog/{self.post.slug}/comments/"

    def test_list_hides_emails_on_comments_and_replies(self):
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertNotIn("ann@x.com", res.content.decode())
        self.assertNotIn("bob@x.com", res.content.decode())
        self.assertNotIn("author_email", res.json()[0])
        self.assertNotIn("author_email", res.json()[0]["replies"][0])

    def test_post_still_stores_the_email_but_does_not_echo_it(self):
        res = self.client.post(self.url, {"author_name": "Cy", "author_email": "cy@x.com", "content": "Nice"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertNotIn("author_email", res.json())
        self.assertEqual(BlogComment.objects.get(author_name="Cy").author_email, "cy@x.com")

    def test_staff_moderation_still_sees_emails(self):
        self.as_staff()
        res = self.api.get(f"/admin/cms/blog/{self.post.id}/comments/")
        self.assertIn("ann@x.com", res.content.decode())


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class CommentAvatarSpoofTests(CmsAdminBase):
    """R22: a comment shows a member's avatar only when that member posted it while signed in."""

    def setUp(self):
        super().setUp()
        self.buyer.avatar = png_upload("buyer.png")
        self.buyer.save()
        self.url = f"/public/blog/{self.post.slug}/comments/"

    def _avatar_of(self, name):
        rows = self.client.get(self.url).json()
        return next(r["author_avatar_url"] for r in rows if r["author_name"] == name)

    def test_typing_a_members_email_does_not_borrow_their_avatar(self):
        res = self.client.post(self.url, {"author_name": "Mallory", "author_email": "b@x.com", "content": "Hi"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertIsNone(BlogComment.objects.get(author_name="Mallory").author)
        self.assertNotIn("buyer", self._avatar_of("Mallory"))

    def test_signed_in_member_gets_their_own_avatar(self):
        self.api.force_authenticate(self.buyer)
        res = self.api.post(self.url, {"author_name": "Buyer", "content": "Hi"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(BlogComment.objects.get(author_name="Buyer").author, self.buyer)
        self.assertIn("buyer", self._avatar_of("Buyer"))

    def test_author_cannot_be_set_from_the_payload(self):
        res = self.client.post(
            self.url, {"author_name": "Eve", "content": "Hi", "author": self.buyer.pk}, format="json"
        )
        self.assertEqual(res.status_code, 201)
        self.assertIsNone(BlogComment.objects.get(author_name="Eve").author)

    def test_placeholder_avatar_encodes_the_name(self):
        BlogComment.objects.create(post=self.post, author_name="A&B=C D", content="x")
        self.assertIn("name=A%26B%3DC%20D&", self._avatar_of("A&B=C D"))


class CmsAdminAuthorTests(CmsAdminBase):
    """The admin Content tables show who wrote each entry (phase 9c)."""

    def test_blog_and_portfolio_rows_name_the_author(self):
        self.seller.first_name, self.seller.last_name = "Sam", "Seller"
        self.seller.save()
        BlogPost.objects.create(title="By seller", slug="by-seller", content_markdown="x", author=self.seller)
        PortfolioItem.objects.create(title="Case", slug="case", author=self.seller)
        self.as_staff()
        blog = {r["slug"]: r for r in self.api.get("/admin/cms/blog/").data}
        self.assertEqual(blog["by-seller"]["author_full_name"], "Sam Seller")
        self.assertEqual(blog["by-seller"]["author_username"], "seller")
        self.assertEqual(blog["post"]["author_full_name"], "staff")
        case = next(r for r in self.api.get("/admin/cms/portfolio/").data if r["slug"] == "case")
        self.assertEqual(case["author_full_name"], "Sam Seller")
        self.assertEqual(case["author_username"], "seller")

    def test_non_staff_cannot_list(self):
        for user in (self.buyer, self.seller):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.get("/admin/cms/blog/").status_code, 403)
            self.assertEqual(self.api.get("/admin/cms/portfolio/").status_code, 403)
