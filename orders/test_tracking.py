from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from customers.models import Customer
from services.models import Service;

from .models import Order

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class OrderTrackingTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="tstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="tcustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer = Customer.objects.create(
            name="Track Customer",
            phone="09174440001",
        )
        self.other_customer = Customer.objects.create(
            name="Other Track",
            phone="09174440002",
        )
        self.service = Service.objects.create(
            name="Tracking Wash",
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

    def _change_status(self, order, new_status):
        self.client.force_authenticate(self.staff)
        return self.client.post(
            f"/api/orders/{order.pk}/status/",
            {"status": new_status},
            format="json",
        )

    def _track(self, order):
        return self.client.get(f"/api/orders/track/{order.order_number}/")

    def test_tracking_requires_authentication(self):
        self.client.force_authenticate(user=None)
        response = self._track(self.order)
        self.assertEqual(response.status_code, 401)

    def test_customer_cannot_use_staff_tracking_endpoint(self):
        self.client.force_authenticate(self.customer_user)
        response = self._track(self.order)
        self.assertEqual(response.status_code, 403)

    def test_staff_can_track_any_order(self):
        self.client.force_authenticate(self.staff)
        response = self._track(self.other_order)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["order_number"], self.other_order.order_number)
        self.assertEqual(response.data["service_name"], "Tracking Wash")
        self.assertEqual(response.data["weight_kg"], "1.00")
        self.assertEqual(len(response.data["timeline"]), 1)
        self.assertFalse(response.data["is_ready_for_pickup"])

    def test_tracking_timeline_reflects_status_changes(self):
        self._change_status(self.order, Order.Status.PROCESSING)
        self._change_status(self.order, Order.Status.READY)

        self.client.force_authenticate(self.staff)
        response = self._track(self.order)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], Order.Status.READY)
        self.assertTrue(response.data["is_ready_for_pickup"])

        statuses = [entry["to_status"] for entry in response.data["timeline"]]
        self.assertEqual(
            statuses,
            [Order.Status.RECEIVED, Order.Status.PROCESSING, Order.Status.READY],
        )

    def test_tracking_includes_payment_information(self):
        self.client.force_authenticate(self.staff)
        self.client.post(
            "/api/payments/",
            {"order": self.order.pk, "amount": "40.00", "method": "cash"},
            format="json",
        )

        response = self._track(self.order)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["payment_status"], Order.PaymentStatus.PARTIAL)
        self.assertEqual(response.data["amount_paid"], "40.00")
        self.assertEqual(response.data["balance_due"], "60.00")

    def test_public_tracking_success(self):
        response = self.client.post(
            "/api/tracking/",
            {
                "order_number": self.order.order_number,
                "phone": self.customer.phone,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["order_number"], self.order.order_number)
        self.assertEqual(response.data["service_name"], "Tracking Wash")

    def test_public_tracking_wrong_phone_fails(self):
        response = self.client.post(
            "/api/tracking/",
            {
                "order_number": self.order.order_number,
                "phone": "09000000000",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 404)

    def test_public_tracking_unknown_order_fails(self):
        response = self.client.post(
            "/api/tracking/",
            {"order_number": "LND-00000000-9999", "phone": self.customer.phone},
            format="json",
        )
        self.assertEqual(response.status_code, 404)

    def test_public_tracking_requires_both_fields(self):
        response = self.client.post(
            "/api/tracking/", {"order_number": self.order.order_number}, format="json"
        )
        self.assertEqual(response.status_code, 400)

        response = self.client.post(
            "/api/tracking/", {"phone": self.customer.phone}, format="json"
        )
        self.assertEqual(response.status_code, 400)


















































