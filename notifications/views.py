"""Notification endpoints."""

from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsStaffOrAdmin

from .models import Notification
from .serializers import NotificationSerializer


class NotificationViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Staff/admin can view and manage notifications."""

    queryset = Notification.objects.select_related(
        "customer", "order", "recipient"
    )
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]
    filterset_fields = ["is_read", "type", "channel", "order"]
    search_fields = ["title", "message", "order__order_number", "customer__name"]
    ordering_fields = ["created_at", "is_read"]
    ordering = ["-created_at", "-id"]

    @action(detail=True, methods=["post"], url_path="read")
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.mark_read()
        return Response(
            {
                "success": True,
                "message": "Notification marked as read.",
                "notification": NotificationSerializer(notification).data,
            }
        )

    @action(detail=False, methods=["post"], url_path="read-all")
    def mark_all_read(self, request):
        updated = self.get_queryset().filter(is_read=False).update(
            is_read=True, read_at=timezone.now()
        )
        return Response(
            {
                "success": True,
                "message": f"{updated} notification(s) marked as read.",
                "updated": updated,
            }
        )

    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        count = self.get_queryset().filter(is_read=False).count()
        return Response({"unread_count": count})
