from rest_framework import permissions


class IsStaffUser(permissions.BasePermission):
    """Allows access only to staff (admin) users."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class IsOwnerOrStaff(permissions.BasePermission):
    """
    Allows full access to staff users.
    For client users, allows access only to objects related to their own ClientProfile.
    Object must have a `.client` attribute with a `.user` FK.
    """

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        if request.user.is_staff:
            return True
        # obj is a Project — check if the client's user matches the requester
        if hasattr(obj, "client") and obj.client and obj.client.user:
            return obj.client.user == request.user
        return False


class IsPublic(permissions.BasePermission):
    """Allows unrestricted access to any user (authenticated or not)."""

    def has_permission(self, request, view):
        return True
