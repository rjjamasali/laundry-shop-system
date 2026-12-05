"""Order serializers."""

from decimal import Decimal

from django.db import transaction
from rest_framework import serializers

from customers.models import Customer
from services.models import Service

from .models import Order, OrderStatusHistory


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.SerializerMethodField()
    from_status_display = serializers.SerializerMethodField()
    to_status_display = serializers.CharField(
        source="get_to_status_display", read_only=True
    )

    class Meta:
        model = OrderStatusHistory
        fields = [
            "id",
            "from_status",
            "from_status_display",
            "to_status",
            "to_status_display",
            "changed_by",
            "changed_by_name",
            "note",
            "created_at",
        ]

    def get_changed_by_name(self, obj):
        if obj.changed_by is None:
            return None
        return obj.changed_by.get_full_name() or obj.changed_by.username

    def get_from_status_display(self, obj):
        return dict(Order.Status.choices).get(obj.from_status, obj.from_status)


class OrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_phone = serializers.CharField(
        source="customer.phone", read_only=True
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
    is_ready_for_pickup = serializers.BooleanField(read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "customer",
            "customer_name",
            "customer_phone",
            "service",
            "service_name",
            "weight_kg",
            "total_amount",
            "amount_paid",
            "balance_due",
            "status",
            "status_display",
            "payment_status",
            "payment_status_display",
            "is_ready_for_pickup",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class OrderCreateSerializer(serializers.ModelSerializer):
    customer = serializers.PrimaryKeyRelatedField(
        queryset=Customer.objects.all()
    )
    service = serializers.PrimaryKeyRelatedField(queryset=Service.objects.all())

    class Meta:
        model = Order
        fields = ["customer", "service", "weight_kg"]

    def validate_weight_kg(self, value):
        if value is None or value <= 0:
            raise serializers.ValidationError(
                "Weight must be greater than zero."
            )
        return value

    @transaction.atomic
    def create(self, validated_data):
        user = self.context["request"].user
        order = Order.objects.create(**validated_data)

        OrderStatusHistory.objects.create(
            order=order,
            from_status="",
            to_status=Order.Status.RECEIVED,
            changed_by=user,
            note="Order created.",
        )
        return order


class TrackingTimelineSerializer(serializers.ModelSerializer):
    from_status_display = serializers.SerializerMethodField()
    to_status_display = serializers.CharField(
        source="get_to_status_display", read_only=True
    )

    class Meta:
        model = OrderStatusHistory
        fields = [
            "from_status",
            "from_status_display",
            "to_status",
            "to_status_display",
            "note",
            "created_at",
        ]

    def get_from_status_display(self, obj):
        return dict(Order.Status.choices).get(obj.from_status, obj.from_status)


class OrderTrackingSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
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
    is_ready_for_pickup = serializers.BooleanField(read_only=True)
    timeline = TrackingTimelineSerializer(
        source="status_history", many=True, read_only=True
    )

    class Meta:
        model = Order
        fields = [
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
            "is_ready_for_pickup",
            "created_at",
            "timeline",
        ]
        read_only_fields = fields


class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices)
    note = serializers.CharField(
        required=False, allow_blank=True, max_length=255
    )


class OrderUpdateSerializer(serializers.ModelSerializer):
    customer = serializers.PrimaryKeyRelatedField(
        queryset=Customer.objects.all(), required=False
    )
    service = serializers.PrimaryKeyRelatedField(
        queryset=Service.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = Order
        fields = ["customer", "service", "weight_kg"]

    def validate_weight_kg(self, value):
        if value is None or value <= 0:
            raise serializers.ValidationError(
                "Weight must be greater than zero."
            )
        return value
