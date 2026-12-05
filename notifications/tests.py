from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from customers.models import Customer
from orders.models import Order
from services.models import Service

from .models import Notification

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class NotificationApiTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="nstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="ncustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer = Customer.objects.create(
            name="Notify Customer",
            phone="09175550001",
        )
        self.other_customer = Customer.objects.create(
            name="Other Notify",
            phone="09175550002",
        )
        self.service = Service.objects.create(
            name="Notification Wash",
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

    def _make_ready(self, order):
        self._change_status(order, Order.Status.PROCESSING)
        response = self._change_status(order, Order.Status.READY)
        self.assertEqual(response.status_code, 200)

    def test_ready_creates_notification(self):
        self._make_ready(self.order)
        notification = Notification.objects.get(order=self.order)
        self.assertEqual(notification.type, Notification.Type.READY_FOR_PICKUP)
        self.assertEqual(notification.customer, self.customer)
        self.assertIsNone(notification.recipient)
        self.assertFalse(notification.is_read)

    def test_processing_does_not_create_notification(self):
        self._change_status(self.order, Order.Status.PROCESSING)
        self.assertFalse(Notification.objects.filter(order=self.order).exists())

    def test_customer_cannot_list_notifications(self):
        self._make_ready(self.order)
        self.client.force_authenticate(self.customer_user)
        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 403)

    def test_staff_sees_all_notifications(self):
        self._make_ready(self.order)
        self._make_ready(self.other_order)

        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)

    def test_mark_notification_read(self):
        self._make_ready(self.order)
        notification = Notification.objects.get(order=self.order)

        self.client.force_authenticate(self.staff)
        response = self.client.post(f"/api/notifications/{notification.pk}/read/")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["notification"]["is_read"])

        notification.refresh_from_db()
        self.assertTrue(notification.is_read)
        self.assertIsNotNone(notification.read_at)

    def test_mark_all_read(self):
        self._make_ready(self.order)
        self._make_ready(self.other_order)

        self.client.force_authenticate(self.staff)
        response = self.client.post("/api/notifications/read-all/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["updated"], 2)
        self.assertEqual(Notification.objects.filter(is_read=False).count(), 0)

    def test_unread_count(self):
        self._make_ready(self.order)
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/notifications/unread-count/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["unread_count"], 1)

    def test_notifications_require_authentication(self):
        self.client.force_authenticate(user=None)
        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 401)

    def test_notification_includes_customer_name(self):
        self._make_ready(self.order)
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data["results"][0]["customer_name"], "Notify Customer"
        )

    def test_walkin_customer_notification_has_no_recipient(self):
        walkin = Customer.objects.create(
            name="Walkin NoUser",
            phone="09175550003",
        )
        order = self._create_order(walkin)
        self._make_ready(order)

        notification = Notification.objects.get(order=order)
        self.assertIsNone(notification.recipient)

        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
