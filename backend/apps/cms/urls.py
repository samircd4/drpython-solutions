from django.urls import path
from .views import (
    PublicPortfolioListView,
    PublicPortfolioDetailView,
    PublicBlogListView,
    PublicBlogDetailView,
    PublicBlogLikeView,
    PublicBlogCommentListView,
    AdminTechTagListCreateView,
    AdminTechTagDetailView,
    AdminTechTagMergeView,
    AdminCmsImageUploadView,
    AdminBlogCommentListView,
    AdminBlogCommentDetailView,
    AdminPortfolioListCreateView,
    AdminPortfolioDetailView,
    AdminBlogListCreateView,
    AdminBlogDetailView,
)

urlpatterns = [
    # Public
    path("public/portfolio/", PublicPortfolioListView.as_view(), name="public_portfolio_list"),
    path("public/portfolio/<str:identifier>/", PublicPortfolioDetailView.as_view(), name="public_portfolio_detail"),
    path("public/blog/", PublicBlogListView.as_view(), name="public_blog_list"),
    path("public/blog/<str:identifier>/", PublicBlogDetailView.as_view(), name="public_blog_detail"),
    path("public/blog/<str:identifier>/like/", PublicBlogLikeView.as_view(), name="public_blog_like"),
    path("public/blog/<str:identifier>/comments/", PublicBlogCommentListView.as_view(), name="public_blog_comments"),

    # Admin CMS
    path("admin/cms/tags/", AdminTechTagListCreateView.as_view(), name="admin_tag_list"),
    path("admin/cms/tags/<int:pk>/", AdminTechTagDetailView.as_view(), name="admin_tag_detail"),
    path("admin/cms/tags/<int:pk>/merge/", AdminTechTagMergeView.as_view(), name="admin_tag_merge"),
    path("admin/cms/upload-image/", AdminCmsImageUploadView.as_view(), name="admin_cms_upload_image"),
    path("admin/cms/comments/<int:pk>/", AdminBlogCommentDetailView.as_view(), name="admin_blog_comment_detail"),
    path("admin/cms/portfolio/", AdminPortfolioListCreateView.as_view(), name="admin_portfolio_list"),
    path("admin/cms/portfolio/<str:id>/", AdminPortfolioDetailView.as_view(), name="admin_portfolio_detail"),
    path("admin/cms/blog/", AdminBlogListCreateView.as_view(), name="admin_blog_list"),
    path("admin/cms/blog/<str:id>/", AdminBlogDetailView.as_view(), name="admin_blog_detail"),
    path("admin/cms/blog/<str:id>/comments/", AdminBlogCommentListView.as_view(), name="admin_blog_comments"),
]
