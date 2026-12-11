from django.urls import path
from .views import (
    AdminStatsView,
    AdminActivityFeedView,
    AdminProjectListCreateView,
    AdminProjectDetailView,
    AdminProjectApproveView,
    AdminProjectDeclineView,
    ClientProjectAcceptDeliveryView,
    AdminMilestoneCreateView,
    AdminMilestoneUpdateView,
    AdminProjectAddNoteView,
    AdminProjectNoteDeleteView,
    AdminProjectFileCreateView,
    AdminProjectFileDeleteView,
    ClientProjectListView,
    ClientProjectDetailView,
    ClientProjectFileDetailView,
    ClientProjectReviewView,
    AdminReviewListView,
    AdminReviewDetailView,
)

urlpatterns = [
    # Admin Stats & Activity
    path("admin/stats/", AdminStatsView.as_view(), name="admin_stats"),
    path("admin/activity/", AdminActivityFeedView.as_view(), name="admin_activity"),

    # Admin Reviews
    path("admin/reviews/", AdminReviewListView.as_view(), name="admin_review_list"),
    path("admin/reviews/<str:review_id>/", AdminReviewDetailView.as_view(), name="admin_review_detail"),

    # Admin Projects
    path("admin/projects/", AdminProjectListCreateView.as_view(), name="admin_project_list"),

    path("admin/projects/<str:id>/", AdminProjectDetailView.as_view(), name="admin_project_detail"),
    path("admin/projects/<str:id>/approve/", AdminProjectApproveView.as_view(), name="admin_project_approve"),
    path("admin/projects/<str:id>/decline/", AdminProjectDeclineView.as_view(), name="admin_project_decline"),

    # Admin Milestones
    path("admin/projects/<str:project_id>/milestones/", AdminMilestoneCreateView.as_view(), name="admin_milestone_create"),
    path("admin/projects/<str:project_id>/milestones/<int:pk>/", AdminMilestoneUpdateView.as_view(), name="admin_milestone_update"),

    # Admin File Uploads
    path("admin/projects/<str:project_id>/files/", AdminProjectFileCreateView.as_view(), name="admin_file_upload"),
    path("admin/projects/<str:project_id>/files/<int:pk>/", AdminProjectFileDeleteView.as_view(), name="admin_file_delete"),

    # Admin Notes
    path("admin/projects/<str:project_id>/notes/", AdminProjectAddNoteView.as_view(), name="admin_project_add_note"),
    path("admin/projects/<str:project_id>/notes/<int:pk>/", AdminProjectNoteDeleteView.as_view(), name="admin_project_delete_note"),

    # Client-Facing
    path("client/projects/", ClientProjectListView.as_view(), name="client_project_list"),
    path("client/projects/<str:id>/", ClientProjectDetailView.as_view(), name="client_project_detail"),
    path("client/projects/<str:project_id>/review/", ClientProjectReviewView.as_view(), name="client_project_review"),
    path("client/projects/<str:project_id>/accept-delivery/", ClientProjectAcceptDeliveryView.as_view(), name="client_project_accept_delivery"),
    path("client/projects/<str:project_id>/files/<int:pk>/", ClientProjectFileDetailView.as_view(), name="client_file_detail"),
]
