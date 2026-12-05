from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Service

User = get_user_model()

PASSWORD = "Str0ngPass!2345"


class ServiceApiTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="sstaff", password=PASSWORD, role=User.Role.STAFF
        )
        self.customer = User.objects.create_user(
            username="scustomer", password=PASSWORD, role=User.Role.CUSTOMER
        )
        self.service = Service.objects.create(
            name="Wash and Fold",
            description="Regular wash and fold service",
            price=Decimal("55.00"),
        )
        self.dry_clean = Service.objects.create(
            name="Dry Clean Suit",
            price=Decimal("250.00"),
        )

    def test_requires_authentication(self):
        response = self.client.get("/api/services/")
        self.assertEqual(response.status_code, 401)

    def test_customer_can_list_services(self):
        self.client.force_authenticate(self.customer)
        response = self.client.get("/api/services/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)

    def test_staff_can_create_service(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/services/",
            {
                "name": "Iron Only",
                "price": "30.00",
                "description": "Pressing only",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["name"], "Iron Only")

    def test_customer_cannot_create_service(self):
        self.client.force_authenticate(self.customer)
        response = self.client.post(
            "/api/services/",
            {"name": "Hack", "price": "10.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_zero_price_rejected(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/services/",
            {"name": "Free", "price": "0.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_negative_price_rejected(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/services/",
            {"name": "Negative", "price": "-5.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_name_required(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/services/",
            {"name": "  ", "price": "10.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_duplicate_name_allowed(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            "/api/services/",
            {"name": "wash and fold", "price": "50.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)

    def test_search_by_name(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/services/?search=suit")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

    def test_staff_can_update_service(self):
        self.client.force_authenticate(self.staff)
        response = self.client.patch(
            f"/api/services/{self.service.pk}/",
            {"price": "60.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.service.refresh_from_db()
        self.assertEqual(self.service.price, Decimal("60.00"))

    def test_destroy_deletes_service(self):
        self.client.force_authenticate(self.staff)
        response = self.client.delete(f"/api/services/{self.service.pk}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Service.objects.filter(pk=self.service.pk).exists())
