"""
Invoice PDFs: GET /client/invoices/{id}/pdf/ and GET /admin/invoices/{id}/pdf/, the renderer, and
the removal of ?token= URL auth (R5).
"""
import secrets

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.billing.models import Invoice, InvoiceItem, Payment
from apps.billing.pdf import amount_paid_cents, money, render_invoice_pdf
from apps.projects.models import Project
from apps.users.models import ClientProfile, SellerProfile

User = get_user_model()
REFUSED = (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)


def make_user(username, **extra):
    return User.objects.create_user(
        username=username, email=f"{username}@example.test", password=secrets.token_urlsafe(16), **extra
    )


class InvoicePdfTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.buyer = make_user("pdfbuyer", first_name="Ada", last_name="Lovelace")
        self.other_buyer = make_user("pdfother")
        self.seller = make_user("pdfseller")
        SellerProfile.objects.create(user=self.seller, display_name="Sid's Studio")
        self.staff = make_user("pdfstaff", is_staff=True)
        profile = ClientProfile.objects.create(user=self.buyer, company_name="Acme", country="Bangladesh")
        ClientProfile.objects.create(user=self.other_buyer)
        project = Project.objects.create(client=profile, title="Price scraper", value=900, assigned_to=self.seller)
        self.invoice = Invoice.objects.create(
            project=project, status="sent", number="INV-7001", issued_at=timezone.now(), notes="Thanks & regards <3"
        )
        InvoiceItem.objects.create(invoice=self.invoice, description="Build the scraper", quantity=2, unit_amount_cents=45_025)

    def client_url(self, invoice=None):
        return f"/client/invoices/{(invoice or self.invoice).pk}/pdf/"

    def admin_url(self, invoice=None):
        return f"/admin/invoices/{(invoice or self.invoice).pk}/pdf/"

    def assert_pdf(self, res):
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content[:200])
        self.assertEqual(res["Content-Type"], "application/pdf")
        self.assertTrue(res.content.startswith(b"%PDF"))
        self.assertEqual(res["Cache-Control"], "private, no-store")

    # ── who may read it ──────────────────────────────────────────────────────
    def test_owner_gets_the_pdf_inline_and_as_a_download(self):
        self.api.force_authenticate(self.buyer)
        res = self.api.get(self.client_url())
        self.assert_pdf(res)
        self.assertEqual(res["Content-Disposition"], 'inline; filename="invoice-INV-7001.pdf"')
        res = self.api.get(self.client_url() + "?download=1")
        self.assert_pdf(res)
        self.assertEqual(res["Content-Disposition"], 'attachment; filename="invoice-INV-7001.pdf"')

    def test_another_client_and_the_seller_get_404(self):
        for user in (self.other_buyer, self.seller):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.get(self.client_url()).status_code, status.HTTP_404_NOT_FOUND, user)

    def test_anonymous_is_refused(self):
        # 403 rather than 401: SessionAuthentication comes first and sends no challenge header.
        for url in (self.client_url(), self.admin_url()):
            self.assertIn(self.api.get(url).status_code, REFUSED, url)

    def test_admin_route_is_staff_only(self):
        for user in (self.buyer, self.seller):
            self.api.force_authenticate(user)
            self.assertEqual(self.api.get(self.admin_url()).status_code, status.HTTP_403_FORBIDDEN, user)
        self.api.force_authenticate(self.staff)
        self.assert_pdf(self.api.get(self.admin_url()))
        self.assertEqual(self.api.get("/admin/invoices/999999/pdf/").status_code, status.HTTP_404_NOT_FOUND)

    def test_bearer_header_works_and_a_token_in_the_url_does_not(self):
        token = str(AccessToken.for_user(self.buyer))
        self.assertIn(self.api.get(self.client_url() + f"?token={token}").status_code, REFUSED)
        self.api.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assert_pdf(self.api.get(self.client_url()))

    def test_old_print_routes_are_gone(self):
        self.api.force_authenticate(self.staff)
        pid, pk = self.invoice.project_id, self.invoice.pk
        self.assertEqual(self.api.get(f"/client/projects/{pid}/invoices/{pk}/print/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.api.get(f"/admin/projects/{pid}/invoices/{pk}/print/").status_code, status.HTTP_404_NOT_FOUND)

    # ── the document ─────────────────────────────────────────────────────────
    def test_renders_without_items_seller_or_dates(self):
        client = ClientProfile.objects.get(user=self.other_buyer)
        bare = Invoice.objects.create(project=Project.objects.create(client=client, title="Bare", value=0), status="draft")
        self.assertTrue(render_invoice_pdf(bare).startswith(b"%PDF"))

    def test_amounts_come_from_cents(self):
        self.assertEqual(money(90_050), "$900.50")
        self.assertEqual(money(5), "$0.05")
        self.assertEqual(money(123_456_789), "$1,234,567.89")
        self.assertEqual(money(1000, "eur"), "10.00 EUR")
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_total_cents, 90_050)
        self.assertEqual(amount_paid_cents(self.invoice), 0)
        Payment.objects.create(invoice=self.invoice, amount_cents=40_000, status=Payment.Status.SUCCEEDED)
        Payment.objects.create(invoice=self.invoice, amount_cents=99_999, status=Payment.Status.FAILED)
        self.assertEqual(amount_paid_cents(self.invoice), 40_000)
        self.invoice.status = Invoice.Status.PAID
        self.assertEqual(amount_paid_cents(self.invoice), 90_050)


class CookieJWTNoQueryTokenTests(TestCase):
    """R5: the default authentication class no longer reads ?token=; the header and cookie still work."""

    def test_query_token_is_ignored(self):
        from rest_framework.request import Request
        from rest_framework.test import APIRequestFactory

        from apps.users.authentication import CookieJWTAuthentication

        user = make_user("r5user")
        token = str(AccessToken.for_user(user))
        auth = CookieJWTAuthentication()
        factory = APIRequestFactory()
        self.assertIsNone(auth.authenticate(Request(factory.get(f"/x/?token={token}"))))
        header = Request(factory.get("/x/", HTTP_AUTHORIZATION=f"Bearer {token}"))
        self.assertEqual(auth.authenticate(header)[0], user)
        cookie = factory.get("/x/")
        cookie.COOKIES["admin_session"] = token
        self.assertEqual(auth.authenticate(Request(cookie))[0], user)