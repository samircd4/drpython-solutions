"""Notification endpoints, one set per dashboard: /client/notifications/… (buyer) and
/seller/notifications/… (seller). Every queryset is the signed-in user's own notices for that role,
so another user's id is a 404."""

from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.seller_views import IsSellerPermission

from . import services
from .models import Notification
from .serializers import NotificationSerializer


class NotificationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class _RoleMixin:
    role = None  # set by as_view(role=…)

    def get_permissions(self):
        perms = [IsAuthenticated()]
        if self.role == Notification.Role.SELLER:
            perms.append(IsSellerPermission())
        return perms


class NotificationListView(_RoleMixin, generics.ListAPIView):
    """GET — the newest notices first, 20 per page."""

    serializer_class = NotificationSerializer
    pagination_class = NotificationPagination

    def get_queryset(self):
        return services.for_user(self.request.user, self.role)


class NotificationUnreadCountView(_RoleMixin, APIView):
    """GET → {"unread": n}"""

    def get(self, request):
        return Response({"unread": services.unread_count(request.user, self.role)})


class NotificationReadView(_RoleMixin, APIView):
    """POST — mark one notice read. Returns it."""

    def post(self, request, pk):
        notification = get_object_or_404(services.for_user(request.user, self.role), pk=pk)
        return Response(NotificationSerializer(services.mark_read(notification)).data)


class NotificationReadAllView(_RoleMixin, APIView):
    """POST → {"marked": n}"""

    def post(self, request):
        return Response({"marked": services.mark_all_read(request.user, self.role)})
