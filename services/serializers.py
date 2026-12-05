"""Laundry service serializers."""

from decimal import Decimal

from rest_framework import serializers

from .models import Service


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ["id", "name", "price", "description"]
        read_only_fields = ["id"]

    def validate_name(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Service name is required.")
        return value

    def validate_price(self, value):
        if value is None or Decimal(value) <= Decimal("0"):
            raise serializers.ValidationError("Price must be greater than zero.")
        return value
