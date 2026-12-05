"""Custom user manager for role-aware account creation."""

from django.contrib.auth.models import UserManager as DjangoUserManager


class UserManager(DjangoUserManager):
    """Ensure every account has an explicit role."""

    def create_user(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", "customer")
        return super().create_user(username, email=email, password=password, **extra_fields)

    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", "admin")
        return super().create_superuser(username, email=email, password=password, **extra_fields)
