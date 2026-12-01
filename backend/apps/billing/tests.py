"""Marketplace checkout tests: server-side prices (R2), guest accounts (R1), password set."""

import importlib
from types import SimpleNamespace
from unittest import mock

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.billing.models import Invoice, Payment
from apps.billing.services import amount_due_now_cents, resolve_tier_price
from apps.projects.models import Project
from apps.services.models import Service
from apps.users.models import ClientProfile

User = get_user_model()

FAKE_SESSION = SimpleNamespace(id="cs_test_123", url="https://checkout.stripe.test/cs_test_123")


@override_settings(STRIPE_SECRET_KEY="sk_test_dummy", FRONTEND_BASE_URL="http://frontend.test")
class MarketplaceCheckoutTests(TestCase):
    url = reverse("public_payment_session_create")

    def setUp(self):
        self.client = APIClient()
        self.service = Service.objects.create(
            id="SVC-T1",
            title="Web Scraper",
            slug="web-scraper",
            is_published=True,
            tiers={
                "basic": {"name": "Single Site", "price": 79},
                "standard": {"name": "Stealth", "price": 320},
                "broken": {"name": "Broken", "price": "abc"},
            },
        )
        patcher = mock.patch("apps.billing.services.stripe")
        self.stripe = patcher.start()
        self.addCleanup(patcher.stop)
        self.stripe.checkout.Session.create.return_value = FAKE_SESSION

    def post(self, **overrides):
        payload = {
            "service": self.service.slug,
            "tier": "standard",
            "name": "Ada Lovelace",
            "email": "ada@example.com",
            "requirements": "Scrape things",
            "deadline": "2027-01-15",
        }
        payload.update(overrides)
        return self.client.post(self.url, payload, format="json")

    def charged_cents(self):
        kwargs = self.stripe.checkout.Session.create.call_args.kwargs
        return kwargs["line_items"][0]["price_data"]["unit_amount"]

    # ── R2: server-side price ─────────────────────────────────────────────
    def test_client_price_is_ignored(self):
        res = self.post(price=1, service_title="Cheap", tier_title="Free")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        # $320 >= $100, so a 50% deposit of the server price is charged.
        self.assertEqual(self.charged_cents(), 16000)
        project = Project.objects.get()
        self.assertEqual(project.value, 320)
        self.assertEqual(project.title, "Web Scraper (Stealth)")
        self.assertEqual(Payment.objects.get().amount_cents, 16000)
        self.assertEqual(Invoice.objects.get().items.get().unit_amount_cents, 16000)

    def test_small_order_pays_in_full(self):
        res = self.post(tier="basic")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertEqual(self.charged_cents(), 7900)

    def test_service_by_id_works(self):
        res = self.post(service=self.service.id)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)

    def test_unknown_or_invalid_tier_rejected(self):
        for tier in ("gold", "", "broken"):
            res = self.post(tier=tier)
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, tier)
        self.assertFalse(Project.objects.exists())
        self.stripe.checkout.Session.create.assert_not_called()

    def test_unpublished_or_missing_service_404(self):
        self.service.is_published = False
        self.service.save()
        self.assertEqual(self.post().status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.post(service="nope").status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(User.objects.filter(email="ada@example.com").exists())

    def test_missing_service_400(self):
        self.assertEqual(self.post(service="").status_code, status.HTTP_400_BAD_REQUEST)

    def test_stripe_error_rolls_back(self):
        self.stripe.checkout.Session.create.side_effect = Exception("card declined setup")
        res = self.post()
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Project.objects.exists())
        self.assertFalse(User.objects.filter(email="ada@example.com").exists())

    @override_settings(STRIPE_SECRET_KEY="")
    def test_stripe_not_configured(self):
        self.assertEqual(self.post().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertFalse(Project.objects.exists())

    # ── R1: guest accounts ────────────────────────────────────────────────
    def test_guest_account_has_unusable_password(self):
        res = self.post()
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertIn("access", res.data)
        user = User.objects.get(email="ada@example.com")
        self.assertFalse(user.has_usable_password())
        self.assertFalse(user.check_password("clientpass"))
        self.assertTrue(self.client.login(username=user.username, password="clientpass") is False)
        self.assertEqual(Project.objects.get().client.user, user)

    def test_guest_with_existing_email_must_sign_in(self):
        victim = User.objects.create_user(username="victim", email="Ada@Example.com", password="S3cret-pass")
        res = self.post()
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        self.assertNotIn("access", res.data)
        self.assertFalse(Project.objects.exists())
        self.assertFalse(ClientProfile.objects.filter(user=victim).exists())

    def test_guest_requires_name_and_email(self):
        self.assertEqual(self.post(email="").status_code, status.HTTP_400_BAD_REQUEST)

    def test_authenticated_client_orders_for_self(self):
        user = User.objects.create_user(username="buyer", email="buyer@example.com", password="S3cret-pass")
        self.client.force_authenticate(user)
        res = self.post(email="someone-else@example.com")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertNotIn("access", res.data)
        self.assertEqual(Project.objects.get().client.user, user)
        self.assertFalse(User.objects.filter(email="someone-else@example.com").exists())


class TierPriceUnitTests(TestCase):
    def test_deposit_rule_in_cents(self):
        self.assertEqual(amount_due_now_cents(9999), 9999)
        self.assertEqual(amount_due_now_cents(10000), 5000)
        self.assertEqual(amount_due_now_cents(32001), 16000)

    def test_decimal_price_to_cents(self):
        service = Service(id="SVC-X", title="X", tiers={"basic": {"title": "B", "price": "19.99"}})
        tier = resolve_tier_price(service, "BASIC")
        self.assertEqual((tier.key, tier.title, tier.amount_cents), ("basic", "B", 1999))


class PasswordSetTests(TestCase):
    url = reverse("change_password")

    def setUp(self):
        self.client = APIClient()

    def test_guest_sets_first_password_without_old(self):
        user = User.objects.create_user(username="guest", email="g@example.com", password=None)
        self.client.force_authenticate(user)
        me = self.client.get(reverse("user_me"))
        self.assertFalse(me.data["has_usable_password"])
        res = self.client.post(self.url, {"new_password": "N3w-password!", "confirm_password": "N3w-password!"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        user.refresh_from_db()
        self.assertTrue(user.check_password("N3w-password!"))

    def test_old_password_still_required_for_normal_accounts(self):
        user = User.objects.create_user(username="normal", email="n@example.com", password="Old-pass-123")
        self.client.force_authenticate(user)
        res = self.client.post(self.url, {"new_password": "N3w-password!", "confirm_password": "N3w-password!"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        user.refresh_from_db()
        self.assertTrue(user.check_password("Old-pass-123"))

    def test_anonymous_cannot_change_password(self):
        res = self.client.post(self.url, {"new_password": "N3w-password!", "confirm_password": "N3w-password!"}, format="json")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))


class LockDefaultPasswordsMigrationTests(TestCase):
    def test_locks_clientpass_non_staff_only(self):
        guest = User.objects.create_user(username="old-guest", email="o@example.com", password="clientpass")
        staff = User.objects.create_user(username="agent", email="a@example.com", password="clientpass", is_staff=True)
        other = User.objects.create_user(username="other", email="x@example.com", password="Different-123")

        module = importlib.import_module("apps.users.migrations.0003_lock_guest_default_passwords")
        module.lock_default_passwords(django_apps, None)

        for u in (guest, staff, other):
            u.refresh_from_db()
        self.assertFalse(guest.has_usable_password())
        self.assertTrue(staff.check_password("clientpass"))
        self.assertTrue(other.check_password("Different-123"))
