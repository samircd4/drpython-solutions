"""Demo mode: 1-click demo login, demo-account guards and the seed_demo_data command."""

import secrets
import tempfile
from io import StringIO
from unittest import mock

from django.core.cache import cache
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.cms.models import BlogPost, PortfolioItem
from apps.projects.models import Project
from apps.services.models import Service
from apps.users.models import ClientProfile, CustomUser, SellerProfile

STRONG = "Aa1!" + secrets.token_urlsafe(12)


def demo_user(username, **extra):
    user = CustomUser.objects.create_user(username, f"{username}@drpythonsolutions.com", None, is_demo=True, **extra)
    return user


class DemoLoginTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = demo_user("demo-admin", is_staff=True)
        self.client_user = demo_user("demo-client")
        ClientProfile.objects.create(user=self.client_user, company_name="Northwind Outdoor Co.")
        self.seller = demo_user("demo-seller")
        SellerProfile.objects.create(user=self.seller, display_name="Daniel Okafor")

    @override_settings(ENABLE_DEMO_LOGIN=False)
    def test_disabled_returns_404(self):
        res = self.client.post("/auth/demo-login/", {"role": "admin"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertNotIn("access", res.data)

    @override_settings(ENABLE_DEMO_LOGIN=True)
    def test_each_role_signs_in_as_its_demo_account(self):
        for role, user, active in (("admin", self.admin, None), ("client", self.client_user, "buyer"),
                                   ("seller", self.seller, "seller")):
            res = self.client.post("/auth/demo-login/", {"role": role}, format="json")
            self.assertEqual(res.status_code, status.HTTP_200_OK, role)
            self.assertIn("access", res.data)
            self.assertIn("refresh", res.data)
            self.assertEqual(res.data["user"]["username"], user.username)
            if active:
                user.refresh_from_db()
                self.assertEqual(user.active_role, active)

    @override_settings(ENABLE_DEMO_LOGIN=True)
    def test_demo_accounts_are_not_asked_to_set_a_password(self):
        res = self.client.post("/auth/demo-login/", {"role": "client"}, format="json")
        self.assertTrue(res.data["user"]["has_usable_password"])

    @override_settings(ENABLE_DEMO_LOGIN=True)
    def test_unknown_role_is_rejected(self):
        for role in ("superuser", "", None, ["admin"]):
            res = self.client.post("/auth/demo-login/", {"role": role}, format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, role)

    @override_settings(ENABLE_DEMO_LOGIN=True)
    def test_never_signs_in_a_real_account_with_a_demo_username(self):
        self.admin.delete()
        CustomUser.objects.create_user("demo-admin", "someone@example.com", STRONG, is_staff=True)  # not is_demo
        res = self.client.post("/auth/demo-login/", {"role": "admin"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)


class DemoGuardTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = demo_user("demo-admin", is_staff=True)
        self.demo_client = demo_user("demo-client")
        ClientProfile.objects.create(user=self.demo_client, company_name="Northwind Outdoor Co.")

    def test_demo_admin_can_read_admin_pages(self):
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self._token(self.admin)}")
        res = self.client.get("/admin/clients/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_demo_admin_cannot_write(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self._token(self.admin)}")
        profile = self.demo_client.client_profile
        for method, url in (("post", "/admin/clients/"), ("patch", f"/admin/clients/{profile.pk}/"),
                            ("post", "/auth/change-password/"), ("post", "/auth/switch-role/")):
            res = getattr(self.client, method)(url, {"company_name": "Changed"}, format="json")
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN, url)
            self.assertIn("read-only", res.json()["detail"])
        profile.refresh_from_db()
        self.assertEqual(profile.company_name, "Northwind Outdoor Co.")

    def test_demo_admin_cookie_session_is_also_read_only(self):
        self.client.cookies["admin_session"] = self._token(self.admin)
        res = self.client.post("/admin/clients/", {}, format="json")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_demo_admin_can_sign_out(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self._token(self.admin)}")
        res = self.client.post("/auth/logout/", {}, format="json")
        self.assertNotEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_demo_client_cannot_change_account_or_pay(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self._token(self.demo_client)}")
        for method, url in (("post", "/auth/change-password/"), ("patch", "/auth/me/"),
                            ("post", "/auth/otp/generate/"), ("post", "/auth/sessions/revoke-all/"),
                            ("post", "/client/projects/PRJ-001/invoices/1/checkout/")):
            res = getattr(self.client, method)(url, {"email": "x@example.com"}, format="json")
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN, url)

    def test_demo_client_can_still_use_the_dashboard(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self._token(self.demo_client)}")
        res = self.client.post("/auth/switch-role/", {"role": "buyer"}, format="json")
        self.assertNotEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_real_users_are_not_affected(self):
        real = CustomUser.objects.create_user("realclient", "real@example.com", STRONG)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self._token(real)}")
        res = self.client.patch("/auth/me/", {"first_name": "Real"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    @staticmethod
    def _token(user):
        from rest_framework_simplejwt.tokens import AccessToken

        return str(AccessToken.for_user(user))


class EmailLoginTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = CustomUser.objects.create_user("emma.t", "Emma@Example.com", STRONG)

    def test_sign_in_with_email(self):
        res = self.client.post("/auth/token/", {"username": "emma@example.com", "password": STRONG}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["user"]["username"], "emma.t")

    def test_sign_in_with_username_still_works(self):
        res = self.client.post("/auth/token/", {"username": "emma.t", "password": STRONG}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_wrong_password_with_email(self):
        res = self.client.post("/auth/token/", {"username": "emma@example.com", "password": "nope"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)


def _fake_cover(kind, key, *args, **kwargs):
    return f"demo/covers/{kind}/{key}.png"


def _fake_avatar(username, *args, **kwargs):
    return f"demo/avatars/{username}.png"


@override_settings(DEBUG=False, ENABLE_DEMO_DATA=True, MEDIA_ROOT=tempfile.mkdtemp())
@mock.patch("apps.users.management.commands._demo_media.avatar", _fake_avatar)
@mock.patch("apps.users.management.commands._demo_media.cover", _fake_cover)
class SeedDemoDataTests(TestCase):
    def run_seed(self, *args):
        out = StringIO()
        call_command("seed_demo_data", *args, stdout=out, stderr=StringIO())
        return out.getvalue()

    def counts(self):
        demo = CustomUser.objects.filter(is_demo=True)
        return {
            "users": demo.count(),
            "staff": demo.filter(is_staff=True).count(),
            "services": Service.objects.filter(seller_user__is_demo=True).count(),
            "cases": PortfolioItem.objects.filter(author__is_demo=True).count(),
            "posts": BlogPost.objects.filter(author__is_demo=True).count(),
            "projects": Project.objects.filter(assigned_to__is_demo=True).count(),
            "active": Project.objects.filter(assigned_to__is_demo=True, status="active").count(),
        }

    def test_reset_rebuilds_the_same_baseline_and_leaves_real_data_alone(self):
        real_seller = CustomUser.objects.create_user("real.seller", "real.seller@example.com", STRONG)
        real_profile = SellerProfile.objects.create(user=real_seller, display_name="Real Seller")
        real_service = Service.objects.create(title="A real service", seller_profile=real_profile)
        real_client = ClientProfile.objects.create(
            user=CustomUser.objects.create_user("real.client", "real.client@example.com", STRONG))
        real_project = Project.objects.create(client=real_client, assigned_to=real_seller, title="Real project")

        self.run_seed("--reset")
        first = self.counts()
        self.assertEqual(first["users"], 41)
        self.assertEqual(first["staff"], 1)
        self.assertTrue(80 <= first["services"] <= 100, first)
        self.assertGreaterEqual(first["cases"], 60)
        self.assertGreaterEqual(first["posts"], 60)
        self.assertGreater(first["active"], 0)

        # A visitor deletes things and changes a demo account between resets.
        Service.objects.filter(seller_user__username="demo-seller").delete()
        CustomUser.objects.filter(username="demo-client").update(first_name="Hacked")
        demo_client_pk = CustomUser.objects.get(username="demo-client").pk

        self.run_seed("--reset")
        self.assertEqual(self.counts(), first)
        demo_client = CustomUser.objects.get(username="demo-client")
        self.assertEqual(demo_client.pk, demo_client_pk)  # sessions survive the reset
        self.assertEqual(demo_client.first_name, "Emma")
        self.assertFalse(demo_client.has_usable_password())

        self.assertTrue(Service.objects.filter(pk=real_service.pk).exists())
        self.assertTrue(Project.objects.filter(pk=real_project.pk).exists())
        self.assertFalse(CustomUser.objects.get(pk=real_seller.pk).is_demo)

    def test_purge_removes_only_demo_data(self):
        real = CustomUser.objects.create_user("real.user", "real.user@example.com", STRONG)
        self.run_seed("--reset")
        self.run_seed("--purge")
        self.assertEqual(self.counts()["users"], 0)
        self.assertEqual(Service.objects.filter(seller_user__isnull=True, seller_profile__isnull=True).count(), 0)
        self.assertTrue(CustomUser.objects.filter(pk=real.pk).exists())

    def test_refuses_to_take_over_a_real_account(self):
        CustomUser.objects.create_user("demo-admin", "boss@example.com", STRONG, is_staff=True)
        with self.assertRaises(CommandError):
            self.run_seed("--reset")
        self.assertFalse(CustomUser.objects.filter(is_demo=True).exists())

    @override_settings(ENABLE_HOURLY_DEMO_RESET=False)
    def test_scheduled_run_is_a_no_op_when_the_flag_is_off(self):
        out = self.run_seed("--reset", "--scheduled")
        self.assertIn("disabled", out)
        self.assertFalse(CustomUser.objects.filter(is_demo=True).exists())

    @override_settings(ENABLE_DEMO_DATA=False)
    def test_refuses_to_run_in_production_without_the_flag(self):
        with self.assertRaises(CommandError):
            self.run_seed("--reset")
