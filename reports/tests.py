from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from customers.models import Customer
from orders.models import Order
from payments.models import Payment
from services.models import Service

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class ReportsApiTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="rstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="rcustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer1 = Customer.objects.create(
            name="Report One",
            phone="09177770001",
        )
        self.customer2 = Customer.objects.create(
            name="Report Two",
            phone="09177770002",
        )
        self.service1 = Service.objects.create(
            name="Report Wash",
            price=Decimal("100.00"),
        )
        self.service2 = Service.objects.create(
            name="Report Iron",
            price=Decimal("50.00"),
        )

        now = timezone.now()
        self.today = timezone.localdate()
        self.d3 = self.today - timedelta(days=3)
        self.d10 = self.today - timedelta(days=10)
        self.d14 = self.today - timedelta(days=14)
        self.d7 = self.today - timedelta(days=7)

        self.order1 = self._create_order(
            self.customer1, self.service1, "2.00", now
        )
        self.order2 = self._create_order(
            self.customer1, self.service2, "1.00", now - timedelta(days=3)
        )
        self.order3 = self._create_order(
            self.customer2, self.service1, "1.00", now - timedelta(days=10)
        )

        self._change_status(self.order1, Order.Status.PROCESSING)
        self._change_status(self.order2, Order.Status.PROCESSING)
        self._change_status(self.order2, Order.Status.READY)

        Payment.objects.create(
            order=self.order1,
            amount=Decimal("200.00"),
            method=Payment.Method.CASH,
            paid_at=now,
        )
        Payment.objects.create(
            order=self.order2,
            amount=Decimal("25.00"),
            method=Payment.Method.GCASH,
            paid_at=now - timedelta(days=3),
        )
        Payment.objects.create(
            order=self.order3,
            amount=Decimal("100.00"),
            method=Payment.Method.CASH,
            paid_at=now - timedelta(days=10),
        )
        Payment.objects.create(
            order=self.order2,
            amount=Decimal("10.00"),
            method=Payment.Method.CASH,
            paid_at=now,
            status=Payment.Status.VOIDED,
        )

    def _create_order(self, customer, service, weight, created_at):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/orders/",
            {
                "customer": customer.pk,
                "service": service.pk,
                "weight_kg": weight,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        order = Order.objects.get(pk=response.data["id"])
        Order.objects.filter(pk=order.pk).update(created_at=created_at)
        order.refresh_from_db()
        return order

    def _change_status(self, order, new_status):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            f"/api/orders/{order.pk}/status/",
            {"status": new_status},
            format="json",
        )
        self.assertEqual(response.status_code, 200)

    def _range(self):
        return f"start_date={self.d7}&end_date={self.today}"

    def test_sales_report(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/reports/sales/?{self._range()}")
        self.assertEqual(response.status_code, 200)
        data = response.data

        self.assertEqual(data["total_revenue"], "225.00")
        self.assertEqual(data["total_payments"], 2)
        self.assertEqual(data["total_orders"], 2)
        self.assertEqual(len(data["results"]), 2)
        self.assertEqual(data["results"][0]["revenue"], "25.00")
        self.assertEqual(data["results"][1]["revenue"], "200.00")

    def test_sales_report_invalid_date(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/reports/sales/?start_date=not-a-date")
        self.assertEqual(response.status_code, 400)

    def test_sales_report_start_after_end(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(
            f"/api/reports/sales/?start_date={self.today}&end_date={self.d7}"
        )
        self.assertEqual(response.status_code, 400)

    def test_orders_report(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/reports/orders/?{self._range()}")
        self.assertEqual(response.status_code, 200)
        data = response.data

        self.assertEqual(data["total_orders"], 2)
        self.assertEqual(data["by_status"][Order.Status.PROCESSING], 1)
        self.assertEqual(data["by_status"][Order.Status.READY], 1)
        self.assertEqual(data["by_status"][Order.Status.RECEIVED], 0)

        by_service = {row["service"]: row for row in data["by_service"]}
        self.assertEqual(by_service["Report Wash"]["orders"], 1)
        self.assertEqual(by_service["Report Wash"]["weight_kg"], "2.00")
        self.assertEqual(by_service["Report Wash"]["revenue"], "200.00")
        self.assertEqual(by_service["Report Iron"]["revenue"], "50.00")

    def test_payments_report(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/reports/payments/?{self._range()}")
        self.assertEqual(response.status_code, 200)
        data = response.data

        self.assertEqual(data["grand_total"], "225.00")
        self.assertEqual(len(data["results"]), 2)
        by_method = {row["method"]: row for row in data["results"]}
        self.assertEqual(by_method["cash"]["total"], "200.00")
        self.assertEqual(by_method["cash"]["count"], 1)
        self.assertEqual(by_method["gcash"]["total"], "25.00")

    def test_customers_report(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(
            f"/api/reports/customers/?start_date={self.d14}&end_date={self.today}"
        )
        self.assertEqual(response.status_code, 200)
        data = response.data

        self.assertEqual(len(data["results"]), 2)
        first = data["results"][0]
        self.assertEqual(first["customer_id"], self.customer1.pk)
        self.assertEqual(first["customer_name"], "Report One")
        self.assertEqual(first["total_spent"], "225.00")
        self.assertEqual(first["orders"], 2)
        self.assertEqual(data["results"][1]["total_spent"], "100.00")

    def test_services_report(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/reports/services/?{self._range()}")
        self.assertEqual(response.status_code, 200)
        data = response.data

        self.assertEqual(len(data["results"]), 2)
        by_service = {row["service"]: row for row in data["results"]}
        self.assertEqual(by_service["Report Wash"]["orders"], 1)
        self.assertEqual(by_service["Report Wash"]["weight_kg"], "2.00")
        self.assertEqual(by_service["Report Wash"]["revenue"], "200.00")
        self.assertEqual(by_service["Report Iron"]["revenue"], "50.00")

    def test_sales_csv_export(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get(
            f"/api/reports/sales/export/?{self._range()}"
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("text/csv", response["Content-Type"])
        content = response.content.decode("utf-8")
        self.assertIn("Date,Revenue,Payments", content)
        self.assertIn("TOTAL,225.00,2", content)

    def test_reports_require_staff(self):
        self.client.force_authenticate(self.customer_user)
        for url in (
            "/api/reports/sales/",
            "/api/reports/orders/",
            "/api/reports/payments/",
            "/api/reports/customers/",
            "/api/reports/services/",
            "/api/reports/sales/export/",
        ):
            response = self.client.get(url)
            self.assertEqual(response.status_code, 403)

        self.client.force_authenticate(user=None)
        response = self.client.get("/api/reports/sales/")
        self.assertEqual(response.status_code, 401)
