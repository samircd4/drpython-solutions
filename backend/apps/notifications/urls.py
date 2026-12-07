from django.urls import path

from .models import Notification
from .views import NotificationListView, NotificationReadAllView, NotificationReadView, NotificationUnreadCountView

urlpatterns = []
for prefix, role in (("client", Notification.Role.BUYER), ("seller", Notification.Role.SELLER)):
    urlpatterns += [
        path(f"{prefix}/notifications/", NotificationListView.as_view(role=role), name=f"{prefix}_notifications"),
        path(f"{prefix}/notifications/unread-count/", NotificationUnreadCountView.as_view(role=role), name=f"{prefix}_notifications_unread"),
        path(f"{prefix}/notifications/read-all/", NotificationReadAllView.as_view(role=role), name=f"{prefix}_notifications_read_all"),
        path(f"{prefix}/notifications/<int:pk>/read/", NotificationReadView.as_view(role=role), name=f"{prefix}_notification_read"),
    ]
