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
