from rest_framework import serializers
from apps.users.models import CustomUser
from .models import TechTag, PortfolioItem, BlogPost, BlogComment


class TechTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = TechTag
        fields = ["id", "name"]
        read_only_fields = ["id"]


class PortfolioItemSerializer(serializers.ModelSerializer):
    tags = TechTagSerializer(many=True, read_only=True)
    # use_url=True outputs an absolute URL string for Next.js image handling
    image = serializers.ImageField(use_url=True, allow_null=True, required=False)
    author_username = serializers.CharField(source="author.username", read_only=True)
    author_full_name = serializers.SerializerMethodField()
    author_avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = PortfolioItem
        fields = [
            "id", "title", "slug", "category", "client_name", "author_username",
            "author_full_name", "author_avatar_url", "description", "challenge", 
            "solution", "content_markdown", "cover_image_url", "image", 
            "technologies", "tags", "impact_metric", "live_url", "github_url", 
            "created_at", "is_published",
        ]
        read_only_fields = ["id", "created_at"]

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

    class Meta:
        model = PortfolioItem
        fields = [
            "title", "slug", "category", "client_name", 
            "description", "challenge", "solution", "content_markdown", 
            "cover_image_url", "image", "technologies", "tags", 
            "impact_metric", "live_url", "github_url", "is_published",
        ]


class BlogCommentSerializer(serializers.ModelSerializer):
    replies = serializers.SerializerMethodField()
    author_avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = BlogComment
        fields = ["id", "author_name", "author_email", "content", "parent", "created_at", "replies", "author_avatar_url"]
        read_only_fields = ["id", "created_at", "replies", "author_avatar_url"]

    def get_replies(self, obj):
        if obj.replies.exists():
            return BlogCommentSerializer(obj.replies.filter(is_approved=True).order_by("created_at"), many=True).data
        return []

    def get_author_avatar_url(self, obj):
        if obj.author_email:
            user = CustomUser.objects.filter(email__iexact=obj.author_email).first()
            if user and user.avatar:
                return user.avatar.url
        name = obj.author_name or "Engineer"
        return f"https://ui-avatars.com/api/?name={name}&background=0d9488&color=fff&bold=true"


class BlogPostSerializer(serializers.ModelSerializer):
    tags = TechTagSerializer(many=True, read_only=True)
    author_username = serializers.CharField(source="author.username", read_only=True)
    author_avatar_url = serializers.SerializerMethodField()
    featured_image = serializers.ImageField(use_url=True, allow_null=True, required=False)
    read_time_minutes = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta:
        model = BlogPost
        fields = [
            "id", "title", "slug", "content_markdown", "featured_image",
            "author_username", "author_avatar_url", "published", "published_at",
            "tags", "created_at", "read_time_minutes", "views_count",
            "likes_count", "comments_count"
        ]
        read_only_fields = ["id", "created_at", "views_count", "likes_count"]

    def get_author_avatar_url(self, obj):
        if obj.author and obj.author.avatar:
            return obj.author.avatar.url
        name = obj.author.get_full_name() if obj.author else "Dr. Python"
        if not name:
            name = obj.author.username if obj.author else "Dr. Python"
        return f"https://ui-avatars.com/api/?name={name}&background=0d9488&color=fff&bold=true"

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

    class Meta:
        model = BlogPost
        fields = [
            "title", "slug", "content_markdown", "featured_image",
            "published", "published_at", "tags",
        ]