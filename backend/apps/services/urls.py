from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    PublicCategoryListView,
    PublicServiceListView,
    PublicServiceDetailView,
    PublicServiceOrderView,
    PublicServiceFavoriteToggleView,
    UserFavoriteServicesListView,
    AdminServiceViewSet,
    PublicServiceReviewListView,
    AdminServiceUploadImageView,
)

router = DefaultRouter()
router.register(r'admin/services', AdminServiceViewSet, basename='admin-services')

urlpatterns = [
    path('admin/services/upload-image/', AdminServiceUploadImageView.as_view(), name='admin-services-upload-image'),
    path('admin/cms/upload-image/', AdminServiceUploadImageView.as_view(), name='admin-cms-upload-image'),
    path('public/categories/', PublicCategoryListView.as_view(), name='public-categories'),
    path('public/services/categories/', PublicCategoryListView.as_view(), name='public-services-categories'),
    path('public/services/', PublicServiceListView.as_view(), name='public-services-list'),
    path('public/reviews/', PublicServiceReviewListView.as_view(), name='public-reviews-list'),
    path('public/services/<str:identifier>/order/', PublicServiceOrderView.as_view(), name='public-service-order'),
    path('public/services/<str:identifier>/favorite/', PublicServiceFavoriteToggleView.as_view(), name='public-service-favorite'),
    path('client/services/favorites/', UserFavoriteServicesListView.as_view(), name='client-service-favorites'),
    path('public/services/<str:identifier>/', PublicServiceDetailView.as_view(), name='public-service-detail'),
    path('', include(router.urls)),
]
