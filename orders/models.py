"""Laundry order and status history models."""

from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Sum

from .utils import generate_order_number


class Order(models.Model):
    class Status(models.TextChoices):
        RECEIVED = "Received", "Received"
        PROCESSING = "Processing", "Processing"
        READY = "Ready", "Ready"
        CLAIMED = "Claimed", "Claimed"

    class PaymentStatus(models.TextChoices):
        UNPAID = "Unpaid", "Unpaid"
        PARTIAL = "Partial", "Partial"
        PAID = "Paid", "Paid"

    order_number = models.CharField(max_length=20, unique=True, editable=False)
    customer = models.ForeignKey(
        "customers.Customer",
        on_delete=models.CASCADE,
        related_name="orders",
    )
    service = models.ForeignKey(
        "services.Service",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
    )
    weight_kg = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("1.00")
    )
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.RECEIVED,
        db_index=True,
    )
    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.UNPAID,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Order #{self.order_number} - {self.customer.name}"

    def save(self, *args, **kwargs):
        if not self.order_number:
            self.order_number = generate_order_number()

        if self.service_id is not None:
            self.total_amount = self.service.price * self.weight_kg
        elif self.total_amount is None:
            self.total_amount = Decimal("0.00")

        super().save(*args, **kwargs)

    @property
    def amount_paid(self):
        return (
            self.payments.filter(status="completed").aggregate(
                total=Sum("amount")
            )["total"]
            or Decimal("0.00")
        )

    @property
    def balance_due(self):
        balance = self.total_amount - self.amount_paid
        return balance if balance > 0 else Decimal("0.00")

    @property
    def is_ready_for_pickup(self):
        return self.status == self.Status.READY

    def refresh_payment_state(self, save=True):
        """Recompute the order payment status from completed payments."""
        if not self.pk:
            return

        total_paid = (
            self.payments.filter(status="completed").aggregate(
                total=Sum("amount")
            )["total"]
            or Decimal("0.00")
        )

        if total_paid <= 0:
            self.payment_status = (
                self.PaymentStatus.UNPAID
                if self.total_amount > 0
                else self.PaymentStatus.PAID
            )
        elif total_paid < self.total_amount:
            self.payment_status = self.PaymentStatus.PARTIAL
        else:
            self.payment_status = self.PaymentStatus.PAID

        if save:
            self.save(update_fields=["payment_status", "updated_at"])


class OrderStatusHistory(models.Model):
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="status_history"
    )
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20, choices=Order.Status.choices)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="order_status_changes",
    )
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return (
            f"{self.order.order_number}: "
            f"{self.from_status or '-'} -> {self.to_status}"
        )
