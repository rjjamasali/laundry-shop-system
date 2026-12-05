from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from orders.models import Order
from payments.models import Payment
from services.models import Service

from .models import Customer

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class CustomerApiTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="cstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer_user = User.objects.create_user(
            username="ccustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.customer = Customer.objects.create(
            name="Jane Doe",
            phone="09170000001",
            address="123 Main St",
        )
        self.walkin = Customer.objects.create(
            name="Walk In",
            phone="09170000002",
        )
        self.service = Service.objects.create(
            name="Customer Test Wash", price=Decimal("100.00")
        )

    def test_staff_can_list_customers(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/customers/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)

    def test_customer_cannot_list_customers(self):
        self.client.force_authenticate(self.customer_user)
        response = self.client.get("/api/customers/")
        self.assertEqual(response.status_code, 403)

    def test_staff_can_create_customer(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/customers/",
            {
                "name": "New Person",
                "phone": "09170000003",
                "address": "456 Street",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["name"], "New Person")
        self.assertTrue(Customer.objects.filter(phone="09170000003").exists())

    def test_name_required(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/customers/",
            {"name": "   ", "phone": "09170000004"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_phone_required(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/customers/",
            {"name": "No Phone", "phone": ""},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_duplicate_phone_allowed(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/customers/",
            {"name": "Duplicate Phone", "phone": "09170000002"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)

    def test_staff_can_update_customer(self):
        self.client.force_authenticate(self.staff)
        response = self.client.patch(
            f"/api/customers/{self.walkin.pk}/",
            {"address": "New Address"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.walkin.refresh_from_db()
        self.assertEqual(self.walkin.address, "New Address")

    def test_staff_can_delete_customer(self):
        self.client.force_authenticate(self.staff)
        response = self.client.delete(f"/api/customers/{self.walkin.pk}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Customer.objects.filter(pk=self.walkin.pk).exists())

    def test_delete_customer_cascades_unpaid_orders(self):
        order = Order.objects.create(
            customer=self.walkin,
            service=self.service,
            weight_kg=Decimal("1.00"),
        )
        self.client.force_authenticate(self.staff)
        response = self.client.delete(f"/api/customers/{self.walkin.pk}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Order.objects.filter(pk=order.pk).exists())

    def test_customer_with_payments_cannot_be_deleted(self):
        order = Order.objects.create(
            customer=self.walkin,
            service=self.service,
            weight_kg=Decimal("1.00"),
        )
        Payment.objects.create(order=order, amount=Decimal("10.00"))

        self.client.force_authenticate(self.staff)
        response = self.client.delete(f"/api/customers/{self.walkin.pk}/")
        self.assertEqual(response.status_code, 400)
        self.assertTrue(Customer.objects.filter(pk=self.walkin.pk).exists())

    def test_customer_orders_endpoint_staff_only(self):
        Order.objects.create(
            customer=self.customer,
            service=self.service,
            weight_kg=Decimal("1.00"),
        )
        self.client.force_authenticate(self.staff)
        response = self.client.get(f"/api/customers/{self.customer.pk}/orders/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

        self.client.force_authenticate(self.customer_user)
        forbidden = self.client.get(
            f"/api/customers/{self.customer.pk}/orders/"
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_search_by_name_or_phone(self):
        self.client.force_authenticate(self.staff)
        by_name = self.client.get("/api/customers/?search=Jane")
        self.assertEqual(by_name.status_code, 200)
        self.assertEqual(by_name.data["count"], 1)

        by_phone = self.client.get("/api/customers/?search=09170000002")
        self.assertEqual(by_phone.status_code, 200)
        self.assertEqual(by_phone.data["count"], 1)

    def test_registration_creates_customer_record(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "newreg",
                "email": "newreg@example.com",
                "first_name": "Reg",
                "last_name": "User",
                "phone": "09170000009",
                "password": PASSWORD,
                "password_confirm": PASSWORD,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        customer = Customer.objects.get(phone="09170000009")
        self.assertEqual(customer.name, "Reg User")
