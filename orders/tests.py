from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APITestCase

from customers.models import Customer
from payments.models import Payment
from services.models import Service

from .models import Order, OrderStatusHistory

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class OrderApiTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="oadmin", password=PASSWORD, role=User.Role.ADMIN
        )
        self.staff = User.objects.create_user(
            username="ostaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="ocustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer = Customer.objects.create(
            name="Jane Doe",
            phone="09171110001",
        )
        self.other_customer = Customer.objects.create(
            name="John Smith",
            phone="09171110002",
        )
        self.wash = Service.objects.create(
            name="Wash", price=Decimal("55.00")
        )
        self.iron = Service.objects.create(
            name="Iron", price=Decimal("30.00")
        )

    def _create_order(self, customer=None, service=None, weight="2.00"):
        self.client.force_authenticate(self.staff)
        payload = {
            "customer": (customer or self.customer).pk,
            "service": (service or self.wash).pk,
        }
        if weight is not None:
            payload["weight_kg"] = weight
        return self.client.post("/api/orders/", payload, format="json")

    def test_create_order_computes_total_and_history(self):
        response = self._create_order()
        self.assertEqual(response.status_code, 201)
        data = response.data
        self.assertEqual(data["total_amount"], "110.00")
        self.assertEqual(data["weight_kg"], "2.00")
        self.assertEqual(data["status"], Order.Status.RECEIVED)
        self.assertEqual(data["payment_status"], Order.PaymentStatus.UNPAID)
        self.assertEqual(data["service"], self.wash.pk)
        self.assertTrue(data["order_number"].startswith("LND-"))

        order = Order.objects.get(pk=data["id"])
        self.assertTrue(
            OrderStatusHistory.objects.filter(
                order=order, to_status=Order.Status.RECEIVED
            ).exists()
        )

    def test_create_order_defaults_weight_to_one(self):
        response = self._create_order(weight=None)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["weight_kg"], "1.00")
        self.assertEqual(response.data["total_amount"], "55.00")

    def test_weight_must_be_positive(self):
        zero = self._create_order(weight="0.00")
        self.assertEqual(zero.status_code, 400)

        negative = self._create_order(weight="-1.00")
        self.assertEqual(negative.status_code, 400)

    def test_create_order_requires_service(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/orders/",
            {"customer": self.customer.pk, "weight_kg": "1.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_customer_cannot_create_order(self):
        self.client.force_authenticate(self.customer_user)
        response = self.client.post(
            "/api/orders/",
            {
                "customer": self.customer.pk,
                "service": self.wash.pk,
                "weight_kg": "1.00",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_customer_cannot_list_orders(self):
        self._create_order()
        self.client.force_authenticate(self.customer_user)
        response = self.client.get("/api/orders/")
        self.assertEqual(response.status_code, 403)

    def test_staff_sees_all_orders(self):
        self._create_order()
        self._create_order(customer=self.other_customer)
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/orders/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)

    def test_update_weight_recalculates_total(self):
        response = self._create_order()
        order_id = response.data["id"]
        self.client.force_authenticate(self.staff)
        updated = self.client.patch(
            f"/api/orders/{order_id}/", {"weight_kg": "3.00"}, format="json"
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["total_amount"], "165.00")

    def test_update_service_recalculates_total(self):
        response = self._create_order()
        order_id = response.data["id"]
        self.client.force_authenticate(self.staff)
        updated = self.client.patch(
            f"/api/orders/{order_id}/",
            {"service": self.iron.pk},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["total_amount"], "60.00")

    def test_update_customer(self):
        response = self._create_order()
        order_id = response.data["id"]
        self.client.force_authenticate(self.staff)
        updated = self.client.patch(
            f"/api/orders/{order_id}/",
            {"customer": self.other_customer.pk},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["customer"], self.other_customer.pk)

    def test_delete_received_order(self):
        response = self._create_order()
        order_id = response.data["id"]
        self.client.force_authenticate(self.staff)
        deleted = self.client.delete(f"/api/orders/{order_id}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(Order.objects.filter(pk=order_id).exists())

    def test_delete_processing_order_blocked(self):
        response = self._create_order()
        order = Order.objects.get(pk=response.data["id"])
        order.status = Order.Status.PROCESSING
        order.save(update_fields=["status"])

        self.client.force_authenticate(self.staff)
        deleted = self.client.delete(f"/api/orders/{order.pk}/")
        self.assertEqual(deleted.status_code, 400)

    def test_delete_order_with_payment_blocked(self):
        response = self._create_order()
        order = Order.objects.get(pk=response.data["id"])
        Payment.objects.create(order=order, amount=Decimal("10.00"))

        self.client.force_authenticate(self.staff)
        deleted = self.client.delete(f"/api/orders/{order.pk}/")
        self.assertEqual(deleted.status_code, 400)

    def test_history_is_staff_only(self):
        response = self._create_order()
        order_id = response.data["id"]

        self.client.force_authenticate(self.customer_user)
        forbidden = self.client.get(f"/api/orders/{order_id}/history/")
        self.assertEqual(forbidden.status_code, 403)

        self.client.force_authenticate(self.staff)
        history = self.client.get(f"/api/orders/{order_id}/history/")
        self.assertEqual(history.status_code, 200)
        self.assertEqual(len(history.data), 1)
        self.assertEqual(history.data[0]["to_status"], Order.Status.RECEIVED)

    def test_customer_nested_orders_endpoint_staff_only(self):
        self._create_order()
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/customers/{self.customer.pk}/orders/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

        self.client.force_authenticate(self.customer_user)
        forbidden = self.client.get(
            f"/api/customers/{self.customer.pk}/orders/"
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_order_numbers_increment(self):
        first = self._create_order()
        second = self._create_order()
        self.assertNotEqual(first.data["order_number"], second.data["order_number"])

        first_seq = int(first.data["order_number"].rsplit("-", 1)[1])
        second_seq = int(second.data["order_number"].rsplit("-", 1)[1])
        self.assertEqual(second_seq, first_seq + 1)

    def test_service_delete_sets_order_service_null(self):
        response = self._create_order()
        order = Order.objects.get(pk=response.data["id"])
        self.wash.delete()
        order.refresh_from_db()
        self.assertIsNone(order.service)
        self.assertEqual(order.total_amount, Decimal("110.00"))

    def test_filter_by_status(self):
        response = self._create_order()
        order = Order.objects.get(pk=response.data["id"])
        order.status = Order.Status.PROCESSING
        order.save(update_fields=["status"])

        self.client.force_authenticate(self.staff)
        filtered = self.client.get("/api/orders/?status=Processing")
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(filtered.data["count"], 1)

    def test_search_by_customer_name(self):
        self._create_order()
        self._create_order(customer=self.other_customer)
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/orders/?search=Jane")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)


class StatusWorkflowTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="wstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="wcustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer = Customer.objects.create(
            name="Work Flow",
            phone="09172220001",
        )
        self.service = Service.objects.create(
            name="Workflow Wash", price=Decimal("100.00")
        )
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/orders/",
            {
                "customer": self.customer.pk,
                "service": self.service.pk,
                "weight_kg": "1.00",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.order = Order.objects.get(pk=response.data["id"])

    def _change(self, status, note=""):
        self.client.force_authenticate(self.staff)
        return self.client.post(
            f"/api/orders/{self.order.pk}/status/",
            {"status": status, "note": note},
            format="json",
        )

    def test_valid_transitions_received_processing_ready(self):
        response = self._change(Order.Status.PROCESSING)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["order"]["status"], Order.Status.PROCESSING)

        response = self._change(Order.Status.READY, note="Ready for pickup")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["order"]["status"], Order.Status.READY)

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.Status.READY)

    def test_cannot_skip_processing(self):
        response = self._change(Order.Status.READY)
        self.assertEqual(response.status_code, 400)

    def test_cannot_move_backwards(self):
        self._change(Order.Status.PROCESSING)
        response = self._change(Order.Status.RECEIVED)
        self.assertEqual(response.status_code, 400)

    def test_claim_requires_full_payment(self):
        self._change(Order.Status.PROCESSING)
        self._change(Order.Status.READY)
        response = self._change(Order.Status.CLAIMED)
        self.assertEqual(response.status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.Status.READY)

    @override_settings(ALLOW_CLAIM_WITH_BALANCE=True)
    def test_claim_allowed_with_override(self):
        self._change(Order.Status.PROCESSING)
        self._change(Order.Status.READY)
        response = self._change(Order.Status.CLAIMED)
        self.assertEqual(response.status_code, 200)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.Status.CLAIMED)

    def test_invalid_status_rejected(self):
        response = self._change("cancelled")
        self.assertEqual(response.status_code, 400)

    def test_same_status_rejected(self):
        response = self._change(Order.Status.RECEIVED)
        self.assertEqual(response.status_code, 400)

    def test_status_change_staff_only(self):
        self.client.force_authenticate(self.customer_user)
        response = self.client.post(
            f"/api/orders/{self.order.pk}/status/",
            {"status": Order.Status.PROCESSING},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_history_records_every_transition(self):
        self._change(Order.Status.PROCESSING, note="Started")
        self._change(Order.Status.READY, note="Ready")

        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/orders/{self.order.pk}/history/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 3)
        self.assertEqual(response.data[0]["to_status"], Order.Status.RECEIVED)
        self.assertEqual(response.data[1]["from_status"], Order.Status.RECEIVED)
        self.assertEqual(response.data[1]["to_status"], Order.Status.PROCESSING)
        self.assertEqual(response.data[1]["note"], "Started")
        self.assertEqual(response.data[2]["to_status"], Order.Status.READY)
