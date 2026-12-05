"""Payment endpoints."""

from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsStaffOrAdmin

from .models import Payment
from .serializers import PaymentSerializer


class PaymentViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Staff/admin record and void payments."""

    queryset = Payment.objects.select_related(
        "order", "order__customer", "received_by", "voided_by"
    )
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated, IsStaffOrAdmin]
    filterset_fields = ["order", "method", "status"]
    search_fields = ["order__order_number", "reference"]
    ordering_fields = ["paid_at", "amount", "created_at"]
    ordering = ["-paid_at", "-id"]

    @action(detail=True, methods=["post"], url_path="void")
    def void(self, request, pk=None):
        payment = self.get_object()

        if payment.status == Payment.Status.VOIDED:
            return Response(
                {
                    "success": False,
                    "message": "This payment has already been voided.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment.status = Payment.Status.VOIDED
        payment.voided_at = timezone.now()
        payment.voided_by = request.user
        payment.save(
            update_fields=["status", "voided_at", "voided_by", "updated_at"]
        )
        payment.refresh_from_db()

        return Response(
            {
                "success": True,
                "message": "Payment voided successfully.",
                "payment": PaymentSerializer(payment).data,
            }
        )
