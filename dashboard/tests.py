from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from customers.models import Customer
from orders.models import Order
from services.models import Service

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class DashboardApiTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="dstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="dcustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer = Customer.objects.create(
            name="Dash Customer",
            phone="09176660001",
        )
        self.walkin = Customer.objects.create(
            name="Walkin Dash",
            phone="09176660002",
        )
        self.service = Service.objects.create(
            name="Dashboard Wash",
            price=Decimal("100.00"),
        )

        self.order1 = self._create_order(self.customer)
        self.order2 = self._create_order(self.walkin)

        self._change_status(self.order1, Order.Status.PROCESSING)
        self._change_status(self.order2, Order.Status.PROCESSING)
        self._change_status(self.order2, Order.Status.READY)

        self.client.force_authenticate(self.staff)
        self.client.post(
            "/api/payments/",
            {"order": self.order1.pk, "amount": "40.00", "method": "cash"},
            format="json",
        )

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
        response = self.client.post(
            f"/api/orders/{order.pk}/status/",
            {"status": new_status},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        return response

    def test_summary_counts(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/dashboard/summary/")
        self.assertEqual(response.status_code, 200)
        data = response.data

        self.assertEqual(data["total_customers"], 2)
        self.assertEqual(data["total_services"], 1)
        self.assertEqual(data["total_orders"], 2)
        self.assertEqual(data["active_orders"], 2)
        self.assertEqual(data["orders_by_status"][Order.Status.PROCESSING], 1)
        self.assertEqual(data["orders_by_status"][Order.Status.READY], 1)
        self.assertEqual(data["orders_by_status"][Order.Status.RECEIVED], 0)
        self.assertEqual(data["ready_for_pickup"], 1)
        self.assertEqual(data["unpaid_orders"], 1)
        self.assertEqual(data["partial_orders"], 1)
        self.assertEqual(data["paid_orders"], 0)
        self.assertEqual(data["today_orders"], 2)
        self.assertEqual(data["today_revenue"], "40.00")
        self.assertEqual(data["total_revenue"], "40.00")
        self.assertEqual(len(data["recent_orders"]), 2)

    def test_summary_updates_after_full_payment(self):
        self.client.force_authenticate(self.staff)
        self.client.post(
            "/api/payments/",
            {"order": self.order1.pk, "amount": "60.00", "method": "gcash"},
            format="json",
        )
        response = self.client.get("/api/dashboard/summary/")
        self.assertEqual(response.data["paid_orders"], 1)
        self.assertEqual(response.data["partial_orders"], 0)
        self.assertEqual(response.data["today_revenue"], "100.00")
        self.assertEqual(response.data["total_revenue"], "100.00")

    def test_summary_requires_staff(self):
        self.client.force_authenticate(self.customer_user)
        response = self.client.get("/api/dashboard/summary/")
        self.assertEqual(response.status_code, 403)

        self.client.force_authenticate(user=None)
        response = self.client.get("/api/dashboard/summary/")
        self.assertEqual(response.status_code, 401)

    def test_recent_orders_endpoint(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/dashboard/recent-orders/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)

        limited = self.client.get("/api/dashboard/recent-orders/?limit=1")
        self.assertEqual(limited.status_code, 200)
        self.assertEqual(limited.data["count"], 1)

    def test_recent_orders_requires_staff(self):
        self.client.force_authenticate(self.customer_user)
        response = self.client.get("/api/dashboard/recent-orders/")
        self.assertEqual(response.status_code, 403)

    def test_revenue_daily(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/dashboard/revenue/?period=daily")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["period_type"], "daily")
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["results"][0]["total"], "40.00")
        self.assertEqual(response.data["results"][0]["count"], 1)

    def test_revenue_weekly_and_monthly(self):
        self.client.force_authenticate(self.staff)
        for period in ("weekly", "monthly"):
            response = self.client.get(
                f"/api/dashboard/revenue/?period={period}"
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["period_type"], period)

    def test_revenue_invalid_period(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/dashboard/revenue/?period=yearly")
        self.assertEqual(response.status_code, 400)

    def test_revenue_requires_staff(self):
        self.client.force_authenticate(self.customer_user)
        response = self.client.get("/api/dashboard/revenue/?period=daily")
        self.assertEqual(response.status_code, 403)
