from types import SimpleNamespace

from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .permissions import IsAdmin, IsCustomer, IsStaffOrAdmin, ReadOnlyOrStaff

User = get_user_model()

STRONG_PASSWORD = "Str0ngPass!2345"


class AuthApiTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin1", password=STRONG_PASSWORD, role=User.Role.ADMIN
        )
        self.staff = User.objects.create_user(
            username="staff1", password=STRONG_PASSWORD, role=User.Role.STAFF
        )
        self.customer = User.objects.create_user(
            username="cust1", password=STRONG_PASSWORD, role=User.Role.CUSTOMER
        )

    def test_register_creates_customer_with_token(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "newcustomer",
                "email": "new@example.com",
                "first_name": "New",
                "last_name": "Customer",
                "phone": "09171234567",
                "password": STRONG_PASSWORD,
                "password_confirm": STRONG_PASSWORD,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["success"])
        self.assertIn("token", response.data)
        user = User.objects.get(username="newcustomer")
        self.assertEqual(user.role, User.Role.CUSTOMER)
        self.assertTrue(user.check_password(STRONG_PASSWORD))
        self.assertTrue(Token.objects.filter(user=user).exists())

    def test_register_duplicate_username_fails(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "cust1",
                "password": STRONG_PASSWORD,
                "password_confirm": STRONG_PASSWORD,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(response.data["success"])

    def test_register_password_mismatch_fails(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "mismatch",
                "password": STRONG_PASSWORD,
                "password_confirm": "Different!2345",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_login_success_returns_token(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": "cust1", "password": STRONG_PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("token", response.data)
        self.assertEqual(response.data["user"]["role"], User.Role.CUSTOMER)

    def test_login_invalid_credentials_fails(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": "cust1", "password": "wrong-password"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(response.data["success"])

    def test_me_requires_authentication(self):
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 401)

    def test_me_returns_authenticated_user(self):
        self.client.force_authenticate(self.staff)
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "staff1")
        self.assertEqual(response.data["role"], User.Role.STAFF)

    def test_me_update_profile(self):
        self.client.force_authenticate(self.customer)
        response = self.client.patch(
            "/api/auth/me/",
            {"phone": "09998887777", "first_name": "Updated"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.phone, "09998887777")
        self.assertEqual(self.customer.first_name, "Updated")

    def test_me_cannot_change_role(self):
        self.client.force_authenticate(self.customer)
        response = self.client.patch(
            "/api/auth/me/", {"role": User.Role.ADMIN}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.role, User.Role.CUSTOMER)

    def test_change_password_rotates_token(self):
        old_token = Token.objects.create(user=self.customer)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {old_token.key}")
        response = self.client.post(
            "/api/auth/change-password/",
            {
                "old_password": STRONG_PASSWORD,
                "new_password": "NewStr0ng!2345",
                "new_password_confirm": "NewStr0ng!2345",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.customer.refresh_from_db()
        self.assertTrue(self.customer.check_password("NewStr0ng!2345"))
        self.assertFalse(Token.objects.filter(key=old_token.key).exists())
        self.assertIn("token", response.data)

    def test_change_password_wrong_old_password_fails(self):
        self.client.force_authenticate(self.customer)
        response = self.client.post(
            "/api/auth/change-password/",
            {
                "old_password": "wrong",
                "new_password": "NewStr0ng!2345",
                "new_password_confirm": "NewStr0ng!2345",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_logout_deletes_token(self):
        token = Token.objects.create(user=self.customer)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        response = self.client.post("/api/auth/logout/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(Token.objects.filter(key=token.key).exists())


class PermissionTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="permadmin", password=STRONG_PASSWORD, role=User.Role.ADMIN
        )
        self.staff = User.objects.create_user(
            username="permstaff", password=STRONG_PASSWORD, role=User.Role.STAFF
        )
        self.customer = User.objects.create_user(
            username="permcust", password=STRONG_PASSWORD, role=User.Role.CUSTOMER
        )

    def _request(self, user, method="GET"):
        return SimpleNamespace(user=user, method=method)

    def test_is_admin(self):
        self.assertTrue(IsAdmin().has_permission(self._request(self.admin), None))
        self.assertFalse(IsAdmin().has_permission(self._request(self.staff), None))
        self.assertFalse(IsAdmin().has_permission(self._request(self.customer), None))

    def test_is_staff_or_admin(self):
        self.assertTrue(
            IsStaffOrAdmin().has_permission(self._request(self.admin), None)
        )
        self.assertTrue(
            IsStaffOrAdmin().has_permission(self._request(self.staff), None)
        )
        self.assertFalse(
            IsStaffOrAdmin().has_permission(self._request(self.customer), None)
        )

    def test_is_customer(self):
        self.assertTrue(IsCustomer().has_permission(self._request(self.customer), None))
        self.assertFalse(IsCustomer().has_permission(self._request(self.staff), None))

    def test_read_only_or_staff(self):
        perm = ReadOnlyOrStaff()
        self.assertTrue(perm.has_permission(self._request(self.customer, "GET"), None))
        self.assertFalse(
            perm.has_permission(self._request(self.customer, "POST"), None)
        )
        self.assertTrue(perm.has_permission(self._request(self.staff, "POST"), None))
