"""Payment serializers."""

from decimal import Decimal

from django.db.models import Sum
from rest_framework import serializers

from orders.models import Order

from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    received_by_name = serializers.SerializerMethodField()
    voided_by_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(
        source="get_status_display", read_only=True
    )
    method_display = serializers.CharField(
        source="get_method_display", read_only=True
    )

    class Meta:
        model = Payment
        fields = [
            "id",
            "order",
            "order_number",
            "amount",
            "method",
            "method_display",
            "status",
            "status_display",
            "reference",
            "notes",
            "paid_at",
            "received_by",
            "received_by_name",
            "voided_at",
            "voided_by",
            "voided_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "order_number",
            "status",
            "status_display",
            "method_display",
            "paid_at",
            "received_by",
            "received_by_name",
            "voided_at",
            "voided_by",
            "voided_by_name",
            "created_at",
            "updated_at",
        ]
        extra_kwargs = {"method": {"required": False, "default": Payment.Method.CASH}}

    def get_received_by_name(self, obj):
        if obj.received_by is None:
            return None
        return obj.received_by.get_full_name() or obj.received_by.username

    def get_voided_by_name(self, obj):
        if obj.voided_by is None:
            return None
        return obj.voided_by.get_full_name() or obj.voided_by.username

    def validate_amount(self, value):
        if value is None or value <= 0:
            raise serializers.ValidationError(
                "Payment amount must be greater than zero."
            )
        return value

    def validate(self, attrs):
        order = attrs.get("order")
        amount = attrs.get("amount")

        if order is None or amount is None:
            return attrs

        paid = (
            order.payments.filter(status=Payment.Status.COMPLETED).aggregate(
                total=Sum("amount")
            )["total"]
            or Decimal("0.00")
        )
        remaining = order.total_amount - paid

        if remaining <= 0:
            raise serializers.ValidationError(
                {"amount": "This order is already fully paid."}
            )
        if amount > remaining:
            raise serializers.ValidationError(
                {
                    "amount": (
                        f"Amount exceeds the remaining balance of "
                        f"{remaining:.2f}."
                    )
                }
            )
        return attrs

    def create(self, validated_data):
        user = self.context["request"].user
        validated_data["received_by"] = user
        return super().create(validated_data)
