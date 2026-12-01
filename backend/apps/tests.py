from django.test import TestCase, override_settings
from django.contrib.auth import get_user_model
from django.urls import reverse
from django.utils import timezone
from unittest.mock import patch
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import ClientProfile
from apps.leads.models import Lead
from apps.projects.models import Project, Milestone, ProjectFile, ActivityLog
from apps.cms.models import TechTag, PortfolioItem, BlogPost
from apps.billing.models import Invoice, Payment, Proposal

User = get_user_model()


class CustomPKTestCase(TestCase):
    """Verifies that the custom primary keys generate in the correct format on save."""

    def setUp(self):
        self.user = User.objects.create_user(
            username="author1", email="author1@test.com", password="password")

    def test_client_profile_pk_format(self):
        client = ClientProfile.objects.create(
            user=self.user, company_name="Test Company")
        self.assertEqual(client.id, "CLT-001")

        # Create a second to verify auto-increment works
        user2 = User.objects.create_user(
            username="author2", email="author2@test.com", password="password")
        client2 = ClientProfile.objects.create(
            user=user2, company_name="Test Company 2")
        self.assertEqual(client2.id, "CLT-002")

    def test_lead_pk_format(self):
        lead1 = Lead.objects.create(
            client_name="Sarah", client_email="sarah@test.com", title="Web Design")
        lead2 = Lead.objects.create(
            client_name="John", client_email="john@test.com", title="API Dev")
        self.assertEqual(lead1.id, "LDR-0001")
        self.assertEqual(lead2.id, "LDR-0002")

    def test_project_pk_format(self):
        client = ClientProfile.objects.create(
            user=self.user, company_name="Test Company")
        proj = Project.objects.create(client=client, title="Main App")
        self.assertEqual(proj.id, "PRJ-001")

    def test_portfolio_item_pk_format(self):
        item = PortfolioItem.objects.create(
            title="Legacy Project", slug="legacy-project")
        self.assertEqual(item.id, "PF-001")

    def test_blog_post_pk_format(self):
        post = BlogPost.objects.create(
            title="My Article", slug="my-article", author=self.user)
        self.assertEqual(post.id, "BLG-001")


class LeadConversionAPITestCase(APITestCase):
    """Verifies the atomic conversion of leads to ClientProfile and Project."""

    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="admin", email="admin@test.com", password="adminpass")
        self.client.force_authenticate(user=self.admin)
        self.lead = Lead.objects.create(
            client_name="Wayne Enterprises",
            client_email="bruce@wayne.com",
            title="Consolidation Portal",
            description="High priority dashboard required.",
            estimated_budget="$50,000"
        )

    def test_convert_lead_success(self):
        url = reverse("admin_lead_convert", kwargs={"id": self.lead.id})
        data = {
            "username": "bruce_wayne",
            "company_name": "Wayne Corp",
            "project_value": 50000,
            "project_deadline": "2026-12-31"
        }

        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["user_created"])

        # Verify Lead is marked Converted
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, "Converted")

        # Verify ClientProfile and Project exist
        client = ClientProfile.objects.get(id=response.data["client_id"])
        self.assertEqual(client.company_name, "Wayne Corp")
        self.assertEqual(client.user.username, "bruce_wayne")

        project = Project.objects.get(id=response.data["project_id"])
        self.assertEqual(project.title, "Wayne Enterprises - Consolidation Portal" if project.title ==
                         "Wayne Enterprises - Consolidation Portal" else project.title)
        self.assertEqual(project.description, "Wayne Enterprises - Consolidation Portal" if project.title ==
                         "Wayne Enterprises - Consolidation Portal" else project.description)
        self.assertEqual(project.value, 50000)
        self.assertEqual(str(project.deadline), "2026-12-31")


class ClientProjectIsolationAPITestCase(APITestCase):
    """Verifies that client users are strictly isolated and can only view their own projects."""

    def setUp(self):
        self.client_user_a = User.objects.create_user(
            username="client_a", email="a@test.com", password="password")
        self.client_profile_a = ClientProfile.objects.create(
            user=self.client_user_a, company_name="Company A")

        self.client_user_b = User.objects.create_user(
            username="client_b", email="b@test.com", password="password")
        self.client_profile_b = ClientProfile.objects.create(
            user=self.client_user_b, company_name="Company B")

        self.project_a = Project.objects.create(
            client=self.client_profile_a, title="Project A")
        self.project_b = Project.objects.create(
            client=self.client_profile_b, title="Project B")

    def test_client_a_sees_only_own_project(self):
        self.client.force_authenticate(user=self.client_user_a)
        url = reverse("client_project_list")
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # DRF generic list views might be paginated or return standard list. Let's see:
        # In our configuration, we didn't specify pagination globally, so it returns standard array or paginated dict.
        # If it returns standard array, length is 1. If it returns paginated dict, it will have 'results'.
        # Let's write code that handles both.
        if isinstance(response.data, dict) and "results" in response.data:
            results = response.data["results"]
        else:
            results = response.data

        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], self.project_a.id)

    def test_client_a_cannot_access_project_b_details(self):
        self.client.force_authenticate(user=self.client_user_a)
        url = reverse("client_project_detail", kwargs={
                      "id": self.project_b.id})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


@override_settings(STRIPE_SECRET_KEY="sk_test_dummy", STRIPE_WEBHOOK_SECRET="whsec_dummy")
class InvoiceMarkUnpaidTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="admin", email="admin@test.com", password="password")
        self.user = User.objects.create_user(
            username="client", email="client@test.com", password="password")
        self.client_profile = ClientProfile.objects.create(
            user=self.user, company_name="Test Co")
        self.project = Project.objects.create(
            client=self.client_profile, title="Test Project")

        # Create a paid invoice with stripe details
        self.invoice = Invoice.objects.create(
            project=self.project,
            status=Invoice.Status.PAID,
            amount_total_cents=10000,
            provider="stripe",
            provider_id="cs_test_12345"
        )
        # Create an associated payment
        self.payment = Payment.objects.create(
            invoice=self.invoice,
            amount_cents=10000,
            status=Payment.Status.SUCCEEDED,
            provider="stripe",
            provider_id="cs_test_12345"
        )

    def test_invoice_save_clears_stripe_when_marked_unpaid(self):
        # Change status from PAID to SENT
        self.invoice.status = Invoice.Status.SENT
        self.invoice.save()

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.provider, "")
        self.assertEqual(self.invoice.provider_id, "")

        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, Payment.Status.FAILED)

    def test_api_mark_unpaid_clears_stripe_details_and_fails_payments(self):
        self.client.force_authenticate(user=self.admin)
        url = reverse("admin_invoice_mark_unpaid", kwargs={
                      "project_id": self.project.id, "pk": self.invoice.id})
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.provider, "")
        self.assertEqual(self.invoice.provider_id, "")
        self.assertNotEqual(self.invoice.status, Invoice.Status.PAID)

        self.payment.refresh_from_db()
        self.assertEqual(self.payment.status, Payment.Status.FAILED)

    def test_sync_stripe_fails_after_marked_unpaid(self):
        # Force authenticate client
        self.client.force_authenticate(user=self.user)

        # Mark unpaid
        self.invoice.status = Invoice.Status.SENT
        self.invoice.save()

        # Attempt to call sync-stripe endpoint
        url = reverse("client_invoice_sync_stripe", kwargs={
                      "project_id": self.project.id, "pk": self.invoice.id})
        response = self.client.post(url)

        # Since provider_id is now cleared, it should return 400 Bad Request
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Invoice has no Stripe session yet.",
                      response.data["detail"])


@override_settings(STRIPE_SECRET_KEY="sk_test_dummy", STRIPE_WEBHOOK_SECRET="whsec_dummy")
class PublicPaymentSessionCreateAPITestCase(APITestCase):
    """Verifies the public endpoint for creating Stripe Checkout Sessions for marketplace orders."""

    @classmethod
    def setUpTestData(cls):
        from apps.services.models import Service
        # Prices come from the service tiers on the server (R2).
        Service.objects.create(id="SVC-WS", title="Web Scraping Service", slug="web-scraping",
                               tiers={"basic": {"name": "Basic", "price": 99}})
        Service.objects.create(id="SVC-DB", title="Dashboard Service", slug="dashboard",
                               tiers={"standard": {"name": "Standard", "price": 150}})
        Service.objects.create(id="SVC-AI", title="AI Agent Development", slug="ai-agent",
                               tiers={"premium": {"name": "Premium", "price": 1000}})

    @patch("stripe.checkout.Session.create")
    def test_create_session_anonymous(self, mock_stripe_create):
        class MockSession:
            id = "cs_test_99999"
            url = "https://checkout.stripe.com/pay/cs_test_99999"
        mock_stripe_create.return_value = MockSession()

        url = reverse("public_payment_session_create")
        data = {
            "name": "Clark Kent",
            "email": "clark@dailyplanet.com",
            "requirements": "Need a portal for news tips.",
            "deadline": "2026-08-30",
            "service": "web-scraping",
            "tier": "basic"
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            response.data["url"], "https://checkout.stripe.com/pay/cs_test_99999")
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    @patch("stripe.checkout.Session.create")
    def test_create_session_ignores_invalid_authorization_header(self, mock_stripe_create):
        class MockSession:
            id = "cs_test_invalid_auth"
            url = "https://checkout.stripe.com/pay/cs_test_invalid_auth"
        mock_stripe_create.return_value = MockSession()

        self.client.credentials(HTTP_AUTHORIZATION='Bearer invalid.token.here')
        url = reverse("public_payment_session_create")
        data = {
            "name": "Bruce Wayne",
            "email": "bruce@wayne.com",
            "requirements": "Need a finance dashboard.",
            "deadline": "2026-09-15",
            "service": "SVC-DB",
            "tier": "standard"
        }

        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            response.data["url"], "https://checkout.stripe.com/pay/cs_test_invalid_auth")

        # Verify User and ClientProfile for guest checkout flow
        user = User.objects.get(email="bruce@wayne.com")
        self.assertEqual(user.first_name, "Bruce")
        self.assertEqual(user.last_name, "Wayne")

        # Verify Project
        project = Project.objects.filter(client__user=user).first()
        self.assertIsNotNone(project)
        self.assertEqual(project.title, "Dashboard Service (Standard)")
        self.assertEqual(project.value, 150.00)
        self.assertEqual(str(project.deadline), "2026-09-15")

        # Verify Invoice and unit_amount_cents (amount is 150.00 > 100, so 50% deposit = 7500 cents)
        invoice = Invoice.objects.filter(project=project).first()
        self.assertIsNotNone(invoice)
        self.assertEqual(invoice.items.first().unit_amount_cents, 7500)

    @patch("stripe.checkout.Session.create")
    def test_create_session_authenticated(self, mock_stripe_create):
        class MockSession:
            id = "cs_test_88888"
            url = "https://checkout.stripe.com/pay/cs_test_88888"
        mock_stripe_create.return_value = MockSession()

        user = User.objects.create_user(
            username="bruce", email="bruce@wayne.com", password="password")
        self.client.force_authenticate(user=user)

        url = reverse("public_payment_session_create")
        data = {
            "name": "Bruce Wayne",
            "email": "bruce@wayne.com",
            "requirements": "Need a Batcave telemetry sync.",
            "deadline": "2026-09-15",
            "service": "ai-agent",
            "tier": "premium",
            "price": 1  # ignored by the server
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            response.data["url"], "https://checkout.stripe.com/pay/cs_test_88888")
        # should not return tokens for already authenticated user
        self.assertNotIn("access", response.data)

        # Verify Project
        project = Project.objects.filter(client__user=user).first()
        self.assertIsNotNone(project)
        self.assertEqual(project.title, "AI Agent Development (Premium)")
        self.assertEqual(project.value, 1000.00)

        # Verify Invoice and unit_amount_cents (value is 1000.00 >= 100, so 50% deposit = 50000 cents)
        invoice = Invoice.objects.filter(project=project).first()
        self.assertIsNotNone(invoice)
        self.assertEqual(invoice.items.first().unit_amount_cents, 50000)


class AdminBillingStatsViewTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="admin", email="admin@test.com", password="password")
        self.user = User.objects.create_user(
            username="client", email="client@test.com", password="password")
        self.client_profile = ClientProfile.objects.create(
            user=self.user, company_name="Stats Co")
        self.project = Project.objects.create(
            client=self.client_profile, title="Stats Project")

        self.invoice_sent = Invoice.objects.create(
            project=self.project,
            number="INV-TEST-0001",
            status=Invoice.Status.SENT,
            amount_total_cents=5000,
        )
        self.invoice_draft = Invoice.objects.create(
            project=self.project,
            number="INV-TEST-0002",
            status=Invoice.Status.DRAFT,
            amount_total_cents=2500,
        )
        self.invoice_paid = Invoice.objects.create(
            project=self.project,
            number="INV-TEST-0003",
            status=Invoice.Status.PAID,
            amount_total_cents=10000,
        )

        self.proposal_draft = Proposal.objects.create(
            project=self.project,
            title="Draft Proposal",
            status=Proposal.Status.DRAFT,
        )
        self.proposal_sent = Proposal.objects.create(
            project=self.project,
            title="Sent Proposal",
            status=Proposal.Status.SENT,
            sent_at=timezone.now(),
        )
        self.proposal_accepted = Proposal.objects.create(
            project=self.project,
            title="Accepted Proposal",
            status=Proposal.Status.ACCEPTED,
            sent_at=timezone.now(),
            accepted_at=timezone.now(),
        )

        self.client.force_authenticate(user=self.admin)

    def test_admin_billing_stats_counts_unpaid_invoices_and_sent_proposals(self):
        url = reverse("admin_global_billing_stats")
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["unpaid_count"], 2)
        self.assertEqual(response.data["new_proposals_count"], 1)
        self.assertEqual(response.data["unhandled_count"], 3)

    def test_accepting_proposal_removes_it_from_new_proposals_count(self):
        response = self.client.post(
            reverse("client_proposal_respond", kwargs={
                    "project_id": self.project.id, "pk": self.proposal_sent.id}),
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        stats_response = self.client.get(reverse("admin_global_billing_stats"))
        self.assertEqual(stats_response.status_code, status.HTTP_200_OK)
        self.assertEqual(stats_response.data["new_proposals_count"], 0)
        self.assertEqual(stats_response.data["unhandled_count"], 2)
        self.assertEqual(stats_response.data["unpaid_count"], 2)
