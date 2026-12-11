from urllib.parse import quote

from rest_framework import serializers
from .models import TechTag, PortfolioItem, BlogPost, BlogComment
from .services import MAX_GALLERY_IMAGES, MAX_TAG_LENGTH, MAX_TAGS_PER_ENTRY, resolve_tag_names


def _abs_url(url, request=None):
    """Stored URL → absolute URL. Absolute URLs pass through; /media/… paths get the API host."""
    if not url or not isinstance(url, str):
        return None
    url = url.strip()
    if not url or url.startswith("blob:"):
        return None
    if url.startswith(("http://", "https://")):
        return url
    if url.startswith("/") and request is not None:
        return request.build_absolute_uri(url)
    return url



def _author_seller_slug(user):
    """The author's /sellers/<slug> while their profile is public, else None."""
    if not user or not hasattr(user, "seller_profile"):
        return None
    from apps.users.services import public_seller_slug
    return public_seller_slug(user.seller_profile)

class GalleryMixin:
    """Read: `gallery` as absolute URLs, blanks and blob: previews dropped."""

    def get_gallery(self, obj):
        request = self.context.get("request")
        return [u for u in (_abs_url(x, request) for x in (obj.gallery or [])) if u]


def gallery_write_field():
    return serializers.ListField(
        child=serializers.URLField(max_length=500),
        max_length=MAX_GALLERY_IMAGES,
        required=False,
        error_messages={"max_length": f"Add at most {MAX_GALLERY_IMAGES} gallery images."},
    )


class TechTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = TechTag
        fields = ["id", "name"]
        read_only_fields = ["id"]

    def validate_name(self, value):
        name = value.strip()
        if not name:
            raise serializers.ValidationError("Enter a tag name.")
        clash = TechTag.objects.filter(name__iexact=name)
        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError(f'A tag named "{clash.first().name}" already exists. Merge into it instead.')
        return name


class AdminTechTagSerializer(TechTagSerializer):
    """Tag with usage counts (annotated on the admin list queryset)."""
    portfolio_count = serializers.IntegerField(read_only=True, default=0)
    blog_count = serializers.IntegerField(read_only=True, default=0)

    class Meta(TechTagSerializer.Meta):
        fields = ["id", "name", "portfolio_count", "blog_count"]


class PortfolioItemSerializer(GalleryMixin, serializers.ModelSerializer):
    tags = TechTagSerializer(many=True, read_only=True)
    gallery = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    # use_url=True outputs an absolute URL string for Next.js image handling
    image = serializers.ImageField(use_url=True, allow_null=True, required=False)
    author_username = serializers.CharField(source="author.username", read_only=True)
    author_full_name = serializers.SerializerMethodField()
    author_avatar_url = serializers.SerializerMethodField()
    author_seller_slug = serializers.SerializerMethodField()

    class Meta:
        model = PortfolioItem
        fields = [
            "id", "title", "slug", "category", "client_name", "author_username",
            "author_full_name", "author_avatar_url", "author_seller_slug", "description", "challenge", 
            "solution", "content_markdown", "cover_image_url", "image", 
            "technologies", "tags", "impact_metric", "live_url", "github_url", 
            "created_at", "updated_at", "is_published", "gallery", "cover_url",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def get_cover_url(self, obj):
        """Uploaded file first, then the URL set in the editor."""
        request = self.context.get("request")
        if obj.image:
            return _abs_url(obj.image.url, request)
        return _abs_url(obj.cover_image_url, request)

    def get_author_seller_slug(self, obj):
        return _author_seller_slug(obj.author)

    def get_author_full_name(self, obj):
        if obj.author:
            return obj.author.get_full_name() or obj.author.username
        return "DrPython Team"

    def get_author_avatar_url(self, obj):
        if obj.author and obj.author.avatar:
            return obj.author.avatar.url
        name = self.get_author_full_name(obj)
        return f"https://ui-avatars.com/api/?name={name}&background=0d9488&color=fff&bold=true"



class PortfolioItemWriteSerializer(serializers.ModelSerializer):
    tags = serializers.SlugRelatedField(
        many=True, slug_field="name",
        queryset=TechTag.objects.all(), required=False,
    )
    gallery = gallery_write_field()

    class Meta:
        model = PortfolioItem
        fields = [
            "title", "slug", "category", "client_name", 
            "description", "challenge", "solution", "content_markdown", 
            "cover_image_url", "image", "technologies", "tags", 
            "impact_metric", "live_url", "github_url", "is_published", "gallery",
        ]


class BlogCommentSerializer(serializers.ModelSerializer):
    replies = serializers.SerializerMethodField()
    author_avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = BlogComment
        fields = ["id", "author_name", "author_email", "content", "parent", "created_at", "replies", "author_avatar_url"]
        read_only_fields = ["id", "created_at", "replies", "author_avatar_url"]
        # Public shape: the email is accepted on POST (moderation, avatar lookup)
        # but never returned (R20). Staff see it via AdminBlogCommentSerializer.
        extra_kwargs = {"author_email": {"write_only": True}}

    def get_replies(self, obj):
        if obj.replies.exists():
            replies = obj.replies.filter(is_approved=True).select_related("author").order_by("created_at")
            return BlogCommentSerializer(replies, many=True).data
        return []

    def get_author_avatar_url(self, obj):
        # Only the member who posted while signed in, never a match on the typed email (R22).
        if obj.author_id and obj.author.avatar:
            return obj.author.avatar.url
        name = quote(obj.author_name or "Engineer", safe="")
        return f"https://ui-avatars.com/api/?name={name}&background=0d9488&color=fff&bold=true"


class BlogPostSerializer(GalleryMixin, serializers.ModelSerializer):
    tags = TechTagSerializer(many=True, read_only=True)
    gallery = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    author_username = serializers.CharField(source="author.username", read_only=True)
    author_avatar_url = serializers.SerializerMethodField()
    author_seller_slug = serializers.SerializerMethodField()
    featured_image = serializers.ImageField(use_url=True, allow_null=True, required=False)
    read_time_minutes = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta:
        model = BlogPost
        fields = [
            "id", "title", "slug", "content_markdown", "featured_image",
            "cover_image_url", "cover_url", "gallery",
            "author_username", "author_avatar_url", "author_seller_slug", "published", "published_at",
            "tags", "created_at", "updated_at", "read_time_minutes", "views_count",
            "likes_count", "comments_count"
        ]
        read_only_fields = ["id", "created_at", "updated_at", "views_count", "likes_count"]

    def get_author_seller_slug(self, obj):
        return _author_seller_slug(obj.author)

    def get_author_avatar_url(self, obj):
        if obj.author and obj.author.avatar:
            return obj.author.avatar.url
        name = obj.author.get_full_name() if obj.author else "Dr Python"
        if not name:
            name = obj.author.username if obj.author else "Dr Python"
        return f"https://ui-avatars.com/api/?name={name}&background=0d9488&color=fff&bold=true"

    def get_cover_url(self, obj):
        """Uploaded featured_image first, then the URL set in the editor."""
        request = self.context.get("request")
        if obj.featured_image:
            return _abs_url(obj.featured_image.url, request)
        return _abs_url(obj.cover_image_url, request)

    def get_read_time_minutes(self, obj):
        text = obj.content_markdown or ""
        words = len(text.split())
        return max(1, round(words / 200))

    def get_comments_count(self, obj):
        return obj.comments.filter(is_approved=True).count()


class BlogPostWriteSerializer(serializers.ModelSerializer):
    tags = serializers.SlugRelatedField(
        many=True, slug_field="name",
        queryset=TechTag.objects.all(), required=False,
    )
    gallery = gallery_write_field()

    class Meta:
        model = BlogPost
        fields = [
            "title", "slug", "content_markdown", "featured_image",
            "cover_image_url", "gallery",
            "published", "published_at", "tags",
        ]

class SellerBlogPostWriteSerializer(BlogPostWriteSerializer):
    """Seller create/edit of their own post. Unlike staff, sellers can't manage tags, so `tags`
    is a list of names and any name without a tag yet becomes one (services.resolve_tag_names).
    Responds in the read shape (BlogPostSerializer)."""
    tags = serializers.ListField(
        child=serializers.CharField(max_length=MAX_TAG_LENGTH, allow_blank=True),
        max_length=MAX_TAGS_PER_ENTRY,
        required=False,
    )

    def create(self, validated_data):
        names = validated_data.pop("tags", None)
        post = super().create(validated_data)
        if names is not None:
            post.tags.set(resolve_tag_names(names))
        return post

    def update(self, instance, validated_data):
        names = validated_data.pop("tags", None)
        post = super().update(instance, validated_data)
        if names is not None:
            post.tags.set(resolve_tag_names(names))
        return post

    def to_representation(self, instance):
        return BlogPostSerializer(instance, context=self.context).data


class AdminBlogPostSerializer(BlogPostSerializer):
    """Admin list/detail: adds moderation counts (annotated on the admin queryset when listing)."""
    comments_total = serializers.SerializerMethodField()
    comments_hidden = serializers.SerializerMethodField()
    author_full_name = serializers.SerializerMethodField()

    class Meta(BlogPostSerializer.Meta):
        fields = BlogPostSerializer.Meta.fields + ["comments_total", "comments_hidden", "author_full_name"]

    def get_author_full_name(self, obj):
        # The admin Content table's Seller column (portfolio items already carry this field).
        return (obj.author.get_full_name() or obj.author.username) if obj.author else "DrPython Team"

    def get_comments_total(self, obj):
        value = getattr(obj, "comments_total", None)
        return value if value is not None else obj.comments.count()

    def get_comments_hidden(self, obj):
        value = getattr(obj, "comments_hidden", None)
        return value if value is not None else obj.comments.filter(is_approved=False).count()


class AdminBlogCommentSerializer(serializers.ModelSerializer):
    """Flat comment for moderation. Only `is_approved` can be changed."""

    class Meta:
        model = BlogComment
        fields = ["id", "post", "parent", "author_name", "author_email", "content", "is_approved", "created_at"]
        read_only_fields = ["id", "post", "parent", "author_name", "author_email", "content", "created_at"]
