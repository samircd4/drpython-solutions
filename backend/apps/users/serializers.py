from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import CustomUser, ClientProfile, SellerProfile
from django.core.cache import cache
from apps.chat.models import ChatThread
from apps.chat.selectors import chat_summary
from apps.chat.serializers import thread_last_message


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Adds user info into the JWT payload."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["email"] = user.email
        token["is_staff"] = user.is_staff
        token["user_role"] = user.user_role
        token["active_role"] = user.active_role
        return token


class ChatSummaryFieldsMixin:
    """
    chat_thread_id, unread_count, last_message and is_online for a client or seller
    profile. The admin lists annotate the queryset (apps.chat.selectors), so a
    page costs a fixed number of queries; a single profile falls back to queries.
    Reading never creates a thread.
    """

    def _thread(self, obj):
        if not obj.user_id:
            return None
        try:
            return obj.user.chat_thread
        except ChatThread.DoesNotExist:
            return None

    def get_chat_thread_id(self, obj):
        summary = chat_summary(obj)
        if summary is not None:
            return summary[0]
        thread = self._thread(obj)
        return thread.id if thread else None

    def get_unread_count(self, obj):
        summary = chat_summary(obj)
        if summary is not None:
            return summary[1]
        thread = self._thread(obj)
        return thread.messages.filter(is_read=False, sender__is_staff=False).count() if thread else 0

    def get_last_message(self, obj):
        summary = chat_summary(obj)
        if summary is not None:
            return summary[2]
        thread = self._thread(obj)
        return thread_last_message(thread) if thread else None

    def get_is_online(self, obj):
        return bool(obj.user_id and cache.get(f"user_online_{obj.user_id}"))


class SellerProfileSerializer(ChatSummaryFieldsMixin, serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField()
    chat_thread_id = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = SellerProfile
        fields = [
            "id", "user_id", "username", "email", "full_name", "avatar", "name",
            "display_name", "title_headline", "bio", "skills", "seller_level",
            "rating", "reviews_count", "hourly_rate", "status", "timezone", "joined_at", "updated_at",
            "slug", "is_public", "hidden_by_staff", "languages",
            "chat_thread_id", "unread_count", "last_message", "is_online"
        ]
        # timezone is set only through POST /auth/timezone/ (validated IANA name).
        # Public-profile fields are edited through /seller/profile/ and /admin/sellers/<id>/.
        read_only_fields = [
            "id", "joined_at", "updated_at", "rating", "reviews_count", "timezone",
            "slug", "is_public", "hidden_by_staff", "languages",
        ]

    def get_full_name(self, obj):
        if obj.user:
            return f"{obj.user.first_name} {obj.user.last_name}".strip() or obj.user.username
        return ""

    def get_name(self, obj):
        if obj.display_name:
            return obj.display_name
        if obj.user:
            return f"{obj.user.first_name} {obj.user.last_name}".strip() or obj.user.username
        return ""

    def get_avatar(self, obj):
        if obj.user and obj.user.avatar:
            request = self.context.get("request")
            if request is not None:
                return request.build_absolute_uri(obj.user.avatar.url)
            return obj.user.avatar.url
        return None




class UserMeSerializer(serializers.ModelSerializer):
    """Serializer for the /api/auth/me/ endpoint."""
    avatar = serializers.SerializerMethodField()
    chat_thread_id = serializers.SerializerMethodField()
    is_buyer = serializers.BooleanField(read_only=True)
    is_seller = serializers.BooleanField(read_only=True)
    is_both = serializers.BooleanField(read_only=True)
    client_profile = serializers.SerializerMethodField()
    seller_profile = serializers.SerializerMethodField()
    has_usable_password = serializers.SerializerMethodField()

    class Meta:
        model = CustomUser
        fields = [
            "id", "username", "email", "first_name", "last_name", 
            "user_role", "active_role", "is_buyer", "is_seller", "is_both",
            "is_staff", "is_active", "date_joined", "avatar", 
            "otp_enabled", "chat_thread_id", "client_profile", "seller_profile",
            "has_usable_password",
        ]
        read_only_fields = fields

    def get_has_usable_password(self, obj):
        return obj.has_usable_password()

    def get_avatar(self, obj):
        if obj.avatar:
            request = self.context.get("request")
            if request is not None:
                return request.build_absolute_uri(obj.avatar.url)
            return obj.avatar.url
        return None
    
    def get_chat_thread_id(self, obj):
        """Returns the ID of the chat thread associated with this user, creating one if not found."""
        try:
            return obj.chat_thread.id
        except ChatThread.DoesNotExist:
            thread, _ = ChatThread.objects.get_or_create(client=obj)
            return thread.id

    def get_client_profile(self, obj):
        if hasattr(obj, 'client_profile') and obj.client_profile:
            return ClientProfileSerializer(obj.client_profile, context=self.context).data
        return None

    def get_seller_profile(self, obj):
        if hasattr(obj, 'seller_profile') and obj.seller_profile:
            return SellerProfileSerializer(obj.seller_profile, context=self.context).data
        return None


class ClientProfileSerializer(ChatSummaryFieldsMixin, serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField() # Added name field
    chat_thread_id = serializers.SerializerMethodField() # Add this line
    unread_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = ClientProfile
        fields = ["id", "user_id", "username", "email", "full_name", "avatar", "name", "company_name", "country", "timezone", "lifetime_value", "joined_at", "chat_thread_id", "unread_count", "last_message", "is_online"]
        read_only_fields = ["id", "joined_at", "timezone"]

    def get_full_name(self, obj):
        if obj.user:
            return f"{obj.user.first_name} {obj.user.last_name}".strip()
        return ""
        
    def get_avatar(self, obj):
        if obj.user and obj.user.avatar:
            request = self.context.get("request")
            if request is not None:
                return request.build_absolute_uri(obj.user.avatar.url)
            return obj.user.avatar.url
        return None

    def get_name(self, obj):
        if obj.company_name: # Prioritize company name
            return obj.company_name
        if obj.user: # Fallback to user's full name
            return f"{obj.user.first_name} {obj.user.last_name}".strip()
        return obj.user.username if obj.user else ""



class ClientProfileAdminWriteSerializer(serializers.ModelSerializer):
    """Used by admins to update client profile details."""

    class Meta:
        model = ClientProfile
        fields = ["company_name", "country", "lifetime_value"]


class UserRegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True)
    company_name = serializers.CharField(required=False, allow_blank=True, default='')
    country = serializers.CharField(required=False, allow_blank=True, default='')
    role = serializers.ChoiceField(
        choices=[('normal', 'Normal'), ('buyer', 'Buyer'), ('seller', 'Seller'), ('both', 'Buyer & Seller')],
        default='buyer',
        required=False,
        help_text="Initial account role: buyer, seller, both, or normal"
    )

    class Meta:
        model = CustomUser
        fields = ["username", "email", "password", "first_name", "last_name", "company_name", "country", "role"]

    def validate(self, attrs):
        # AUTH_PASSWORD_VALIDATORS (risk R10). An unsaved user lets the similarity check
        # compare the password with the username, email and names.
        candidate = CustomUser(
            username=attrs.get("username", ""),
            email=attrs.get("email", ""),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        try:
            validate_password(attrs.get("password", ""), user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs

    def create(self, validated_data):
        company_name = validated_data.pop('company_name', '')
        country = validated_data.pop('country', '')
        password = validated_data.pop('password')
        role = validated_data.pop('role', 'buyer')
        
        user = CustomUser.objects.create_user(password=password, **validated_data)
        
        # Determine roles & profiles to create
        if role in ('buyer', 'both'):
            ClientProfile.objects.create(
                user=user,
                company_name=company_name,
                country=country
            )

        if role in ('seller', 'both'):
            SellerProfile.objects.create(
                user=user,
                display_name=f"{user.first_name} {user.last_name}".strip() or user.username
            )

        user.user_role = role
        user.active_role = 'seller' if role == 'seller' else 'buyer'
        user.save(update_fields=['user_role', 'active_role'])

        # Create a ChatThread for the new user
        ChatThread.objects.get_or_create(client=user)
        return user


class RoleSwitchSerializer(serializers.Serializer):
    active_role = serializers.ChoiceField(choices=[('buyer', 'Buyer Mode'), ('seller', 'Seller Mode')])

    def validate_active_role(self, value):
        user = self.context['request'].user
        if not user.is_both and user.user_role != value:
            # Check if profile exists for target role
            if value == 'seller' and not user.is_seller:
                raise serializers.ValidationError("You do not have a Seller Profile. Create a Seller Profile first.")
            if value == 'buyer' and not user.is_buyer:
                raise serializers.ValidationError("You do not have a Buyer Profile. Create a Buyer Profile first.")
        return value



class UserUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating user profile (including avatar)."""
    class Meta:
        model = CustomUser
        fields = ["first_name", "last_name", "email", "avatar", "username"]
        extra_kwargs = {
            "email": {"required": False},
            "first_name": {"required": False},
            "last_name": {"required": False},
            "avatar": {"required": False},
            "username": {"required": False}
        }
    
    def validate_username(self, value):
        # Check if username is being changed
        user = self.instance
        if user and user.username == value:
            return value
        # Check if username is unique
        if CustomUser.objects.filter(username=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value


class PasswordChangeSerializer(serializers.Serializer):
    # Optional only for accounts without a usable password (guest checkout); the view enforces it.
    old_password = serializers.CharField(required=False, allow_blank=True, write_only=True)
    new_password = serializers.CharField(required=True, write_only=True, min_length=8)
    confirm_password = serializers.CharField(required=True, write_only=True)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({"confirm_password": ["New passwords must match."]})
        try:
            validate_password(attrs['new_password'], user=self.context.get('user'))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs



# ─── Public seller profiles ──────────────────────────────────────────────────

def _seller_avatar_url(profile, request):
    user = profile.user
    if user and user.avatar:
        return request.build_absolute_uri(user.avatar.url) if request is not None else user.avatar.url
    return None


def _seller_name(profile):
    user = profile.user
    return profile.display_name or user.get_full_name() or user.username


class PublicSellerSerializer(serializers.ModelSerializer):
    """What anyone may see about a seller. An allow-list: never email, hourly rate, status or ids."""

    name = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()
    completed_projects = serializers.SerializerMethodField()
    services_count = serializers.SerializerMethodField()

    class Meta:
        model = SellerProfile
        fields = [
            "slug", "name", "title_headline", "bio", "skills", "languages", "seller_level",
            "rating", "reviews_count", "avatar_url", "joined_at", "timezone", "completed_projects",
            "services_count",
        ]
        read_only_fields = fields

    def get_name(self, obj):
        return _seller_name(obj)

    def get_avatar_url(self, obj):
        return _seller_avatar_url(obj, self.context.get("request"))

    def get_completed_projects(self, obj):
        annotated = getattr(obj, "completed_projects", None)
        if annotated is not None:
            return annotated
        from apps.users.services import completed_projects_count
        return completed_projects_count(obj)

    def get_services_count(self, obj):
        annotated = getattr(obj, "services_count", None)
        if annotated is not None:
            return annotated
        from apps.users.services import live_services_count
        return live_services_count(obj)


class PublicSellerCardSerializer(PublicSellerSerializer):
    """Directory card: no bio or languages."""

    class Meta(PublicSellerSerializer.Meta):
        fields = [
            "slug", "name", "title_headline", "skills", "seller_level",
            "rating", "reviews_count", "avatar_url", "joined_at", "completed_projects", "services_count",
        ]
        read_only_fields = fields


class SellerPublicProfileSerializer(serializers.ModelSerializer):
    """GET/PATCH /seller/profile/ — the seller edits their own public profile."""

    name = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()
    is_visible = serializers.SerializerMethodField()
    hidden_reason = serializers.SerializerMethodField()

    class Meta:
        model = SellerProfile
        fields = [
            "id", "slug", "display_name", "name", "title_headline", "bio", "skills", "languages",
            "is_public", "hidden_by_staff", "status", "seller_level", "rating", "reviews_count",
            "avatar_url", "is_visible", "hidden_reason",
        ]
        read_only_fields = [
            "id", "name", "hidden_by_staff", "status", "seller_level", "rating", "reviews_count",
            "avatar_url", "is_visible", "hidden_reason",
        ]
        extra_kwargs = {
            "display_name": {"max_length": 80},
            "title_headline": {"max_length": 120},
            "bio": {"max_length": 3000},
            # Validated by apps.users.services.validate_seller_slug, not the model field.
            "slug": {"validators": [], "required": False},
        }

    def get_name(self, obj):
        return _seller_name(obj)

    def get_avatar_url(self, obj):
        return _seller_avatar_url(obj, self.context.get("request"))

    def get_is_visible(self, obj):
        from apps.users.services import seller_visibility
        return seller_visibility(obj)[0]

    def get_hidden_reason(self, obj):
        from apps.users.services import seller_visibility
        return seller_visibility(obj)[1]

    def validate_slug(self, value):
        from apps.users.services import validate_seller_slug
        return validate_seller_slug(value, self.instance)

    def validate_skills(self, value):
        from apps.users.services import clean_skills
        return clean_skills(value)

    def validate_languages(self, value):
        from apps.users.services import clean_languages
        return clean_languages(value)


class AdminSellerProfileSerializer(SellerPublicProfileSerializer):
    """GET/PATCH /admin/sellers/<id>/ — staff may also set level, status and force-hide."""

    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta(SellerPublicProfileSerializer.Meta):
        fields = SellerPublicProfileSerializer.Meta.fields + ["username", "email", "hourly_rate", "joined_at"]
        read_only_fields = [
            "id", "name", "rating", "reviews_count", "avatar_url", "is_visible", "hidden_reason",
            "username", "email", "joined_at",
            # Opting in stays the seller's call; staff use hidden_by_staff.
            "is_public",
        ]


class PublicSellerContactSerializer(serializers.Serializer):
    """POST /public/sellers/<slug>/contact/ — becomes a Lead tagged to the seller."""

    client_name = serializers.CharField(max_length=255)
    client_email = serializers.EmailField()
    title = serializers.CharField(max_length=255)
    description = serializers.CharField(max_length=5000)
    estimated_budget = serializers.CharField(max_length=100, required=False, allow_blank=True)
