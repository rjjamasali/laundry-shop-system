from django.contrib import admin

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "title",
        "customer",
        "order",
        "type",
        "channel",
        "is_read",
        "created_at",
    )
    list_filter = ("type", "channel", "is_read")
    search_fields = ("title", "message", "customer__name", "order__order_number")
    readonly_fields = ("created_at", "read_at")
