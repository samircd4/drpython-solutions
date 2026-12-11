from rest_framework import serializers
from django.conf import settings
from .models import ServiceCategory, Service, ServiceReview
from . import services as service_rules


def _build_abs_url(path, request=None):
    """
    Build an absolute URL for a media file path.
    - If path contains /media/, strip domain/localhost prefix so it routes through current request host.
    - Already absolute (http/https)  → return as-is
    - /media/... paths               → prepend backend origin
    - /images/... or other /...      → return as-is (Next.js public dir)
    """
    if not path:
        return None
    s = str(path)

    # Normalize any hardcoded domain/localhost /media/ URLs back to relative /media/
    if "/media/" in s:
        idx = s.find("/media/")
        s = s[idx:]

    if s.startswith(('http://', 'https://')):
        return s
    if s.startswith('/media/'):
        if request:
            return request.build_absolute_uri(s)
        base = getattr(settings, 'BACKEND_BASE_URL', '').rstrip('/')
        return f"{base}{s}" if base else s
    # Next.js public asset or unknown relative path — leave as-is
    return s


class ServiceCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceCategory
        fields = ['id', 'name', 'slug', 'category_type', 'description']


class ServiceReviewSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='client_name')
    image = serializers.SerializerMethodField()
    
    class Meta:
        model = ServiceReview
        fields = ['id', 'name', 'text', 'rating', 'date_text', 'budget', 'duration', 'image']

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.client_avatar:
            return _build_abs_url(obj.client_avatar.url, request)
        if obj.image_url:
            return _build_abs_url(obj.image_url, request)
        return None


class ServiceSerializer(serializers.ModelSerializer):
    seller = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    gallery = serializers.SerializerMethodField()
    clientReviews = ServiceReviewSerializer(source='client_reviews', many=True, read_only=True)
    aboutService = serializers.CharField(source='about_service', required=False, allow_blank=True)
    longDescription = serializers.CharField(source='long_description', required=False, allow_blank=True)
    category = serializers.CharField(source='category_name', required=False, allow_blank=True)
    isNew = serializers.BooleanField(source='is_new', required=False)
    delivery = serializers.CharField(source='delivery_time', required=False, allow_blank=True)
    views = serializers.IntegerField(source='views_count', required=False)

    price = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = [
            'id', 'title', 'slug', 'category', 'seller', 'rating', 
            'reviews_count', 'price', 'image', 'cover_image_url', 'gallery', 'badges', 
            'isNew', 'delivery', 'views', 'description', 'longDescription', 
            'aboutService', 'features', 'roadmap', 'faqs', 'tiers', 
            'clientReviews', 'is_featured', 'is_published', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_price(self, obj):
        if not obj.tiers or not isinstance(obj.tiers, dict):
            return 0
        prices = []
        for tier_data in obj.tiers.values():
            if isinstance(tier_data, dict) and "price" in tier_data:
                try:
                    prices.append(float(str(tier_data["price"]).replace('$', '').strip()))
                except (ValueError, TypeError):
                    pass
        return min(prices) if prices else 0

    def get_seller(self, obj):
        seller_profile = obj.seller_profile
        if seller_profile:
            from apps.users.services import public_seller_slug
            name = seller_profile.display_name or seller_profile.user.get_full_name() or seller_profile.user.username
            avatar = seller_profile.user.avatar
            return {
                "name": name,
                "avatar": _build_abs_url(avatar.url, self.context.get('request')) if avatar else None,
                "level": seller_profile.seller_level,
                "rating": seller_profile.rating,
                "reviews": seller_profile.reviews_count,
                "seller_profile_id": seller_profile.id,
                # Set only while the seller's profile page is public; the UI links to /sellers/<slug>.
                "slug": public_seller_slug(seller_profile),
            }

        return {
            "name": obj.seller_name,
            "slug": None,
            "avatar": None,
            "level": obj.seller_level,
            "rating": obj.rating,
            "reviews": obj.reviews_count,
            "seller_profile_id": None,
        }

    def get_image(self, obj):
        request = self.context.get('request')
        if obj.cover_image:
            return _build_abs_url(obj.cover_image.url, request)
        if obj.cover_image_url:
            return _build_abs_url(obj.cover_image_url, request)
        return "/images/service-code.png"

    def get_gallery(self, obj):
        request = self.context.get('request')
        result = []
        for item in (obj.gallery or []):
            if not item or str(item).startswith('blob:'):
                continue
            result.append(_build_abs_url(str(item), request))
        return result


class SellerServiceWriteSerializer(serializers.ModelSerializer):
    """Create/update a listing from the service editor (seller endpoints).

    Only the editor's fields are writable. Ownership, rating, review count, views, slug,
    featured, badges, publishing and the review status are never taken from the request:
    staff publish a seller's listing by approving it (services.review_service). The JSON fields are validated
    and normalised in apps/services/services.py.
    """
    title = serializers.CharField(max_length=255, trim_whitespace=True)
    category_name = serializers.CharField(max_length=100, trim_whitespace=True)
    delivery_time = serializers.CharField(max_length=100, trim_whitespace=True)
    description = serializers.CharField(max_length=500, allow_blank=True, required=False)
    long_description = serializers.CharField(max_length=20000, allow_blank=True, required=False)
    # An http(s) URL or a site path (/media/…, /images/…): services.clean_image_ref.
    cover_image_url = serializers.CharField(max_length=500, allow_blank=True, required=False)
    gallery = serializers.ListField(
        child=serializers.CharField(max_length=500),
        max_length=service_rules.MAX_GALLERY_IMAGES,
        required=False,
        error_messages={"max_length": f"Add at most {service_rules.MAX_GALLERY_IMAGES} gallery images."},
    )
    features = serializers.JSONField(required=False)
    faqs = serializers.JSONField(required=False)
    roadmap = serializers.JSONField(required=False)
    tiers = serializers.JSONField()

    class Meta:
        model = Service
        fields = [
            'id', 'slug', 'title', 'category_name', 'delivery_time', 'description', 'long_description',
            'features', 'faqs', 'roadmap', 'tiers', 'cover_image_url', 'gallery',
        ]
        read_only_fields = ['id', 'slug']

    def validate_cover_image_url(self, value):
        return service_rules.clean_image_ref(value)

    def validate_gallery(self, value):
        return [service_rules.clean_image_ref(v) for v in value if (v or "").strip()]

    def validate_features(self, value):
        return service_rules.clean_string_list(value, "features", "Highlights")

    def validate_faqs(self, value):
        return service_rules.clean_faqs(value)

    def validate_roadmap(self, value):
        return service_rules.clean_roadmap(value)

    def validate_tiers(self, value):
        return service_rules.clean_tiers(value)


class ServiceWriteSerializer(SellerServiceWriteSerializer):
    """Create/update a listing from the admin editor: the seller fields plus featured and badges."""
    badges = serializers.JSONField(required=False)

    class Meta(SellerServiceWriteSerializer.Meta):
        fields = SellerServiceWriteSerializer.Meta.fields + ['is_published', 'is_featured', 'badges']

    def validate_badges(self, value):
        return service_rules.clean_string_list(value, "badges", "Badges")

    def validate_is_published(self, value):
        service = self.instance
        if value and service is not None and service.approval_status != Service.Approval.APPROVED:
            raise serializers.ValidationError("Approve this service before publishing it.")
        return value


class ManagedServiceSerializer(ServiceSerializer):
    """Admin and seller reads: the public fields plus the review status."""
    seller_username = serializers.CharField(source='seller_user.username', read_only=True, default=None)

    class Meta(ServiceSerializer.Meta):
        fields = ServiceSerializer.Meta.fields + [
            'approval_status', 'review_note', 'submitted_at', 'reviewed_at', 'seller_username',
        ]


class AdminServiceSerializer(ManagedServiceSerializer):
    """Admin reads: also `orders_count`, the sales (paid orders that weren't cancelled), annotated by
    AdminServiceViewSet."""
    orders_count = serializers.IntegerField(read_only=True, default=0)

    class Meta(ManagedServiceSerializer.Meta):
        fields = ManagedServiceSerializer.Meta.fields + ['orders_count']


class ServiceReviewDecisionSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["approve", "reject"])
    note = serializers.CharField(required=False, allow_blank=True, max_length=2000)
