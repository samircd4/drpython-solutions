"""Marketplace checkout tests: server-side prices (R2), sign-in only, seller and service linking, password set."""

import importlib
import secrets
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
from apps.users.models import ClientProfile, SellerProfile

User = get_user_model()

FAKE_SESSION = SimpleNamespace(id="cs_test_123", url="https://checkout.stripe.test/cs_test_123")


@override_settings(STRIPE_SECRET_KEY="sk_test_dummy", FRONTEND_BASE_URL="http://frontend.test")
class MarketplaceCheckoutTests(TestCase):
    url = reverse("public_payment_session_create")

    def setUp(self):
        self.client = APIClient()
        self.seller = User.objects.create_user(username="seller", email="seller@example.com", password=secrets.token_urlsafe(16))
        SellerProfile.objects.create(user=self.seller)
        self.buyer = User.objects.create_user(username="buyer", email="buyer@example.com", password=secrets.token_urlsafe(16))
        self.client.force_authenticate(self.buyer)
        self.service = Service.objects.create(
            seller_user=self.seller,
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
        payload = {"service": self.service.slug, "tier": "standard"}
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

    # ── Phase 9: signed-in buyers; the order is the seller's, waiting for approval ──
    def test_signed_out_buyers_are_refused(self):
        self.client.force_authenticate(None)
        res = self.post(name="Ada", email="ada@example.com")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.assertFalse(Project.objects.exists())
        self.assertFalse(User.objects.filter(email="ada@example.com").exists())

    def test_order_is_linked_to_the_service_and_its_seller(self):
        res = self.post()
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        project = Project.objects.get()
        self.assertEqual(res.data["project_id"], project.id)
        self.assertNotIn("access", res.data)
        self.assertEqual(project.client.user, self.buyer)
        self.assertEqual(project.service, self.service)
        self.assertEqual(project.assigned_to, self.seller)
        self.assertEqual(project.status, "needs_approval")
        self.assertEqual(project.description, "")
        success = self.stripe.checkout.Session.create.call_args.kwargs["success_url"]
        self.assertTrue(success.startswith(f"http://frontend.test/dashboard/projects/{project.id}?checkout=success"))

    def test_house_service_without_seller_waits_for_staff(self):
        Service.objects.filter(pk=self.service.pk).update(seller_user=None)
        self.assertEqual(self.post().status_code, status.HTTP_201_CREATED)
        self.assertEqual((Project.objects.get().assigned_to, Project.objects.get().status), (None, "needs_approval"))

    def test_seller_cannot_buy_their_own_service_and_staff_cannot_order(self):
        self.client.force_authenticate(self.seller)
        self.assertEqual(self.post().status_code, status.HTTP_400_BAD_REQUEST)
        staff = User.objects.create_user(username="staffer", email="s@example.com", password=secrets.token_urlsafe(16), is_staff=True)
        self.client.force_authenticate(staff)
        self.assertEqual(self.post().status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Project.objects.exists())

    def test_paying_tells_the_seller_to_approve(self):
        from apps.notifications.models import Notification

        self.post()
        invoice = Invoice.objects.get()
        invoice.status = Invoice.Status.PAID
        invoice.save()
        notice = Notification.objects.get(recipient=self.seller)
        self.assertEqual(notice.title, "New order awaiting your approval")
        self.assertEqual(notice.link, f"/dashboard/projects/{invoice.project_id}")
        # Paid: the seller now sees it.
        self.client.force_authenticate(self.seller)
        ids = {row["id"] for row in self.client.get("/seller/projects/").data}
        self.assertEqual(ids, {invoice.project_id})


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
        other_password = secrets.token_urlsafe(16)
        other = User.objects.create_user(username="other", email="x@example.com", password=other_password)

        module = importlib.import_module("apps.users.migrations.0003_lock_guest_default_passwords")
        module.lock_default_passwords(django_apps, None)

        for u in (guest, staff, other):
            u.refresh_from_db()
        self.assertFalse(guest.has_usable_password())
        self.assertTrue(staff.check_password("clientpass"))
        self.assertTrue(other.check_password(other_password))


class SellerBillingEditTests(TestCase):
    """R18: an assigned seller edits only the wording, budget, dates and lines of open documents."""

    def setUp(self):

        from apps.billing.models import InvoiceItem, Proposal

        def make(username, **extra):
            return User.objects.create_user(
                username=username, email=f"{username}@example.test", password=secrets.token_urlsafe(16), **extra
            )

        self.api = APIClient()
        self.seller = make("r18seller", user_role="seller")
        self.other_seller = make("r18other", user_role="seller")
        self.buyer = make("r18buyer")
        profile = ClientProfile.objects.create(user=self.buyer)
        self.project = Project.objects.create(client=profile, title="Scraper", value=1000, assigned_to=self.seller)
        self.other_project = Project.objects.create(client=profile, title="Other", value=500, assigned_to=self.other_seller)

        self.invoice = Invoice.objects.create(project=self.project, status="sent", number="INV-9001")
        InvoiceItem.objects.create(invoice=self.invoice, description="Build", quantity=1, unit_amount_cents=50_000)
        self.proposal = Proposal.objects.create(project=self.project, title="Plan", body_md="Scope", status="sent", amount_cents=100_000)
        self.api.force_authenticate(self.seller)

    def inv_url(self, invoice=None, project=None):
        invoice = invoice or self.invoice
        return reverse("seller_invoice_detail", kwargs={"id": (project or invoice.project).id, "pk": invoice.pk})

    def items_url(self, invoice=None, project=None):
        invoice = invoice or self.invoice
        return reverse("seller_invoice_item_list", kwargs={"project_id": (project or invoice.project).id, "invoice_id": invoice.pk})

    def prop_url(self, proposal=None):
        proposal = proposal or self.proposal
        return reverse("seller_proposal_detail", kwargs={"id": proposal.project_id, "pk": proposal.pk})

    # ── status and payment fields are never writable ──
    def test_seller_cannot_mark_an_invoice_paid(self):
        res = self.api.patch(
            self.inv_url(),
            {"status": "paid", "paid_at": "2026-01-01T00:00:00Z", "amount_total_cents": 1, "provider_id": "x",
             "project": self.other_project.id, "notes": "Thanks"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, "sent")
        self.assertIsNone(self.invoice.paid_at)
        self.assertEqual(self.invoice.amount_total_cents, 50_000)
        self.assertEqual(self.invoice.project_id, self.project.id)
        self.assertEqual(self.invoice.provider_id, "")
        self.assertEqual(self.invoice.notes, "Thanks")

    def test_seller_cannot_accept_their_own_proposal(self):
        res = self.api.patch(self.prop_url(), {"status": "accepted", "accepted_at": "2026-01-01T00:00:00Z", "title": "Plan v2", "amount_cents": 120_000}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, "sent")
        self.assertIsNone(self.proposal.accepted_at)
        self.assertEqual((self.proposal.title, self.proposal.amount_cents), ("Plan v2", 120_000))

    # ── closed documents are locked ──
    def test_answered_proposal_and_paid_invoice_are_locked(self):
        self.proposal.status = "accepted"
        self.proposal.save()
        self.assertEqual(self.api.patch(self.prop_url(), {"title": "x"}, format="json").status_code, status.HTTP_400_BAD_REQUEST)
        Invoice.objects.filter(pk=self.invoice.pk).update(status="paid")
        self.assertEqual(self.api.patch(self.inv_url(), {"notes": "x"}, format="json").status_code, status.HTTP_400_BAD_REQUEST)
        res = self.api.post(self.items_url(), {"description": "More", "quantity": 1, "unit_amount_cents": 100}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_total_cents, 50_000)

    def test_no_line_changes_while_a_checkout_is_open(self):
        Payment.objects.create(invoice=self.invoice, amount_cents=50_000, status="pending")
        res = self.api.post(self.items_url(), {"description": "More", "quantity": 1, "unit_amount_cents": 100}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_only_drafts_can_be_deleted(self):
        self.assertEqual(self.api.delete(self.inv_url()).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.api.delete(self.prop_url()).status_code, status.HTTP_400_BAD_REQUEST)
        draft = Invoice.objects.create(project=self.project, status="draft", number="INV-9002")
        self.assertEqual(self.api.delete(self.inv_url(draft)).status_code, status.HTTP_204_NO_CONTENT)

    # ── lines ──
    def test_adding_a_line_updates_the_total_in_cents(self):
        res = self.api.post(self.items_url(), {"description": "Revision", "quantity": 2, "unit_amount_cents": 15_050}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertEqual(res.data["amount_cents"], 30_100)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_total_cents, 80_100)

    def test_a_line_needs_a_description_and_price(self):
        res = self.api.post(self.items_url(), {"quantity": 1}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("description", res.data)
        self.assertIn("unit_amount_cents", res.data)

    # ── ownership: 404, never 500 ──
    def test_other_sellers_documents_are_not_found(self):
        foreign = Invoice.objects.create(project=self.other_project, status="draft", number="INV-9003")
        self.assertEqual(self.api.patch(self.inv_url(foreign), {"notes": "x"}, format="json").status_code, status.HTTP_404_NOT_FOUND)
        res = self.api.post(self.items_url(foreign), {"description": "x", "quantity": 1, "unit_amount_cents": 1}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        # The right invoice id under the wrong project id is also not found.
        res = self.api.post(self.items_url(project=self.other_project), {"description": "x", "quantity": 1, "unit_amount_cents": 1}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_buyers_and_anonymous_are_refused(self):
        self.api.force_authenticate(self.buyer)
        self.assertEqual(self.api.patch(self.inv_url(), {"notes": "x"}, format="json").status_code, status.HTTP_403_FORBIDDEN)
        self.api.force_authenticate(None)
        # SessionAuthentication is listed first on these views, so DRF answers 403 rather than 401.
        res = self.api.patch(self.inv_url(), {"notes": "x"}, format="json")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.notes, "")

    # ── send ──
    def test_sending_a_draft_invoice_stamps_issued_at(self):
        draft = Invoice.objects.create(project=self.project, status="draft", number="INV-9004")
        url = reverse("seller_invoice_send", kwargs={"id": self.project.id, "pk": draft.pk})
        self.assertEqual(self.api.post(url).status_code, status.HTTP_200_OK)
        draft.refresh_from_db()
        self.assertEqual(draft.status, "sent")
        self.assertIsNotNone(draft.issued_at)

    def test_sending_a_new_proposal_never_replaces_an_accepted_one(self):
        url = reverse("seller_proposal_create", kwargs={"id": self.project.id})
        res = self.api.post(url, {"title": "New", "body_md": "B", "amount": "200"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.proposal.refresh_from_db()
        self.assertEqual((self.proposal.title, self.proposal.amount_cents), ("New", 20_000))
        self.assertIsNotNone(self.proposal.sent_at)

        self.proposal.status = "accepted"
        self.proposal.save()
        res = self.api.post(url, {"title": "Sneaky", "body_md": "B", "amount": "1"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.proposal.refresh_from_db()
        self.assertEqual((self.proposal.status, self.proposal.title), ("accepted", "New"))


class ProposalAcceptInvoiceTests(TestCase):
    """Accepting a proposal with a budget creates a numbered draft invoice for that amount."""

    def test_the_follow_up_invoice_has_a_number(self):

        from apps.billing.models import Proposal

        buyer = User.objects.create_user(username="acceptbuyer", email="acceptbuyer@example.test", password=secrets.token_urlsafe(16))
        project = Project.objects.create(client=ClientProfile.objects.create(user=buyer), title="API", value=100)
        proposal = Proposal.objects.create(project=project, title="Plan", status="sent", amount_cents=180_000)
        api = APIClient()
        api.force_authenticate(buyer)
        url = reverse("client_proposal_respond", kwargs={"project_id": project.id, "pk": proposal.pk})
        res = api.post(url, {"action": "accept"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        invoice = Invoice.objects.get(project=project)
        self.assertRegex(invoice.number, r"^INV-\d{4}$")
        self.assertEqual((invoice.status, invoice.amount_total_cents), ("draft", 180_000))
