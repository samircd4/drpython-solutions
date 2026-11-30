from rest_framework import serializers
from django.conf import settings
from .models import ServiceCategory, Service, ServiceReview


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
            'clientReviews', 'is_featured', 'is_published', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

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
            name = seller_profile.display_name or seller_profile.user.get_full_name() or seller_profile.user.username
            return {
                "name": name,
                "avatar": None,
                "level": seller_profile.seller_level,
                "rating": seller_profile.rating,
                "reviews": seller_profile.reviews_count,
                "seller_profile_id": seller_profile.id,
            }

        return {
            "name": obj.seller_name,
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


class ServiceWriteSerializer(serializers.ModelSerializer):
    """
    Write serializer for admin create/update.
    Excludes the FK 'category' field — category is stored as plain text
    in 'category_name'. This avoids 'Expected pk value, received str' errors.
    """
    class Meta:
        model = Service
        exclude = ['category']  # FK field — use category_name (CharField) instead
