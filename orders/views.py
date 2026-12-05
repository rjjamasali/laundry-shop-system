"""Laundry order endpoints."""

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStaffOrAdmin

from .models import Order
from .serializers import (
    OrderCreateSerializer,
    OrderSerializer,
    OrderStatusHistorySerializer,
    OrderStatusUpdateSerializer,
    OrderTrackingSerializer,
    OrderUpdateSerializer,
)
from .workflow import transition_order


class OrderViewSet(viewsets.ModelViewSet):
    """Staff/admin manage all orders."""

    queryset = Order.objects.select_related("customer", "service")
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]
    filterset_fields = ["status", "payment_status", "customer", "service"]
    search_fields = ["order_number", "customer__name", "customer__phone"]
    ordering_fields = ["created_at", "total_amount", "status"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "create":
            return OrderCreateSerializer
        if self.action in ("update", "partial_update"):
            return OrderUpdateSerializer
        return OrderSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = serializer.save()
        order.refresh_from_db()
        return Response(
            OrderSerializer(order).data, status=status.HTTP_201_CREATED
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(
            instance, data=request.data, partial=partial
        )
        serializer.is_valid(raise_exception=True)
        order = serializer.save()
        order.refresh_from_db()
        return Response(OrderSerializer(order).data)

    def destroy(self, request, *args, **kwargs):
        order = self.get_object()
        if order.status != Order.Status.RECEIVED:
            return Response(
                {
                    "success": False,
                    "message": "Only orders in Received status can be deleted.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if order.payments.exists():
            return Response(
                {
                    "success": False,
                    "message": "Orders with recorded payments cannot be deleted.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        order.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post"], url_path="status")
    def change_status(self, request, pk=None):
        order = self.get_object()
        serializer = OrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        order, history = transition_order(
            order,
            serializer.validated_data["status"],
            user=request.user,
            note=serializer.validated_data.get("note", ""),
        )

        return Response(
            {
                "success": True,
                "message": (
                    f"Order status changed to {order.get_status_display()}."
                ),
                "order": OrderSerializer(order).data,
                "history": OrderStatusHistorySerializer(history).data,
            }
        )

    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        order = self.get_object()
        history = order.status_history.select_related("changed_by").all()
        return Response(OrderStatusHistorySerializer(history, many=True).data)

    @action(detail=True, methods=["get"], url_path="payments")
    def payments(self, request, pk=None):
        from payments.serializers import PaymentSerializer

        order = self.get_object()
        queryset = order.payments.select_related(
            "received_by", "voided_by"
        ).all()
        return Response(PaymentSerializer(queryset, many=True).data)

    @action(
        detail=False,
        methods=["get"],
        url_path=r"track/(?P<order_number>[^/.]+)",
    )
    def track(self, request, order_number=None):
        order = self.get_queryset().filter(order_number=order_number).first()
        if order is None:
            return Response(
                {"success": False, "message": "Order not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(OrderTrackingSerializer(order).data)


class PublicTrackingView(APIView):
    """Allow a customer to track an order using order number + phone number."""

    permission_classes = [AllowAny]

    def post(self, request):
        order_number = (request.data.get("order_number") or "").strip()
        phone = (request.data.get("phone") or "").strip()

        if not order_number or not phone:
            return Response(
                {
                    "success": False,
                    "message": "Both order_number and phone are required.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        order = (
            Order.objects.select_related("customer", "service")
            .prefetch_related("status_history")
            .filter(order_number__iexact=order_number)
            .first()
        )

        if order is None or order.customer.phone != phone:
            return Response(
                {
                    "success": False,
                    "message": "No matching order was found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(OrderTrackingSerializer(order).data)
