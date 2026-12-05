from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from customers.models import Customer
from orders.models import Order
from services.models import Service

from .models import Payment

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class PaymentApiTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="pstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="pcustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer = Customer.objects.create(
            name="Pay Customer",
            phone="09173330001",
        )
        self.other_customer = Customer.objects.create(
            name="Other Customer",
            phone="09173330002",
        )
        self.service = Service.objects.create(
            name="Payment Wash",
            price=Decimal("100.00"),
        )
        self.order = self._create_order(self.customer)
        self.other_order = self._create_order(self.other_customer)

    def _create_order(self, customer):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/orders/",
            {
                "customer": customer.pk,
                "service": self.service.pk,
                "weight_kg": "1.00",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        return Order.objects.get(pk=response.data["id"])

    def _pay(self, amount, order=None, method="cash"):
        self.client.force_authenticate(self.staff)
        return self.client.post(
            "/api/payments/",
            {
                "order": (order or self.order).pk,
                "amount": amount,
                "method": method,
            },
            format="json",
        )

    def _change_status(self, order, new_status):
        self.client.force_authenticate(self.staff)
        return self.client.post(
            f"/api/orders/{order.pk}/status/",
            {"status": new_status},
            format="json",
        )

    def test_partial_payment_updates_order(self):
        response = self._pay("40.00")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status"], Payment.Status.COMPLETED)
        self.assertEqual(response.data["order_number"], self.order.order_number)

        self.order.refresh_from_db()
        self.assertEqual(self.order.amount_paid, Decimal("40.00"))
        self.assertEqual(self.order.payment_status, Order.PaymentStatus.PARTIAL)
        self.assertEqual(self.order.balance_due, Decimal("60.00"))

    def test_full_payment_marks_order_paid(self):
        response = self._pay("100.00")
        self.assertEqual(response.status_code, 201)
        self.order.refresh_from_db()
        self.assertEqual(self.order.amount_paid, Decimal("100.00"))
        self.assertEqual(self.order.payment_status, Order.PaymentStatus.PAID)
        self.assertEqual(self.order.balance_due, Decimal("0.00"))

    def test_multiple_payments_reach_paid(self):
        self.assertEqual(self._pay("40.00").status_code, 201)
        self.assertEqual(self._pay("60.00").status_code, 201)
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, Order.PaymentStatus.PAID)

    def test_overpayment_rejected(self):
        response = self._pay("150.00")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Payment.objects.filter(order=self.order).count(), 0)

    def test_second_payment_exceeding_remaining_rejected(self):
        self.assertEqual(self._pay("80.00").status_code, 201)
        response = self._pay("30.00")
        self.assertEqual(response.status_code, 400)

    def test_zero_amount_rejected(self):
        response = self._pay("0.00")
        self.assertEqual(response.status_code, 400)

    def test_invalid_method_rejected(self):
        response = self._pay("10.00", method="bitcoin")
        self.assertEqual(response.status_code, 400)

    def test_customer_cannot_create_payment(self):
        self.client.force_authenticate(self.customer_user)
        response = self.client.post(
            "/api/payments/",
            {"order": self.order.pk, "amount": "10.00", "method": "cash"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_customer_cannot_list_payments(self):
        self._pay("10.00")
        self.client.force_authenticate(self.customer_user)
        response = self.client.get("/api/payments/")
        self.assertEqual(response.status_code, 403)

    def test_void_payment_recalculates_order(self):
        payment = self._pay("40.00")
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, Order.PaymentStatus.PARTIAL)

        self.client.force_authenticate(self.staff)
        response = self.client.post(f"/api/payments/{payment.data['id']}/void/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["payment"]["status"], Payment.Status.VOIDED)

        self.order.refresh_from_db()
        self.assertEqual(self.order.amount_paid, Decimal("0.00"))
        self.assertEqual(self.order.payment_status, Order.PaymentStatus.UNPAID)

    def test_void_twice_rejected(self):
        payment = self._pay("10.00")
        self.client.force_authenticate(self.staff)
        self.client.post(f"/api/payments/{payment.data['id']}/void/")
        response = self.client.post(f"/api/payments/{payment.data['id']}/void/")
        self.assertEqual(response.status_code, 400)

    def test_void_staff_only(self):
        payment = self._pay("10.00")
        self.client.force_authenticate(self.customer_user)
        response = self.client.post(f"/api/payments/{payment.data['id']}/void/")
        self.assertEqual(response.status_code, 403)

    def test_order_payments_endpoint_staff_only(self):
        self._pay("10.00")

        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/orders/{self.order.pk}/payments/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)

        self.client.force_authenticate(self.customer_user)
        forbidden = self.client.get(f"/api/orders/{self.order.pk}/payments/")
        self.assertEqual(forbidden.status_code, 403)

    def test_order_with_payment_cannot_be_deleted(self):
        self._pay("10.00")
        self.client.force_authenticate(self.staff)
        response = self.client.delete(f"/api/orders/{self.order.pk}/")
        self.assertEqual(response.status_code, 400)

    def test_claim_after_full_payment(self):
        self.assertEqual(self._pay("100.00").status_code, 201)

        self.assertEqual(
            self._change_status(self.order, Order.Status.PROCESSING).status_code,
            200,
        )
        self.assertEqual(
            self._change_status(self.order, Order.Status.READY).status_code, 200
        )
        response = self._change_status(self.order, Order.Status.CLAIMED)
        self.assertEqual(response.status_code, 200)

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.Status.CLAIMED)

    def test_partial_payment_blocks_claim(self):
        self.assertEqual(self._pay("40.00").status_code, 201)
        self._change_status(self.order, Order.Status.PROCESSING)
        self._change_status(self.order, Order.Status.READY)
        response = self._change_status(self.order, Order.Status.CLAIMED)
        self.assertEqual(response.status_code, 400)
