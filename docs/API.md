# Laundry Shop API Documentation

Backend REST API for the Laundry Shop Management and Service Tracking System.

- **Base URL:** `http://127.0.0.1:8000`
- **API prefix:** `/api/`
- **Format:** JSON (except the CSV export endpoint)
- **Auth:** DRF token authentication

The domain schema is intentionally simple:

- A **customer** has a name, phone number, and optional address.
- A **service** has a name, price, and optional description.
- An **order** is for exactly one service and stores a weight and computed total.

---

## 1. Authentication

Send the token on every protected request:

```
Authorization: Token <your_token>
```

Obtain a token with `POST /api/auth/login/` or `POST /api/auth/register/`.

### Roles

| Role | Description |
|---|---|
| `admin` | Full access, including the Django admin site |
| `staff` | Manage customers, services, orders, payments, notifications, dashboard, reports |
| `customer` | Read the service catalog and use public order tracking |

There is no customer self-service profile endpoint in this schema. Staff and
admin accounts are created through the Django admin (`/admin/`).

### Register (public)

`POST /api/auth/register/`

```json
{
  "username": "juan",
  "email": "juan@example.com",
  "first_name": "Juan",
  "last_name": "Dela Cruz",
  "phone": "09171234567",
  "password": "Str0ngPass!2345",
  "password_confirm": "Str0ngPass!2345"
}
```

Response `201`:

```json
{
  "success": true,
  "message": "Account created successfully.",
  "token": "abc123...",
  "user": {
    "id": 1,
    "username": "juan",
    "email": "juan@example.com",
    "first_name": "Juan",
    "last_name": "Dela Cruz",
    "full_name": "Juan Dela Cruz",
    "role": "customer",
    "phone": "09171234567",
    "is_active": true,
    "date_joined": "2026-11-06T10:00:00+08:00"
  }
}
```

Registration also creates a customer record using the submitted name and phone.
`phone` is required for registration.

### Login (public)

`POST /api/auth/login/`

```json
{ "username": "juan", "password": "Str0ngPass!2345" }
```

Response `200`: `{ "success": true, "message": "Login successful.", "token": "...", "user": {...} }`

### Logout

`POST /api/auth/logout/` — deletes the current token.

### Current user

`GET /api/auth/me/` — returns the authenticated user.
`PATCH /api/auth/me/` — updates `email`, `first_name`, `last_name`, `phone`.
`role`, `username`, and `is_active` are read-only.

### Change password

`POST /api/auth/change-password/`

```json
{
  "old_password": "Str0ngPass!2345",
  "new_password": "NewStr0ng!2345",
  "new_password_confirm": "NewStr0ng!2345"
}
```

Response includes a new `token`; the old token is invalidated.

---

## 2. Common Conventions

### Pagination

List endpoints return:

```json
{
  "count": 42,
  "next": "http://127.0.0.1:8000/api/orders/?page=2",
  "previous": null,
  "results": []
}
```

Page size is `20`. Use `?page=N`.

### Filtering / search / ordering

- `?search=<text>` on endpoints that support it
- `?ordering=field` or `?ordering=-field`
- Model-specific filters are listed per endpoint

### Error envelope

All handled errors use:

```json
{
  "success": false,
  "status_code": 400,
  "message": "Validation failed.",
  "errors": {
    "field": ["Error message."]
  }
}
```

Common status codes: `400` validation, `401` unauthenticated, `403` forbidden, `404` not found.

### Money

All monetary values are returned as strings with two decimals, e.g. `"140.00"`.

---

## 3. Customers

Staff/admin only.

### List / create

- `GET /api/customers/`
- `POST /api/customers/`

```json
{
  "name": "Maria Santos",
  "phone": "09179876543",
  "address": "123 Main St"
}
```

`name` and `phone` are required. `address` is optional. Phone numbers are not
forced to be unique by this schema.

### Detail

- `GET /api/customers/{id}/`
- `PATCH /api/customers/{id}/`
- `DELETE /api/customers/{id}/` — hard delete

Deleting a customer also deletes their orders (cascade). If any of those orders
has a recorded payment, deletion is rejected with `400` so payment history is
preserved.

### Customer orders

`GET /api/customers/{id}/orders/` — paginated orders for that customer.

Search: `name`, `phone`, `address`.
Ordering: `created_at`, `name`.

---

## 4. Laundry Services

### List / create

- `GET /api/services/` — any authenticated user
- `POST /api/services/` — staff/admin

```json
{
  "name": "Wash and Fold",
  "price": "55.00",
  "description": "Regular wash and fold"
}
```

`name` is required, `price` must be greater than zero, and `description` is
optional.

### Detail

- `GET /api/services/{id}/`
- `PATCH /api/services/{id}/`
- `DELETE /api/services/{id}/` — hard delete

Deleting a service leaves existing orders intact; the order's `service` becomes
`null` and its stored `total_amount` is unchanged.

Search: `name`, `description`.
Ordering: `name`, `price`.

---

## 5. Orders

Staff/admin only. Customers track orders through the public tracking endpoint.

### List / create

- `GET /api/orders/`
- `POST /api/orders/`

```json
{
  "customer": 1,
  "service": 1,
  "weight_kg": "2.00"
}
```

- `customer` and `service` are required.
- `weight_kg` defaults to `1.00` and must be greater than zero.
- `total_amount` is computed as `service.price * weight_kg`.
- `order_number` is generated automatically as `LND-YYYYMMDD-0001`.

Response `201` is the full order object (see below).

### Detail

- `GET /api/orders/{id}/`
- `PATCH /api/orders/{id}/` — update `customer`, `service`, or `weight_kg`
- `DELETE /api/orders/{id}/` — only orders in `Received` status with no payments

Changing the service or weight recalculates `total_amount`.

### Status change

`POST /api/orders/{id}/status/`

```json
{ "status": "Processing", "note": "Started washing" }
```

Response:

```json
{
  "success": true,
  "message": "Order status changed to Processing.",
  "order": { "...": "..." },
  "history": { "...": "..." }
}
```

### History

`GET /api/orders/{id}/history/`

### Order payments

`GET /api/orders/{id}/payments/`

### Order object

```json
{
  "id": 1,
  "order_number": "LND-20261106-0001",
  "customer": 1,
  "customer_name": "Maria Santos",
  "customer_phone": "09179876543",
  "service": 1,
  "service_name": "Wash and Fold",
  "weight_kg": "2.00",
  "total_amount": "110.00",
  "amount_paid": "40.00",
  "balance_due": "70.00",
  "status": "Received",
  "status_display": "Received",
  "payment_status": "Partial",
  "payment_status_display": "Partial",
  "is_ready_for_pickup": false,
  "created_at": "2026-11-06T10:00:00+08:00",
  "updated_at": "2026-11-06T10:00:00+08:00"
}
```

Filters: `status`, `payment_status`, `customer`, `service`.
Search: order number, customer name/phone.
Ordering: `created_at`, `total_amount`, `status`.

---

## 6. Status Workflow

Allowed progression only:

```
Received -> Processing -> Ready -> Claimed
```

Status values are capitalized.

Rules:

- Skipping or moving backwards is rejected with `400`.
- Changing to the current status is rejected.
- An order cannot be marked `Claimed` while it has a remaining balance, unless
  `ALLOW_CLAIM_WITH_BALANCE=True` is set in `.env`.
- Every transition is recorded in the status history.
- Becoming `Ready` automatically creates an in-app notification.

---

## 7. Payments

Staff/admin only.

### List / create

- `GET /api/payments/`
- `POST /api/payments/`

```json
{
  "order": 1,
  "amount": "40.00",
  "method": "gcash",
  "reference": "GC123456",
  "notes": "Down payment"
}
```

`method`: `cash`, `gcash`, `paymaya`, `bank`, `other`

Rules:

- `amount` must be greater than zero and cannot exceed the remaining balance.
- Payments are recorded as `completed`.
- Order `amount_paid` and `payment_status` are recalculated automatically.

### Detail

`GET /api/payments/{id}/`

### Void

`POST /api/payments/{id}/void/`

Voids the payment and recalculates the order. Voiding twice returns `400`.

### Payment status derivation

| Total paid | Status |
|---|---|
| `0` | `Unpaid` |
| `< total_amount` | `Partial` |
| `>= total_amount` | `Paid` |

Filters: `order`, `method`, `status`. Search: order number, reference.

---

## 8. Customer Order Tracking

### Staff tracking

`GET /api/orders/track/{order_number}/` — staff/admin only.

Response:

```json
{
  "order_number": "LND-20261106-0001",
  "customer_name": "Maria Santos",
  "service": 1,
  "service_name": "Wash and Fold",
  "weight_kg": "2.00",
  "status": "Ready",
  "status_display": "Ready",
  "payment_status": "Partial",
  "payment_status_display": "Partial",
  "total_amount": "110.00",
  "amount_paid": "40.00",
  "balance_due": "70.00",
  "is_ready_for_pickup": true,
  "created_at": "2026-11-06T10:00:00+08:00",
  "timeline": [
    {
      "from_status": "",
      "from_status_display": "",
      "to_status": "Received",
      "to_status_display": "Received",
      "note": "Order created.",
      "created_at": "2026-11-06T10:00:00+08:00"
    }
  ]
}
```

### Public tracking

`POST /api/tracking/` — no authentication required

```json
{ "order_number": "LND-20261106-0001", "phone": "09179876543" }
```

Returns the same tracking payload when both values match, otherwise `404`.

---

## 9. Notifications

Staff/admin only. A notification is created automatically when an order becomes
`Ready`.

- `GET /api/notifications/`
- `GET /api/notifications/{id}/`
- `POST /api/notifications/{id}/read/`
- `POST /api/notifications/read-all/`
- `GET /api/notifications/unread-count/`

Notification object:

```json
{
  "id": 1,
  "customer": 1,
  "customer_name": "Maria Santos",
  "order": 1,
  "order_number": "LND-20261106-0001",
  "recipient": null,
  "type": "ready_for_pickup",
  "type_display": "Ready for Pickup",
  "channel": "in_app",
  "channel_display": "In-App",
  "title": "Order ready for pickup",
  "message": "Your order LND-20261106-0001 is ready for pickup...",
  "is_read": false,
  "read_at": null,
  "created_at": "2026-11-06T15:00:00+08:00"
}
```

Filters: `is_read`, `type`, `channel`, `order`. Search: title, message, order
number, customer name.

---

## 10. Dashboard

Staff/admin only.

### Summary

`GET /api/dashboard/summary/`

```json
{
  "total_customers": 12,
  "total_services": 5,
  "total_orders": 40,
  "active_orders": 7,
  "orders_by_status": {
    "Received": 3,
    "Processing": 2,
    "Ready": 2,
    "Claimed": 33
  },
  "ready_for_pickup": 2,
  "unpaid_orders": 4,
  "partial_orders": 1,
  "paid_orders": 35,
  "today_orders": 5,
  "today_revenue": "1250.00",
  "total_revenue": "18450.00",
  "recent_orders": []
}
```

### Recent orders

`GET /api/dashboard/recent-orders/?limit=10` — `limit` is capped at 50.

### Revenue series

`GET /api/dashboard/revenue/?period=daily|weekly|monthly`

```json
{
  "period_type": "daily",
  "start_date": "2026-10-31",
  "results": [
    { "period": "2026-11-06", "total": "1250.00", "count": 4 }
  ]
}
```

---

## 11. Reports

Staff/admin only. All accept `start_date` and `end_date` in `YYYY-MM-DD` format.
Defaults: `end_date` = today, `start_date` = `end_date - 29 days`.

| Endpoint | Description |
|---|---|
| `GET /api/reports/sales/` | Daily revenue, payment count, total orders |
| `GET /api/reports/orders/` | Order counts by status and by service |
| `GET /api/reports/payments/` | Collected totals by payment method |
| `GET /api/reports/customers/` | Top customers by spend (max 20) |
| `GET /api/reports/services/` | Orders, weight, and revenue per service |
| `GET /api/reports/sales/export/` | CSV export of the sales report |

### Sales

```json
{
  "start_date": "2026-10-31",
  "end_date": "2026-11-06",
  "total_revenue": "225.00",
  "total_payments": 2,
  "total_orders": 2,
  "results": [
    { "date": "2026-11-03", "revenue": "25.00", "payments": 1 },
    { "date": "2026-11-06", "revenue": "200.00", "payments": 1 }
  ]
}
```

### Orders

```json
{
  "start_date": "2026-10-31",
  "end_date": "2026-11-06",
  "total_orders": 2,
  "by_status": {
    "Received": 0,
    "Processing": 1,
    "Ready": 1,
    "Claimed": 0
  },
  "by_service": [
    {
      "service": "Wash and Fold",
      "orders": 1,
      "weight_kg": "2.00",
      "revenue": "200.00"
    }
  ]
}
```

### Payments

```json
{
  "start_date": "2026-10-31",
  "end_date": "2026-11-06",
  "grand_total": "225.00",
  "results": [
    { "method": "cash", "method_display": "Cash", "total": "200.00", "count": 1 },
    { "method": "gcash", "method_display": "GCash", "total": "25.00", "count": 1 }
  ]
}
```

### Customers

```json
{
  "start_date": "2026-10-23",
  "end_date": "2026-11-06",
  "results": [
    {
      "customer_id": 1,
      "customer_name": "Report One",
      "phone": "09177770001",
      "total_spent": "225.00",
      "orders": 2
    }
  ]
}
```

### Services

```json
{
  "start_date": "2026-10-31",
  "end_date": "2026-11-06",
  "results": [
    {
      "service_id": 1,
      "service": "Wash and Fold",
      "orders": 1,
      "weight_kg": "2.00",
      "revenue": "200.00"
    }
  ]
}
```

### CSV export

`GET /api/reports/sales/export/?start_date=2026-11-01&end_date=2026-11-06`

Returns `text/csv` with columns `Date, Revenue, Payments` and a final `TOTAL` row.

---

## 12. Quick curl examples

Login:

```bash
curl -X POST http://127.0.0.1:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"juan","password":"Str0ngPass!2345"}'
```

Create a customer:

```bash
curl -X POST http://127.0.0.1:8000/api/customers/ \
  -H "Authorization: Token YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Maria Santos","phone":"09179876543","address":"123 Main St"}'
```

Create an order:

```bash
curl -X POST http://127.0.0.1:8000/api/orders/ \
  -H "Authorization: Token YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"customer":1,"service":1,"weight_kg":"2.00"}'
```

Advance status:

```bash
curl -X POST http://127.0.0.1:8000/api/orders/1/status/ \
  -H "Authorization: Token YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"Processing","note":"Started washing"}'
```

Record a payment:

```bash
curl -X POST http://127.0.0.1:8000/api/payments/ \
  -H "Authorization: Token YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"order":1,"amount":"40.00","method":"cash"}'
```

Public tracking:

```bash
curl -X POST http://127.0.0.1:8000/api/tracking/ \
  -H "Content-Type: application/json" \
  -d '{"order_number":"LND-20261106-0001","phone":"09179876543"}'
```
