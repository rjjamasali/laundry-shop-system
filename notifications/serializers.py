"""Notification serializers."""

from rest_framework import serializers

from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(
        source="customer.name", read_only=True
    )
    order_number = serializers.SerializerMethodField()
    type_display = serializers.CharField(source="get_type_display", read_only=True)
    channel_display = serializers.CharField(
        source="get_channel_display", read_only=True
    )

    class Meta:
        model = Notification
        fields = [
            "id",
            "customer",
            "customer_name",
            "order",
            "order_number",
            "recipient",
            "type",
            "type_display",
            "channel",
            "channel_display",
            "title",
            "message",
            "is_read",
            "read_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_order_number(self, obj):
        return obj.order.order_number if obj.order_id else None
