"""Order status workflow rules.

The only valid progression is:
    Received -> Processing -> Ready -> Claimed
"""

from django.conf import settings
from rest_framework.exceptions import ValidationError

from .models import Order, OrderStatusHistory

ALLOWED_TRANSITIONS = {
    Order.Status.RECEIVED: {Order.Status.PROCESSING},
    Order.Status.PROCESSING: {Order.Status.READY},
    Order.Status.READY: {Order.Status.CLAIMED},
    Order.Status.CLAIMED: set(),
}


def transition_order(order, new_status, user=None, note=""):
    """Validate and apply a status transition. Returns (order, history)."""
    valid_statuses = {choice for choice, _ in Order.Status.choices}
    if new_status not in valid_statuses:
        raise ValidationError({"status": "Invalid order status."})

    if new_status == order.status:
        raise ValidationError(
            {"status": f"Order is already in {order.get_status_display()} status."}
        )

    if new_status not in ALLOWED_TRANSITIONS.get(order.status, set()):
        new_label = dict(Order.Status.choices).get(new_status, new_status)
        raise ValidationError(
            {
                "status": (
                    f"Cannot change status from {order.get_status_display()} "
                    f"to {new_label}."
                )
            }
        )

    if new_status == Order.Status.CLAIMED and not getattr(
        settings, "ALLOW_CLAIM_WITH_BALANCE", False
    ):
        order.refresh_payment_state()
        order.refresh_from_db()
        if order.payment_status != Order.PaymentStatus.PAID:
            raise ValidationError(
                {
                    "status": (
                        "Order must be fully paid before it can be marked as Claimed."
                    )
                }
            )

    old_status = order.status
    order.status = new_status
    order.save(update_fields=["status", "updated_at"])

    history = OrderStatusHistory.objects.create(
        order=order,
        from_status=old_status,
        to_status=new_status,
        changed_by=user,
        note=note,
    )

    if new_status == Order.Status.READY:
        from notifications.models import Notification

        Notification.objects.create(
            customer=order.customer,
            order=order,
            recipient=None,
            type=Notification.Type.READY_FOR_PICKUP,
            channel=Notification.Channel.IN_APP,
            title="Order ready for pickup",
            message=(
                f"Your order {order.order_number} is ready for pickup. "
                "Please settle any remaining balance upon claiming."
            ),
        )

    return order, history
