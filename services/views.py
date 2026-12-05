"""Laundry service management endpoints."""

from rest_framework import viewsets

from accounts.permissions import ReadOnlyOrStaff

from .models import Service
from .serializers import ServiceSerializer


class ServiceViewSet(viewsets.ModelViewSet):
    """Authenticated users can read; only staff/admin can modify."""

    queryset = Service.objects.all()
    serializer_class = ServiceSerializer
    permission_classes = [ReadOnlyOrStaff]
    search_fields = ["name", "description"]
    ordering_fields = ["name", "price"]
    ordering = ["name"]
