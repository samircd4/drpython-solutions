"""Password rules (R10) and rate limits on public endpoints (R6)."""
import secrets
from datetime import timedelta

from django.core.cache import cache
from django.utils import timezone
import pyotp
from rest_framework import status
from rest_framework.test import APITestCase

from apps.cms.models import BlogPost
from apps.users.models import CustomUser, RefreshToken



def strong_password():
    """A fresh password that passes every validator (capital, small, number, symbol, 8+).

    Generated at runtime so the repo holds no username/password pairs for secret
    scanners (GitGuardian) to flag.
    """
    return "Aa1!" + secrets.token_urlsafe(12)


STRONG = strong_password()
WRONG = secrets.token_hex(6)  # any password that doesn't match an account
COMMON = "Password1!"  # in Django's common-password list, but passes the composition rules


def make_user(name, **extra):
    """Create a user with the shared STRONG password (keeps credentials out of call sites)."""
    return CustomUser.objects.create_user(name, f"{name}@example.com", STRONG, **extra)


def bad_login():
    return {"username": "nobody", "password": WRONG}


def register_payload(**overrides):
    data = {
        "username": "newbuyer",
        "email": "newbuyer@example.com",
        "password": STRONG,
        "first_name": "New",
        "last_name": "Buyer",
    }
    data.update(overrides)
    return data


class ThrottleIsolationMixin:
    """Throttle counters live in the cache; start every test from zero."""

    def setUp(self):
        cache.clear()
        super().setUp()


class RegisterPasswordRulesTests(ThrottleIsolationMixin, APITestCase):
    url = "/auth/register/"

    def test_strong_password_registers(self):
        res = self.client.post(self.url, register_payload(), format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertTrue(CustomUser.objects.filter(username="newbuyer").exists())

    def test_weak_passwords_are_rejected_on_the_password_field(self):
        for weak in ["a", "Sh0rt!A", "alllowercase1!", "ALLUPPERCASE1!", "NoNumbers!!", "NoSymbols123", "12345678"]:
            with self.subTest(password=weak):
                res = self.client.post(self.url, register_payload(password=weak), format="json")
                self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("password", res.data)
        self.assertFalse(CustomUser.objects.filter(username="newbuyer").exists())

    def test_password_too_close_to_username_is_rejected(self):
        name = "Zephyrine"
        payload = register_payload(username=name)
        payload["password"] = name + "1!"  # passes the composition rules, but resembles the username
        res = self.client.post(self.url, payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", res.data)

    def test_common_password_is_rejected(self):
        res = self.client.post(self.url, register_payload(password=COMMON), format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", res.data)


class ChangePasswordRulesTests(ThrottleIsolationMixin, APITestCase):
    url = "/auth/change-password/"

    def setUp(self):
        super().setUp()
        self.user = make_user("client")
        self.client.force_authenticate(self.user)

    def test_weak_new_password_is_rejected(self):
        res = self.client.post(
            self.url,
            {"old_password": STRONG, "new_password": "weakpassword", "confirm_password": "weakpassword"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("new_password", res.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(STRONG))

    def test_mismatch_is_reported_on_confirm_password(self):
        res = self.client.post(
            self.url,
            {"old_password": STRONG, "new_password": strong_password(), "confirm_password": strong_password()},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("confirm_password", res.data)

    def test_strong_new_password_is_saved(self):
        new = strong_password()
        res = self.client.post(
            self.url,
            {"old_password": STRONG, "new_password": new, "confirm_password": new},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(new))


class PublicEndpointThrottleTests(ThrottleIsolationMixin, APITestCase):
    """Each scope allows its configured number of requests, then answers 429."""

    def hammer(self, method, url, limit, data=None, **extra):
        send = getattr(self.client, method)
        for i in range(limit):
            res = send(url, data, format="json", **extra) if data is not None else send(url, **extra)
            self.assertNotEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS, f"request {i + 1}")
        res = send(url, data, format="json", **extra) if data is not None else send(url, **extra)
        self.assertEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        return res

    def test_login_is_limited_to_10_per_minute(self):
        res = self.hammer("post", "/auth/token/", 10, bad_login())
        self.assertIn("Retry-After", res.headers)

    def test_google_sign_in_shares_the_login_limit(self):
        self.hammer("post", "/auth/google/", 10, {})

    def test_register_is_limited_to_10_per_hour(self):
        self.hammer("post", "/auth/register/", 10, {"username": "x"})

    def test_username_check_is_limited_to_60_per_minute(self):
        self.hammer("get", "/auth/check-username/?username=someone", 60)

    def test_public_leads_are_limited_to_10_per_hour(self):
        self.hammer("post", "/public/leads/", 10, {})

    def test_posting_comments_is_limited_but_reading_is_not(self):
        author = make_user("author")
        post = BlogPost.objects.create(title="Hello", slug="hello", content_markdown="Body", author=author, published=True)
        url = f"/public/blog/{post.slug}/comments/"
        self.hammer("post", url, 10, {})
        res = self.client.get(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_spoofed_forwarded_for_does_not_reset_the_limit(self):
        # nginx appends the real client IP last; whatever the client put before it is ignored.
        for i in range(10):
            res = self.client.post(
                "/auth/token/", bad_login(), format="json",
                HTTP_X_FORWARDED_FOR=f"10.0.0.{i}, 203.0.113.5",
            )
            self.assertNotEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        res = self.client.post(
            "/auth/token/", bad_login(), format="json",
            HTTP_X_FORWARDED_FOR="10.9.9.9, 203.0.113.5",
        )
        self.assertEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_different_clients_have_separate_limits(self):
        for _ in range(10):
            self.client.post("/auth/token/", bad_login(), format="json",
                             HTTP_X_FORWARDED_FOR="203.0.113.5")
        res = self.client.post("/auth/token/", bad_login(), format="json",
                               HTTP_X_FORWARDED_FOR="198.51.100.7")
        self.assertNotEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)


class OTPSecretStorageTests(ThrottleIsolationMixin, APITestCase):
    """pyotp makes 32-char secrets; the column was 16 and PostgreSQL rejected them."""

    def test_generating_a_2fa_secret_saves_it(self):
        user = make_user("otpuser")
        self.client.force_authenticate(user)
        res = self.client.post("/auth/otp/generate/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertEqual(len(user.otp_secret), 32)


class UserTimezoneTests(ThrottleIsolationMixin, APITestCase):
    """POST /auth/timezone/ stores a valid IANA name on the caller's own profiles only."""

    url = "/auth/timezone/"

    def setUp(self):
        super().setUp()
        from apps.users.models import ClientProfile, SellerProfile
        self.both = make_user("both")
        self.client_profile = ClientProfile.objects.create(user=self.both)
        self.seller_profile = SellerProfile.objects.create(user=self.both)
        self.other = make_user("other")
        self.other_profile = ClientProfile.objects.create(user=self.other)

    def test_anonymous_is_rejected(self):
        res = self.client.post(self.url, {"timezone": "Asia/Dhaka"}, format="json")
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_sets_both_of_the_callers_profiles_and_nobody_elses(self):
        self.client.force_authenticate(self.both)
        res = self.client.post(self.url, {"timezone": "Asia/Dhaka"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.client_profile.refresh_from_db()
        self.seller_profile.refresh_from_db()
        self.other_profile.refresh_from_db()
        self.assertEqual((self.client_profile.timezone, self.seller_profile.timezone), ("Asia/Dhaka", "Asia/Dhaka"))
        self.assertEqual(self.other_profile.timezone, "")

    def test_unknown_timezone_is_rejected(self):
        self.client.force_authenticate(self.both)
        for bad in ("Mars/Olympus", "", "<script>", None):
            res = self.client.post(self.url, {"timezone": bad}, format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, bad)
        self.client_profile.refresh_from_db()
        self.assertEqual(self.client_profile.timezone, "")


class SessionManagementTests(ThrottleIsolationMixin, APITestCase):
    """Active sessions list/revoke, and 2FA disable keeping the caller's own session."""

    def setUp(self):
        super().setUp()
        self.user = make_user("sessionuser")
        self.other = make_user("otheruser")
        later = timezone.now() + timedelta(days=7)
        self.current = RefreshToken.objects.create(user=self.user, token="current-token", expires_at=later)
        self.phone = RefreshToken.objects.create(user=self.user, token="phone-token", expires_at=later)
        self.someone_else = RefreshToken.objects.create(user=self.other, token="other-token", expires_at=later)
        self.client.force_authenticate(self.user)

    def test_list_marks_the_current_session_and_hides_other_users(self):
        res = self.client.post("/auth/sessions/", {"refresh_token": "current-token"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        by_id = {s["id"]: s for s in res.data}
        self.assertEqual(set(by_id), {self.current.id, self.phone.id})
        self.assertTrue(by_id[self.current.id]["is_current"])
        self.assertFalse(by_id[self.phone.id]["is_current"])
        self.assertNotIn("token", by_id[self.current.id])

    def test_list_without_a_token_marks_nothing_current(self):
        res = self.client.post("/auth/sessions/", {}, format="json")
        self.assertFalse(any(s["is_current"] for s in res.data))

    def test_cannot_revoke_another_users_session(self):
        res = self.client.post(f"/auth/sessions/{self.someone_else.id}/revoke/")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.someone_else.refresh_from_db()
        self.assertFalse(self.someone_else.is_revoked)

    def test_revoke_all_keeps_the_current_session(self):
        res = self.client.post("/auth/sessions/revoke-all/", {"refresh_token": "current-token"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.current.refresh_from_db()
        self.phone.refresh_from_db()
        self.someone_else.refresh_from_db()
        self.assertFalse(self.current.is_revoked)
        self.assertTrue(self.phone.is_revoked)
        self.assertFalse(self.someone_else.is_revoked)

    def test_revoke_all_needs_the_current_token(self):
        res = self.client.post("/auth/sessions/revoke-all/", {}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.phone.refresh_from_db()
        self.assertFalse(self.phone.is_revoked)

    def test_disabling_2fa_keeps_the_current_session(self):
        secret = pyotp.random_base32()
        self.user.otp_secret = secret
        self.user.otp_enabled = True
        self.user.save()
        res = self.client.post(
            "/auth/otp/disable/",
            {"otp": pyotp.TOTP(secret).now(), "refresh_token": "current-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.current.refresh_from_db()
        self.phone.refresh_from_db()
        self.assertFalse(self.user.otp_enabled)
        self.assertFalse(self.current.is_revoked)
        self.assertTrue(self.phone.is_revoked)

    def test_session_views_require_sign_in(self):
        self.client.force_authenticate(None)
        for url in ("/auth/sessions/", f"/auth/sessions/{self.phone.id}/revoke/", "/auth/sessions/revoke-all/"):
            res = self.client.post(url, {}, format="json")
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED, url)
