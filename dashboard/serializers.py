"""Dashboard serializers."""

from rest_framework import serializers

from orders.models import Order


class DashboardOrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(
        source="customer.name", read_only=True
    )
    service_name = serializers.CharField(source="service.name", read_only=True)
    status_display = serializers.CharField(
        source="get_status_display", read_only=True
    )
    payment_status_display = serializers.CharField(
        source="get_payment_status_display", read_only=True
    )
    amount_paid = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    balance_due = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )

    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "customer_name",
            "service",
            "service_name",
            "weight_kg",
            "status",
            "status_display",
            "payment_status",
            "payment_status_display",
            "total_amount",
            "amount_paid",
            "balance_due",
            "created_at",
        ]
        read_only_fields = fields
