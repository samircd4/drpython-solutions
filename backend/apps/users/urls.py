from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    CustomTokenObtainPairSerializer,
    CustomTokenRefreshView,
    CustomTokenObtainPairView,
    DemoLoginView,
    UserRegisterView,
    UserMeView,
    UserTimezoneView,
    AdminClientListView,
    AdminClientDetailView,
    AdminSellerListView,
    AdminSellerDetailView,
    CheckUsernameView,
    PasswordChangeView,
    OTPGenerateView,
    OTPVerifyView,
    OTPDisableView,
    ActiveSessionsListView,
    RevokeSessionView,
    RevokeAllSessionsView,
    LogoutView,
    GoogleAuthView,
    SwitchRoleView,
    BecomeSellerView,
    BecomeBuyerView,
)
from .seller_views import (
    SellerStatsView,
    SellerProjectListView,
    SellerProjectDetailView,
    SellerProjectReviewView,
    SellerProjectActionView,
    SellerMilestoneCreateView,
    SellerMilestoneDetailView,
    SellerProjectFileCreateView,
    SellerProjectFileDetailView,
    SellerProposalCreateView,
    SellerProposalDetailView,
    SellerProposalSendView,
    SellerInvoiceCreateView,
    SellerInvoiceDetailView,
    SellerInvoiceSendView,
    SellerInvoiceItemListCreateView,
    SellerInvoiceItemDetailView,
    SellerServiceListCreateView,
    SellerServiceDetailView,
    SellerServiceImageUploadView,
    SellerPortfolioListCreateView,
    SellerPortfolioDetailView,
    SellerBlogListCreateView,
    SellerBlogDetailView,
    SellerTagListView,
    SellerPublicProfileView,
    SellerLeadListView,
)
from .public_views import (
    PublicSellerListView,
    PublicSellerFacetsView,
    PublicSellerDetailView,
    PublicSellerReviewListView,
    PublicSellerContactView,
)

urlpatterns = [
    # Auth
    path("auth/token/", CustomTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("auth/token/refresh/", CustomTokenRefreshView.as_view(), name="token_refresh"),
    path("auth/demo-login/", DemoLoginView.as_view(), name="demo_login"),  # TODO: Remove before production launch
    path("auth/register/", UserRegisterView.as_view(), name="user_register"),
    path("auth/me/", UserMeView.as_view(), name="user_me"),
    path("auth/timezone/", UserTimezoneView.as_view(), name="user_timezone"),
    path("auth/check-username/", CheckUsernameView.as_view(), name="check_username"),
    path("auth/change-password/", PasswordChangeView.as_view(), name="change_password"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/google/", GoogleAuthView.as_view(), name="google_auth"),

    # Role Management & Profile Activation
    path("auth/switch-role/", SwitchRoleView.as_view(), name="switch_role"),
    path("auth/become-seller/", BecomeSellerView.as_view(), name="become_seller"),
    path("auth/become-buyer/", BecomeBuyerView.as_view(), name="become_buyer"),

    # Seller Dashboard Endpoints
    path("seller/stats/", SellerStatsView.as_view(), name="seller_stats"),
    path("seller/projects/", SellerProjectListView.as_view(), name="seller_projects_list"),
    path("seller/projects/<str:id>/", SellerProjectDetailView.as_view(), name="seller_project_detail"),
    path("seller/projects/<str:id>/review/", SellerProjectReviewView.as_view(), name="seller_project_review"),
    path("seller/projects/<str:id>/approve/", SellerProjectActionView.as_view(), {"action": "approve"}, name="seller_project_approve"),
    path("seller/projects/<str:id>/decline/", SellerProjectActionView.as_view(), {"action": "decline"}, name="seller_project_decline"),
    path("seller/projects/<str:id>/deliver/", SellerProjectActionView.as_view(), {"action": "deliver"}, name="seller_project_deliver"),
    path("seller/projects/<str:id>/milestones/", SellerMilestoneCreateView.as_view(), name="seller_milestone_create"),
    path("seller/projects/<str:id>/milestones/<int:pk>/", SellerMilestoneDetailView.as_view(), name="seller_milestone_detail"),
    path("seller/projects/<str:id>/files/", SellerProjectFileCreateView.as_view(), name="seller_file_create"),
    path("seller/projects/<str:id>/files/<int:pk>/", SellerProjectFileDetailView.as_view(), name="seller_file_detail"),
    path("seller/projects/<str:id>/proposals/", SellerProposalCreateView.as_view(), name="seller_proposal_create"),
    path("seller/projects/<str:id>/proposals/<int:pk>/", SellerProposalDetailView.as_view(), name="seller_proposal_detail"),
    path("seller/projects/<str:id>/proposals/<int:pk>/send/", SellerProposalSendView.as_view(), name="seller_proposal_send"),
    path("seller/projects/<str:id>/invoices/", SellerInvoiceCreateView.as_view(), name="seller_invoice_create"),
    path("seller/projects/<str:id>/invoices/<int:pk>/", SellerInvoiceDetailView.as_view(), name="seller_invoice_detail"),
    path("seller/projects/<str:id>/invoices/<int:pk>/send/", SellerInvoiceSendView.as_view(), name="seller_invoice_send"),
    path("seller/projects/<str:project_id>/invoices/<int:invoice_id>/items/", SellerInvoiceItemListCreateView.as_view(), name="seller_invoice_item_list"),
    path("seller/projects/<str:project_id>/invoices/<int:invoice_id>/items/<int:pk>/", SellerInvoiceItemDetailView.as_view(), name="seller_invoice_item_detail"),
    path("seller/services/", SellerServiceListCreateView.as_view(), name="seller_services_list"),
    # Before <str:id>/, or "upload-image" would be read as a service id.
    path("seller/services/upload-image/", SellerServiceImageUploadView.as_view(), name="seller_service_upload_image"),
    path("seller/services/<str:id>/", SellerServiceDetailView.as_view(), name="seller_service_detail"),
    path("seller/portfolio/", SellerPortfolioListCreateView.as_view(), name="seller_portfolio_list"),
    path("seller/portfolio/<str:id>/", SellerPortfolioDetailView.as_view(), name="seller_portfolio_detail"),
    path("seller/blog/", SellerBlogListCreateView.as_view(), name="seller_blog_list"),
    path("seller/blog/<str:id>/", SellerBlogDetailView.as_view(), name="seller_blog_detail"),
    path("seller/tags/", SellerTagListView.as_view(), name="seller_tag_list"),
    path("seller/profile/", SellerPublicProfileView.as_view(), name="seller_public_profile"),
    path("seller/leads/", SellerLeadListView.as_view(), name="seller_lead_list"),

    # Public seller profiles ("facets" is a reserved slug, so it can't shadow a seller)
    path("public/sellers/", PublicSellerListView.as_view(), name="public_seller_list"),
    path("public/sellers/facets/", PublicSellerFacetsView.as_view(), name="public_seller_facets"),
    path("public/sellers/<slug:slug>/", PublicSellerDetailView.as_view(), name="public_seller_detail"),
    path("public/sellers/<slug:slug>/reviews/", PublicSellerReviewListView.as_view(), name="public_seller_reviews"),
    path("public/sellers/<slug:slug>/contact/", PublicSellerContactView.as_view(), name="public_seller_contact"),

    # Two-Factor Authentication
    path("auth/otp/generate/", OTPGenerateView.as_view(), name="otp_generate"),
    path("auth/otp/verify/", OTPVerifyView.as_view(), name="otp_verify"),
    path("auth/otp/disable/", OTPDisableView.as_view(), name="otp_disable"),

    # Active Sessions
    path("auth/sessions/", ActiveSessionsListView.as_view(), name="active_sessions"),
    path("auth/sessions/<int:id>/revoke/", RevokeSessionView.as_view(), name="revoke_session"),
    path("auth/sessions/revoke-all/", RevokeAllSessionsView.as_view(), name="revoke_all_sessions"),

    # Admin Clients & Sellers
    path("admin/clients/", AdminClientListView.as_view(), name="admin_client_list"),
    path("admin/clients/<str:id>/", AdminClientDetailView.as_view(), name="admin_client_detail"),
    path("admin/sellers/", AdminSellerListView.as_view(), name="admin_seller_list"),
    path("admin/sellers/<str:id>/", AdminSellerDetailView.as_view(), name="admin_seller_detail"),
]


