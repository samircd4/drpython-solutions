from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.permissions import IsStaffUser
from .models import TechTag, PortfolioItem, BlogPost, BlogComment
from . import services
from .serializers import (
    AdminBlogCommentSerializer,
    AdminBlogPostSerializer,
    AdminTechTagSerializer,
    TechTagSerializer,
    PortfolioItemSerializer,
    PortfolioItemWriteSerializer,
    BlogPostSerializer,
    BlogPostWriteSerializer,
    BlogCommentSerializer,
)


def _filter_by_seller(queryset, request):
    """?seller=<slug> — only the author's items, and only while their profile is public."""
    seller = request.query_params.get("seller")
    if not seller:
        return queryset
    from apps.users.models import SellerProfile
    users = SellerProfile.objects.public().filter(slug=seller).values("user_id")
    return queryset.filter(author_id__in=users)


# ─── Public Endpoints ─────────────────────────────────────────────────────────

class PublicPortfolioListView(generics.ListAPIView):
    """GET /public/portfolio/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = PortfolioItemSerializer
    # filter against is_published so drafts don't leaking onto your public frontend
    queryset = PortfolioItem.objects.filter(is_published=True).prefetch_related("tags").all().order_by("-created_at")
    search_fields = ["title", "description", "challenge", "solution"]
    filterset_fields = ["tags__name", "category"]

    def get_queryset(self):
        return _filter_by_seller(super().get_queryset().select_related("author__seller_profile"), self.request)


class PublicPortfolioDetailView(APIView):
    """GET /public/portfolio/<slug_or_id>/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request, identifier):
        item = PortfolioItem.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            is_published=True
        ).prefetch_related("tags").first()

        if not item:
            return Response(
                {"detail": "Portfolio item not found."}, 
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = PortfolioItemSerializer(item, context={'request': request})
        return Response(serializer.data)


class PublicBlogListView(generics.ListAPIView):
    """GET /public/blog/ — only published posts."""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = BlogPostSerializer
    queryset = BlogPost.objects.filter(published=True).prefetch_related("tags").order_by("-published_at")
    search_fields = ["title", "content_markdown"]
    filterset_fields = ["tags__name"]

    def get_queryset(self):
        return _filter_by_seller(super().get_queryset().select_related("author__seller_profile"), self.request)


class PublicBlogDetailView(APIView):
    """GET /public/blog/<slug_or_id>/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request, identifier):
        post = BlogPost.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            published=True
        ).prefetch_related("tags").select_related("author").first()

        if not post:
            return Response(
                {"detail": "Blog post not found."}, 
                status=status.HTTP_404_NOT_FOUND
            )

        # Increment view count
        BlogPost.objects.filter(pk=post.pk).update(views_count=F('views_count') + 1)
        post.refresh_from_db()

        serializer = BlogPostSerializer(post, context={'request': request})
        return Response(serializer.data)


class PublicBlogLikeView(APIView):
    """POST /public/blog/<slug_or_id>/like/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, identifier):
        post = BlogPost.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            published=True
        ).first()

        if not post:
            return Response(
                {"detail": "Blog post not found."}, 
                status=status.HTTP_404_NOT_FOUND
            )

        action = request.data.get('action', 'like')
        if action == 'unlike':
            if post.likes_count > 0:
                BlogPost.objects.filter(pk=post.pk).update(likes_count=F('likes_count') - 1)
        else:
            BlogPost.objects.filter(pk=post.pk).update(likes_count=F('likes_count') + 1)

        post.refresh_from_db()
        return Response({"likes_count": post.likes_count})


class PublicBlogCommentListView(APIView):
    """GET/POST /public/blog/<slug_or_id>/comments/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    throttle_scope = 'blog_comment'

    def get_throttles(self):
        # Reading comments stays unlimited; only posting one is throttled.
        if self.request.method == 'POST':
            return [ScopedRateThrottle()]
        return []

    def get(self, request, identifier):
        post = BlogPost.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            published=True
        ).first()

        if not post:
            return Response(
                {"detail": "Blog post not found."}, 
                status=status.HTTP_404_NOT_FOUND
            )

        comments = post.comments.filter(is_approved=True, parent__isnull=True).select_related("author")
        serializer = BlogCommentSerializer(comments, many=True)
        return Response(serializer.data)

    def post(self, request, identifier):
        post = BlogPost.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            published=True
        ).first()

        if not post:
            return Response(
                {"detail": "Blog post not found."}, 
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = BlogCommentSerializer(data=request.data)
        if serializer.is_valid():
            # The avatar comes from this link, so only a signed-in request sets it (R22).
            author = request.user if request.user.is_authenticated else None
            serializer.save(post=post, author=author)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ─── Admin CMS Endpoints ──────────────────────────────────────────────────────

def _tags_with_counts():
    return TechTag.objects.annotate(
        portfolio_count=Count("portfolio_items", distinct=True),
        blog_count=Count("blog_posts", distinct=True),
    )


class AdminTechTagListCreateView(generics.ListCreateAPIView):
    """GET/POST /admin/cms/tags/ (GET includes portfolio_count and blog_count)"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = AdminTechTagSerializer

    def get_queryset(self):
        return _tags_with_counts().order_by("name")


class AdminTechTagDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /admin/cms/tags/<pk>/ (rename refuses case-insensitive duplicates)"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = AdminTechTagSerializer

    def get_queryset(self):
        return _tags_with_counts()


class AdminTechTagMergeView(APIView):
    """POST /admin/cms/tags/<pk>/merge/ {"into": <tag id>} — retag everything, delete this tag."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, pk):
        source = get_object_or_404(TechTag, pk=pk)
        into = request.data.get("into")
        if not str(into or "").isdigit():
            return Response({"into": ["Pick the tag to merge into."]}, status=status.HTTP_400_BAD_REQUEST)
        target = get_object_or_404(TechTag, pk=int(into))
        services.merge_tags(source, target)
        return Response(AdminTechTagSerializer(_tags_with_counts().get(pk=target.pk)).data)


class AdminCmsImageUploadView(APIView):
    """POST /admin/cms/upload-image/ (multipart `file`). JPEG/PNG/WebP/GIF up to 5 MB."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file_url = services.save_cms_image(request.FILES.get("file") or request.FILES.get("image"))
        abs_url = request.build_absolute_uri(file_url)
        # Same keys as the old shared upload view, so existing callers keep working.
        return Response(
            {"url": file_url, "file_url": file_url, "path": file_url, "image_url": abs_url, "abs_url": abs_url},
            status=status.HTTP_201_CREATED,
        )


class AdminBlogCommentListView(generics.ListAPIView):
    """GET /admin/cms/blog/<id>/comments/ — every comment on the post, hidden ones included."""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = AdminBlogCommentSerializer
    pagination_class = None

    def get_queryset(self):
        post = get_object_or_404(BlogPost, id=self.kwargs["id"])
        return post.comments.all().order_by("-created_at")


class AdminBlogCommentDetailView(generics.UpdateAPIView, generics.DestroyAPIView):
    """PATCH /admin/cms/comments/<pk>/ {"is_approved": bool} · DELETE (replies go with it)"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = AdminBlogCommentSerializer
    queryset = BlogComment.objects.all()
    http_method_names = ["patch", "delete", "options"]

    def perform_update(self, serializer):
        approved = serializer.validated_data.get("is_approved", serializer.instance.is_approved)
        services.set_comment_approved(serializer.instance, approved)


class AdminPortfolioListCreateView(generics.ListCreateAPIView):
    """GET/POST /admin/cms/portfolio/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    queryset = PortfolioItem.objects.prefetch_related("tags").select_related("author").order_by("-created_at")
    search_fields = ["title", "client_name", "id"]
    filterset_fields = ["category", "is_published"]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return PortfolioItemWriteSerializer
        return PortfolioItemSerializer


class AdminPortfolioDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /admin/cms/portfolio/<id>/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    queryset = PortfolioItem.objects.prefetch_related("tags").all()
    lookup_field = "id"

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return PortfolioItemWriteSerializer
        return PortfolioItemSerializer


class AdminBlogListCreateView(generics.ListCreateAPIView):
    """GET/POST /admin/cms/blog/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    queryset = (
        BlogPost.objects.prefetch_related("tags")
        .select_related("author")
        .annotate(
            comments_total=Count("comments", distinct=True),
            comments_hidden=Count("comments", filter=Q(comments__is_approved=False), distinct=True),
        )
        .order_by("-created_at")
    )
    search_fields = ["title"]
    filterset_fields = ["published"]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return BlogPostWriteSerializer
        return AdminBlogPostSerializer

    def perform_create(self, serializer):
        post = serializer.save(author=self.request.user)
        # Auto-set published_at when publishing immediately
        if post.published and not post.published_at:
            post.published_at = timezone.now()
            post.save(update_fields=["published_at"])


class AdminBlogDetailView(generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE /admin/cms/blog/<id>/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    queryset = BlogPost.objects.prefetch_related("tags").select_related("author").all()
    lookup_field = "id"

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return BlogPostWriteSerializer
        return AdminBlogPostSerializer

    def perform_update(self, serializer):
        post = serializer.save()
        # Auto-set published_at when toggling published on
        if post.published and not post.published_at:
            post.published_at = timezone.now()
            post.save(update_fields=["published_at"])