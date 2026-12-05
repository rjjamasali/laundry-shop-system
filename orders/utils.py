"""Order helpers."""

from django.utils import timezone


def generate_order_number():
    """Return the next sequential order number for today: LND-YYYYMMDD-0001."""
    from .models import Order

    today = timezone.localdate().strftime("%Y%m%d")
    prefix = f"LND-{today}-"

    last = (
        Order.objects.filter(order_number__startswith=prefix)
        .order_by("-order_number")
        .first()
    )

    sequence = 1
    if last is not None:
        try:
            sequence = int(last.order_number.rsplit("-", 1)[1]) + 1
        except (IndexError, ValueError):
            sequence = 1

    return f"{prefix}{sequence:04d}"
