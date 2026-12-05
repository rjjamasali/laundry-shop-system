"""Customer management endpoints."""

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsStaffOrAdmin

from .models import Customer
from .serializers import CustomerSerializer


class CustomerViewSet(viewsets.ModelViewSet):
    """Staff/admin CRUD for customers."""

    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]
    search_fields = ["name", "phone", "address"]
    ordering_fields = ["created_at", "name"]
    ordering = ["-created_at"]

    def destroy(self, request, *args, **kwargs):
        customer = self.get_object()
        if customer.orders.filter(payments__isnull=False).exists():
            return Response(
                {
                    "success": False,
                    "message": (
                        "Customers with recorded payments cannot be deleted."
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        customer.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["get"], url_path="orders")
    def orders(self, request, pk=None):
        from orders.models import Order
        from orders.serializers import OrderSerializer

        customer = self.get_object()
        queryset = Order.objects.filter(customer=customer).select_related(
            "customer", "service"
        )
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = OrderSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        return Response(OrderSerializer(queryset, many=True).data)
