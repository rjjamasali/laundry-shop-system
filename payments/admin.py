from django.contrib import admin

from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "order",
        "amount",
        "method",
        "status",
        "paid_at",
        "received_by",
    )
    list_filter = ("status", "method")
    search_fields = ("order__order_number", "reference")
    readonly_fields = (
        "created_at",
        "updated_at",
        "voided_at",
        "voided_by",
    )
