from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.tokens import RefreshToken as JWT_RefreshToken
from django.contrib.auth import authenticate
from django.conf import settings
from django.utils import timezone
import pyotp
import qrcode
from io import BytesIO
from django.http import HttpResponse
from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_requests

from apps.permissions import IsStaffUser
from .models import CustomUser, ClientProfile, SellerProfile, RefreshToken
from .serializers import (
    CustomTokenObtainPairSerializer,
    UserMeSerializer,
    ClientProfileSerializer,
    ClientProfileAdminWriteSerializer,
    UserRegisterSerializer,
    UserUpdateSerializer,
    PasswordChangeSerializer,
    SellerProfileSerializer,
    RoleSwitchSerializer,
)

from apps.chat.models import ChatThread # Import ChatThread



# ─── Auth ───────────────────────────────────────────────────────────────────

class CustomTokenObtainPairView(TokenObtainPairView):
    """POST /api/auth/token/  — returns access + refresh tokens with user info embedded."""
    serializer_class = CustomTokenObtainPairSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_login'

    def post(self, request, *args, **kwargs):
        # First authenticate user
        username = request.data.get('username')
        password = request.data.get('password')
        
        user = authenticate(username=username, password=password)
        if not user:
            return Response({"detail": "No active account found with the given credentials"}, status=status.HTTP_401_UNAUTHORIZED)
        
        # If 2FA enabled and no OTP provided, return 2FA required
        if user.otp_enabled and user.otp_verified:
            otp = request.data.get('otp')
            if not otp:
                return Response({"detail": "2FA required", "requires_otp": True}, status=status.HTTP_401_UNAUTHORIZED)
            totp = pyotp.TOTP(user.otp_secret)
            if not totp.verify(otp):
                return Response({"otp": ["Invalid OTP"]}, status=status.HTTP_400_BAD_REQUEST)
        
        # Proceed with normal token generation
        response = super().post(request, *args, **kwargs)
        
        if response.status_code == 200:
            access_token = response.data['access']
            refresh_token = response.data['refresh']
            
            # Get user from access token
            from rest_framework_simplejwt.tokens import AccessToken
            token = AccessToken(access_token)
            user = CustomUser.objects.get(id=token['user_id'])
            response.data['user'] = UserMeSerializer(user).data
            
            # Store refresh token
            self._store_refresh_token(request, user, refresh_token)
            
        return response
    
    def _store_refresh_token(self, request, user, token):
        jwt_token = JWT_RefreshToken(token)
        exp_timestamp = jwt_token['exp']
        expires_at = timezone.datetime.fromtimestamp(exp_timestamp, tz=timezone.UTC)
        
        RefreshToken.objects.create(
            user=user,
            token=token,
            user_agent=request.META.get('HTTP_USER_AGENT', ''),
            ip_address=self._get_client_ip(request),
            expires_at=expires_at
        )
    
    def _get_client_ip(self, request):
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            return x_forwarded_for.split(',')[0]
        return request.META.get('REMOTE_ADDR')


class CustomTokenRefreshView(TokenRefreshView):
    """POST /api/auth/token/refresh/ — refreshes access token and validates refresh token."""
    def post(self, request, *args, **kwargs):
        refresh_token = request.data.get('refresh')
        
        # Check if token exists and is not revoked
        try:
            token_obj = RefreshToken.objects.get(token=refresh_token, is_revoked=False)
        except RefreshToken.DoesNotExist:
            return Response({"detail": "Token is invalid or revoked"}, status=status.HTTP_401_UNAUTHORIZED)
        
        # Check if token is expired
        if token_obj.expires_at < timezone.now():
            return Response({"detail": "Token has expired"}, status=status.HTTP_401_UNAUTHORIZED)
        
        # Call parent refresh
        response = super().post(request, *args, **kwargs)
        return response


class UserRegisterView(APIView):
    """POST /api/auth/register/  — registers a user, client profile and returns JWT tokens."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_register'

    def post(self, request):
        serializer = UserRegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            refresh = JWT_RefreshToken.for_user(user)
            refresh["username"] = user.username
            refresh["email"] = user.email
            refresh["is_staff"] = user.is_staff
            
            # Store refresh token
            jwt_token = JWT_RefreshToken(str(refresh))
            exp_timestamp = jwt_token['exp']
            expires_at = timezone.datetime.fromtimestamp(exp_timestamp, tz=timezone.UTC)
            
            RefreshToken.objects.create(
                user=user,
                token=str(refresh),
                user_agent=request.META.get('HTTP_USER_AGENT', ''),
                ip_address=self._get_client_ip(request),
                expires_at=expires_at
            )
            
            return Response({
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserMeSerializer(user).data
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    def _get_client_ip(self, request):
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            return x_forwarded_for.split(',')[0]
        return request.META.get('REMOTE_ADDR')


class GoogleAuthView(APIView):
    """
    POST /api/auth/google/
    Accepts a Google ID token (credential) obtained from the Google Identity
    Services SDK on the frontend.  Verifies it server-side, then either logs
    in the matching user or creates a new account automatically.
    Returns the same {access, refresh, user} payload as the regular login.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_login'

    def post(self, request):
        credential = request.data.get('credential')
        if not credential:
            return Response(
                {'detail': 'Google credential (ID token) is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        client_id = settings.GOOGLE_CLIENT_ID
        if not client_id:
            return Response(
                {'detail': 'Google authentication is not configured on this server.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        # Verify the token with Google (allow up to 10 seconds of clock skew)
        try:
            id_info = google_id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                client_id,
                clock_skew_in_seconds=10,
            )
        except ValueError as exc:
            return Response(
                {'detail': f'Invalid Google token: {exc}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        email = id_info.get('email')
        if not email:
            return Response(
                {'detail': 'Google account has no email address.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not id_info.get('email_verified', False):
            return Response(
                {'detail': 'Google account email is not verified.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Get-or-create the user
        user, created = CustomUser.objects.get_or_create(
            email=email,
            defaults={
                'username': email.split('@')[0],
                'first_name': id_info.get('given_name', ''),
                'last_name': id_info.get('family_name', ''),
            }
        )

        # If the username already exists (from a different account), make it unique
        if created:
            base_username = email.split('@')[0]
            username = base_username
            counter = 1
            while CustomUser.objects.filter(username=username).exclude(pk=user.pk).exists():
                username = f'{base_username}{counter}'
                counter += 1
            if user.username != username:
                user.username = username
                user.save(update_fields=['username'])

            # Auto-create a ClientProfile for new Google users
            ClientProfile.objects.get_or_create(user=user)

        # Issue JWT tokens
        refresh = JWT_RefreshToken.for_user(user)
        refresh['username'] = user.username
        refresh['email'] = user.email
        refresh['is_staff'] = user.is_staff

        # Persist the refresh token record
        jwt_token = JWT_RefreshToken(str(refresh))
        exp_timestamp = jwt_token['exp']
        expires_at = timezone.datetime.fromtimestamp(exp_timestamp, tz=timezone.UTC)
        RefreshToken.objects.create(
            user=user,
            token=str(refresh),
            user_agent=request.META.get('HTTP_USER_AGENT', ''),
            ip_address=self._get_client_ip(request),
            expires_at=expires_at,
        )

        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserMeSerializer(user).data,
        }, status=status.HTTP_200_OK)

    def _get_client_ip(self, request):
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            return x_forwarded_for.split(',')[0]
        return request.META.get('REMOTE_ADDR')


class UserMeView(APIView):
    """
    GET /api/auth/me/  — returns the authenticated user's own profile.
    PATCH /api/auth/me/ — updates the authenticated user's profile (including avatar).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserMeSerializer(request.user)
        return Response(serializer.data)
    
    def patch(self, request):
        serializer = UserUpdateSerializer(request.user, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(UserMeSerializer(request.user).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class CheckUsernameView(APIView):
    """
    GET /api/auth/check-username/?username=... — checks if a username is available.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'username_check'

    def get(self, request):
        username = request.query_params.get('username', '')
        if not username:
            return Response(
                {'available': False, 'message': 'Username is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        is_available = not CustomUser.objects.filter(username=username).exists()
        return Response({
            'username': username,
            'available': is_available,
            'message': is_available and 'Username is available.' or 'Username is already taken.'
        })


class PasswordChangeView(APIView):
    """
    POST /api/auth/change-password/ — changes the authenticated user's password.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={'user': request.user})
        if serializer.is_valid():
            if not request.user.has_usable_password():
                # Guest-checkout account setting its first password: nothing to verify.
                user = request.user
            else:
                user = authenticate(
                    username=request.user.username,
                    password=serializer.validated_data.get('old_password') or ''
                )
            if user and user == request.user:
                # Set new password
                user.set_password(serializer.validated_data['new_password'])
                user.save()
                return Response({'message': 'Password changed successfully.'}, status=status.HTTP_200_OK)
            else:
                return Response({'old_password': ['Incorrect password.']}, status=status.HTTP_400_BAD_REQUEST)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ─── Admin Client Endpoints ──────────────────────────────────────────────────

class AdminClientListView(generics.ListCreateAPIView):
    """GET /api/admin/clients/  — list all client profiles."""
    permission_classes = [IsStaffUser]
    queryset = ClientProfile.objects.select_related("user").all().order_by("-updated_at")
    serializer_class = ClientProfileSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        # Ensure ChatThread exists for each client before serializing
        for client_profile in queryset:
            ChatThread.objects.get_or_create(client=client_profile.user)
        return queryset


class AdminClientDetailView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/admin/clients/<id>/"""
    permission_classes = [IsStaffUser]
    queryset = ClientProfile.objects.select_related("user").all()
    lookup_field = "id"

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return ClientProfileAdminWriteSerializer
        return ClientProfileSerializer


class AdminSellerListView(generics.ListCreateAPIView):
    """GET /api/admin/sellers/  — list all seller profiles."""
    permission_classes = [IsStaffUser]
    queryset = SellerProfile.objects.select_related("user").all().order_by("-updated_at")
    serializer_class = SellerProfileSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        # Ensure ChatThread exists for each seller user before serializing
        for seller_profile in queryset:
            if seller_profile.user:
                ChatThread.objects.get_or_create(client=seller_profile.user)
        return queryset



# ─── Two-Factor Authentication Endpoints ───────────────────────────────────

class OTPGenerateView(APIView):
    """POST /api/auth/otp/generate/ — Generates OTP secret and QR code for 2FA."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        
        # Generate a new OTP secret
        if not user.otp_secret:
            user.otp_secret = pyotp.random_base32()
            user.save()
        
        # Get TOTP URI
        totp_uri = user.get_totp_uri()
        
        if not totp_uri:
            return Response({"error": "Failed to generate OTP"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        
        return Response({
            "secret": user.otp_secret,
            "provisioning_uri": totp_uri
        })


class OTPVerifyView(APIView):
    """POST /api/auth/otp/verify/ — Verifies OTP token and enables 2FA."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        otp_token = request.data.get("otp")
        
        if not otp_token:
            return Response({"otp": ["This field is required"]}, status=status.HTTP_400_BAD_REQUEST)
        
        totp = pyotp.TOTP(user.otp_secret)
        
        if totp.verify(otp_token):
            user.otp_enabled = True
            user.otp_verified = True
            user.save()
            return Response({"message": "2FA enabled successfully"})
        else:
            return Response({"otp": ["Invalid OTP token"]}, status=status.HTTP_400_BAD_REQUEST)


class OTPDisableView(APIView):
    """POST /api/auth/otp/disable/ — Disables 2FA for the user."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        otp_token = request.data.get("otp")
        
        # Verify OTP before disabling
        if not otp_token:
            return Response({"otp": ["This field is required"]}, status=status.HTTP_400_BAD_REQUEST)
        
        totp = pyotp.TOTP(user.otp_secret)
        
        if totp.verify(otp_token):
            user.otp_enabled = False
            user.otp_verified = False
            user.otp_secret = None
            user.save()
            
            # Revoke all other sessions
            current_token = request.COOKIES.get('refresh_token')
            if hasattr(request, 'data'):
                current_token = current_token or request.data.get('refresh_token') or request.data.get('refresh')
            current_token = current_token or request.GET.get('refresh_token') or request.GET.get('refresh')
            user.refresh_tokens.filter(is_revoked=False).exclude(token=current_token or '').update(
                is_revoked=True,
                revoked_at=timezone.now()
            )
            
            return Response({"message": "2FA disabled successfully"})
        else:
            return Response({"otp": ["Invalid OTP token"]}, status=status.HTTP_400_BAD_REQUEST)


# ─── Active Sessions Endpoints ─────────────────────────────────────────────

class ActiveSessionsListView(APIView):
    """GET/POST /api/auth/sessions/ — Lists all active sessions for the user."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return self._list_sessions(request)

    def post(self, request):
        return self._list_sessions(request)

    def _list_sessions(self, request):
        # Get ALL tokens for the user, including revoked and expired
        all_tokens = RefreshToken.objects.filter(user=request.user).order_by("-created_at")
        print(f"\n=== ActiveSessionsListView ===")
        print(f"User: {request.user.username}")
        print(f"All tokens in DB (including revoked/expired):")
        for s in all_tokens:
            print(f"  - ID: {s.id}, Token starts with: {s.token[:20]}..., Is revoked: {s.is_revoked}, Expires at: {s.expires_at}")
        
        current_token = self._get_current_token(request)
        print(f"\nCurrent token found: {current_token is not None}")
        
        # Get active tokens
        sessions = RefreshToken.objects.filter(
            user=request.user,
            is_revoked=False,
            expires_at__gt=timezone.now()
        ).order_by("-created_at")
        print(f"Active tokens count: {sessions.count()}")
        
        # Serialize sessions
        data = []
        for session in sessions:
            is_current = session.token == current_token
            data.append({
                "id": session.id,
                "user_agent": session.user_agent,
                "ip_address": session.ip_address,
                "created_at": session.created_at.isoformat(),
                "expires_at": session.expires_at.isoformat(),
                "is_current": is_current
            })
        print(f"Sessions to return: {[d['id'] for d in data]}")
        
        return Response(data)
    
    def _get_current_token(self, request):
        print("=== _get_current_token ===")
        print(f"Request COOKIES: {request.COOKIES}")
        print(f"Request method: {request.method}")
        print(f"Request body: {request.body}")
        
        # First check cookies
        token = request.COOKIES.get('refresh_token')
        if token:
            print(f"Got token from COOKIES: {token[:20]}...")
            return token
            
        # Check request.data (POST)
        request_data = getattr(request, 'data', {})
        print(f"Request data: {request_data}")
        token = request_data.get('refresh_token') or request_data.get('refresh')
        if token:
            print(f"Got token from request.data: {token[:20]}...")
            return token
            
        # Check query params
        token = request.GET.get('refresh_token') or request.GET.get('refresh')
        if token:
            print(f"Got token from query params: {token[:20]}...")
            return token
            
        print("No token found!")
        return None


class RevokeSessionView(APIView):
    """POST /api/auth/sessions/<id>/revoke/ — Revokes a specific session."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, id):
        try:
            session = RefreshToken.objects.get(id=id, user=request.user)
            session.is_revoked = True
            session.revoked_at = timezone.now()
            session.save()
            
            return Response({"message": "Session revoked successfully"})
        except RefreshToken.DoesNotExist:
            return Response({"detail": "Session not found"}, status=status.HTTP_404_NOT_FOUND)


class RevokeAllSessionsView(APIView):
    """POST /api/auth/sessions/revoke-all/ — Revokes all sessions except current one."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        print("\n=== RevokeAllSessionsView ===")
        
        current_token = self._get_current_token(request)
        print(f"Current token: {current_token[:20] if current_token else 'NONE'}...")
        
        if not current_token:
            return Response(
                {"detail": "Cannot identify current session"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Get count of sessions before
        before_count = RefreshToken.objects.filter(
            user=request.user,
            is_revoked=False
        ).count()
        print(f"Active sessions before: {before_count}")
        
        # Revoke all except current
        updated = RefreshToken.objects.filter(
            user=request.user,
            is_revoked=False
        ).exclude(token=current_token).update(
            is_revoked=True,
            revoked_at=timezone.now()
        )
        print(f"Sessions revoked: {updated}")
        
        # Get count after
        after_count = RefreshToken.objects.filter(
            user=request.user,
            is_revoked=False
        ).count()
        print(f"Active sessions after: {after_count}")
        
        return Response({"message": "All other sessions revoked successfully"})
    
    def _get_current_token(self, request):
        print("=== _get_current_token (RevokeAll) ===")
        print(f"Request COOKIES: {request.COOKIES}")
        print(f"Request method: {request.method}")
        print(f"Request body: {request.body}")
        
        # First check cookies
        token = request.COOKIES.get('refresh_token')
        if token:
            print(f"Got token from COOKIES: {token[:20]}...")
            return token
            
        # Check request.data (POST)
        request_data = getattr(request, 'data', {})
        print(f"Request data: {request_data}")
        token = request_data.get('refresh_token') or request_data.get('refresh')
        if token:
            print(f"Got token from request.data: {token[:20]}...")
            return token
            
        # Check query params
        token = request.GET.get('refresh_token') or request.GET.get('refresh')
        if token:
            print(f"Got token from query params: {token[:20]}...")
            return token
            
        print("No token found!")
        return None


class LogoutView(APIView):
    """POST /api/auth/logout/ — Revokes current session and logs user out."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh") or request.COOKIES.get('refresh_token')
        
        if refresh_token:
            try:
                token_obj = RefreshToken.objects.get(token=refresh_token, user=request.user)
                token_obj.is_revoked = True
                token_obj.revoked_at = timezone.now()
                token_obj.save()
            except RefreshToken.DoesNotExist:
                pass
        
        # Clear tokens (optional, for cookie-based auth)
        response = Response({"message": "Logged out successfully"})
        response.delete_cookie('refresh_token')
        
        return response


class SwitchRoleView(APIView):
    """
    POST /api/auth/switch-role/
    Switches active_role between 'buyer' and 'seller'.
    If the target profile does not exist yet, it is auto-created.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        new_role = request.data.get('active_role')
        if new_role not in ('buyer', 'seller'):
            return Response(
                {"error": "active_role must be 'buyer' or 'seller'"},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = request.user

        # Auto-create profile if missing
        if new_role == 'seller' and not user.is_seller:
            SellerProfile.objects.get_or_create(
                user=user,
                defaults={
                    'display_name': f"{user.first_name} {user.last_name}".strip() or user.username,
                }
            )

        if new_role == 'buyer' and not user.is_buyer:
            ClientProfile.objects.get_or_create(
                user=user,
                defaults={'company_name': '', 'country': ''}
            )

        # Sync role and save
        user.active_role = new_role
        user.sync_user_role()
        user.save(update_fields=['active_role', 'user_role'])

        return Response({
            "message": f"Switched to {new_role} mode",
            "active_role": user.active_role,
            "user_role": user.user_role,
            "user": UserMeSerializer(user, context={'request': request}).data
        }, status=status.HTTP_200_OK)



class BecomeSellerView(APIView):
    """
    POST /api/auth/become-seller/
    Creates a SellerProfile for the authenticated user and updates their role to 'seller' (or 'both').
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        seller_profile, created = SellerProfile.objects.get_or_create(
            user=user,
            defaults={
                'display_name': request.data.get('display_name') or f"{user.first_name} {user.last_name}".strip() or user.username,
                'title_headline': request.data.get('title_headline', ''),
                'bio': request.data.get('bio', ''),
                'hourly_rate': request.data.get('hourly_rate', 0.00)
            }
        )
        user.sync_user_role()
        user.active_role = 'seller'
        user.save(update_fields=['active_role'])
        return Response({
            "message": "Seller profile activated successfully",
            "seller_profile": SellerProfileSerializer(seller_profile, context={'request': request}).data,
            "user": UserMeSerializer(user, context={'request': request}).data
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class BecomeBuyerView(APIView):
    """
    POST /api/auth/become-buyer/
    Creates a ClientProfile for the authenticated user and updates their role to 'buyer' (or 'both').
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        client_profile, created = ClientProfile.objects.get_or_create(
            user=user,
            defaults={
                'company_name': request.data.get('company_name', ''),
                'country': request.data.get('country', '')
            }
        )
        user.sync_user_role()
        user.active_role = 'buyer'
        user.save(update_fields=['active_role'])
        return Response({
            "message": "Buyer profile activated successfully",
            "client_profile": ClientProfileSerializer(client_profile, context={'request': request}).data,
            "user": UserMeSerializer(user, context={'request': request}).data
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)




class UserTimezoneView(APIView):
    """POST /auth/timezone/ {"timezone": "Asia/Dhaka"} — the signed-in user's browser timezone.

    Saved on their own client and seller profiles so staff can see their local time.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "timezone"

    def post(self, request):
        from . import services
        services.set_user_timezone(request.user, request.data.get("timezone"))
        return Response({"timezone": str(request.data.get("timezone")).strip()})
