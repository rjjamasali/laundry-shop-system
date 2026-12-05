"""Dashboard summary, recent orders, and revenue endpoints (staff only)."""

from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate, TruncMonth, TruncWeek
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStaffOrAdmin
from customers.models import Customer
from orders.models import Order
from payments.models import Payment
from services.models import Service

from .serializers import DashboardOrderSerializer


def _money(value):
    if value is None:
        value = Decimal("0.00")
    return f"{Decimal(value):.2f}"


class DashboardSummaryView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        today = timezone.localdate()
        orders = Order.objects.all()

        status_counts = {
            status_value: orders.filter(status=status_value).count()
            for status_value in Order.Status.values
        }

        today_revenue = (
            Payment.objects.filter(
                status=Payment.Status.COMPLETED, paid_at__date=today
            ).aggregate(total=Sum("amount"))["total"]
            or Decimal("0.00")
        )
        total_revenue = (
            Payment.objects.filter(status=Payment.Status.COMPLETED).aggregate(
                total=Sum("amount")
            )["total"]
            or Decimal("0.00")
        )

        recent = (
            Order.objects.select_related("customer", "service")
            .order_by("-created_at")[
                : settings.DASHBOARD_RECENT_ORDERS_LIMIT
            ]
        )

        return Response(
            {
                "total_customers": Customer.objects.count(),
                "total_services": Service.objects.count(),
                "total_orders": orders.count(),
                "active_orders": orders.exclude(
                    status=Order.Status.CLAIMED
                ).count(),
                "orders_by_status": status_counts,
                "ready_for_pickup": status_counts.get(Order.Status.READY, 0),
                "unpaid_orders": orders.filter(
                    payment_status=Order.PaymentStatus.UNPAID
                ).count(),
                "partial_orders": orders.filter(
                    payment_status=Order.PaymentStatus.PARTIAL
                ).count(),
                "paid_orders": orders.filter(
                    payment_status=Order.PaymentStatus.PAID
                ).count(),
                "today_orders": orders.filter(created_at__date=today).count(),
                "today_revenue": _money(today_revenue),
                "total_revenue": _money(total_revenue),
                "recent_orders": DashboardOrderSerializer(
                    recent, many=True
                ).data,
            }
        )


class RecentOrdersView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        try:
            limit = int(
                request.query_params.get(
                    "limit", settings.DASHBOARD_RECENT_ORDERS_LIMIT
                )
            )
        except (TypeError, ValueError):
            limit = settings.DASHBOARD_RECENT_ORDERS_LIMIT
        limit = max(1, min(limit, 50))

        queryset = (
            Order.objects.select_related("customer", "service")
            .order_by("-created_at")[:limit]
        )
        return Response(
            {
                "count": len(queryset),
                "results": DashboardOrderSerializer(queryset, many=True).data,
            }
        )


class RevenueReportView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        period = request.query_params.get("period", "daily")
        today = timezone.localdate()

        if period == "daily":
            start = today - timedelta(days=6)
            trunc = TruncDate("paid_at")
        elif period == "weekly":
            start = today - timedelta(weeks=7)
            trunc = TruncWeek("paid_at")
        elif period == "monthly":
            start = today - timedelta(days=180)
            trunc = TruncMonth("paid_at")
        else:
            return Response(
                {
                    "success": False,
                    "message": "period must be one of: daily, weekly, monthly.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        rows = (
            Payment.objects.filter(
                status=Payment.Status.COMPLETED, paid_at__date__gte=start
            )
            .annotate(bucket=trunc)
            .values("bucket")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("bucket")
        )

        data = [
            {
                "period": row["bucket"],
                "total": _money(row["total"]),
                "count": row["count"],
            }
            for row in rows
        ]

        return Response(
            {
                "period_type": period,
                "start_date": start,
                "results": data,
            }
        )
