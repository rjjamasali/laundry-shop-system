"""Reusable role-based permission classes."""

from rest_framework.permissions import BasePermission, SAFE_METHODS


class IsAdmin(BasePermission):
    """Allow only admin-role users (or superusers)."""

    message = "Only administrators can perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_admin_role
        )


class IsStaffOrAdmin(BasePermission):
    """Allow staff and admin users."""

    message = "Only staff members can perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_staff_role
        )


class IsCustomer(BasePermission):
    """Allow only customer-role users."""

    message = "This action is only available to customers."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_customer
        )


class ReadOnlyOrStaff(BasePermission):
    """Read-only for authenticated users, writes for staff/admin."""

    message = "Only staff members can modify this resource."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in SAFE_METHODS:
            return True
        return request.user.is_staff_role
