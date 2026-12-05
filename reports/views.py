"""Reports API: sales, orders, payments, customers, services, and CSV export."""

import csv
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStaffOrAdmin
from orders.models import Order
from payments.models import Payment


def _money(value):
    if value is None:
        value = Decimal("0.00")
    return f"{Decimal(value):.2f}"


def _parse_range(request):
    today = timezone.localdate()
    start_raw = request.query_params.get("start_date")
    end_raw = request.query_params.get("end_date")

    if end_raw:
        end = parse_date(end_raw)
        if end is None:
            raise ValidationError(
                {"end_date": "Invalid date. Use YYYY-MM-DD."}
            )
    else:
        end = today

    if start_raw:
        start = parse_date(start_raw)
        if start is None:
            raise ValidationError(
                {"start_date": "Invalid date. Use YYYY-MM-DD."}
            )
    else:
        start = end - timedelta(days=29)

    if start > end:
        raise ValidationError(
            {"start_date": "start_date must be on or before end_date."}
        )

    return start, end


def _sales_rows(start, end):
    payments = Payment.objects.filter(
        status=Payment.Status.COMPLETED,
        paid_at__date__range=(start, end),
    )
    rows = (
        payments.annotate(day=TruncDate("paid_at"))
        .values("day")
        .annotate(revenue=Sum("amount"), payments=Count("id"))
        .order_by("day")
    )
    return payments, rows


class SalesReportView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        start, end = _parse_range(request)
        payments, rows = _sales_rows(start, end)

        total_revenue = (
            payments.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        )
        total_orders = Order.objects.filter(
            created_at__date__range=(start, end)
        ).count()

        return Response(
            {
                "start_date": start,
                "end_date": end,
                "total_revenue": _money(total_revenue),
                "total_payments": payments.count(),
                "total_orders": total_orders,
                "results": [
                    {
                        "date": row["day"],
                        "revenue": _money(row["revenue"]),
                        "payments": row["payments"],
                    }
                    for row in rows
                ],
            }
        )


class OrdersReportView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        start, end = _parse_range(request)
        orders = Order.objects.filter(created_at__date__range=(start, end))

        by_status = {
            status_value: orders.filter(status=status_value).count()
            for status_value in Order.Status.values
        }

        service_rows = (
            orders.filter(service__isnull=False)
            .values("service__name")
            .annotate(
                orders=Count("id"),
                weight_kg=Sum("weight_kg"),
                revenue=Sum("total_amount"),
            )
            .order_by("-revenue")
        )

        return Response(
            {
                "start_date": start,
                "end_date": end,
                "total_orders": orders.count(),
                "by_status": by_status,
                "by_service": [
                    {
                        "service": row["service__name"],
                        "orders": row["orders"],
                        "weight_kg": _money(row["weight_kg"]),
                        "revenue": _money(row["revenue"]),
                    }
                    for row in service_rows
                ],
            }
        )


class PaymentsReportView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        start, end = _parse_range(request)
        payments = Payment.objects.filter(
            status=Payment.Status.COMPLETED,
            paid_at__date__range=(start, end),
        )

        rows = (
            payments.values("method")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("-total")
        )
        grand_total = (
            payments.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        )
        method_labels = dict(Payment.Method.choices)

        return Response(
            {
                "start_date": start,
                "end_date": end,
                "grand_total": _money(grand_total),
                "results": [
                    {
                        "method": row["method"],
                        "method_display": method_labels.get(row["method"]),
                        "total": _money(row["total"]),
                        "count": row["count"],
                    }
                    for row in rows
                ],
            }
        )


class CustomersReportView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        start, end = _parse_range(request)

        rows = (
            Payment.objects.filter(
                status=Payment.Status.COMPLETED,
                paid_at__date__range=(start, end),
            )
            .values(
                "order__customer__id",
                "order__customer__name",
                "order__customer__phone",
            )
            .annotate(
                total_spent=Sum("amount"),
                orders=Count("order", distinct=True),
            )
            .order_by("-total_spent")[:20]
        )

        return Response(
            {
                "start_date": start,
                "end_date": end,
                "results": [
                    {
                        "customer_id": row["order__customer__id"],
                        "customer_name": row["order__customer__name"],
                        "phone": row["order__customer__phone"],
                        "total_spent": _money(row["total_spent"]),
                        "orders": row["orders"],
                    }
                    for row in rows
                ],
            }
        )


class ServicesReportView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        start, end = _parse_range(request)

        rows = (
            Order.objects.filter(
                created_at__date__range=(start, end),
                service__isnull=False,
            )
            .values("service__id", "service__name")
            .annotate(
                orders=Count("id"),
                weight_kg=Sum("weight_kg"),
                revenue=Sum("total_amount"),
            )
            .order_by("-revenue")
        )

        return Response(
            {
                "start_date": start,
                "end_date": end,
                "results": [
                    {
                        "service_id": row["service__id"],
                        "service": row["service__name"],
                        "orders": row["orders"],
                        "weight_kg": _money(row["weight_kg"]),
                        "revenue": _money(row["revenue"]),
                    }
                    for row in rows
                ],
            }
        )


class SalesExportView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]

    def get(self, request):
        start, end = _parse_range(request)
        payments, rows = _sales_rows(start, end)
        total_revenue = (
            payments.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        )

        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = (
            f'attachment; filename="sales_{start}_{end}.csv"'
        )

        writer = csv.writer(response)
        writer.writerow(["Date", "Revenue", "Payments"])
        for row in rows:
            writer.writerow(
                [
                    row["day"].isoformat(),
                    _money(row["revenue"]),
                    row["payments"],
                ]
            )
        writer.writerow(["TOTAL", _money(total_revenue), payments.count()])

        return response
