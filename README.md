# Laundry Shop Management and Service Tracking System

Backend REST API for a laundry shop: customer management, service catalog,
single-service orders, status tracking, payments, ready-for-pickup notifications,
dashboard metrics, and reports.

Built with **Django**, **Django REST Framework**, and **SQLite**. The project is
backend-only; no frontend files are included.

---

## Features

- **Authentication & roles** — token auth, registration, login/logout,
  password change, and `admin` / `staff` / `customer` role separation.
- **Customers** — staff CRUD with name, phone, and optional address.
- **Laundry services** — service catalog with name, price, and description.
- **Orders** — order numbers (`LND-YYYYMMDD-0001`), one service per order,
  weight, and a total computed from `service.price * weight_kg`.
- **Status workflow** — enforced `Received → Processing → Ready → Claimed`
  transitions with a full audit trail.
- **Payments** — cash / GCash / Maya / bank, overpayment protection, voiding,
  and automatic `Unpaid` / `Partial` / `Paid` derivation.
- **Tracking** — staff tracking and public tracking by order number + phone
  number, with a status timeline.
- **Notifications** — automatic in-app notification when an order becomes
  ready for pickup, plus read/unread endpoints.
- **Dashboard** — summary counters, recent orders, and daily/weekly/monthly
  revenue.
- **Reports** — sales, orders, payments, customers, services, and CSV export.

Full endpoint reference: [`docs/API.md`](docs/API.md).

---

## Tech Stack

| Component | Version |
|---|---|
| Python | 3.14+ |
| Django | 6.1.3 |
| Django REST Framework | 3.18.3 |
| django-filter | 25.2 |
| python-dotenv | 1.2.3 |
| Database | SQLite |

---

## Project Structure

```
Laundry Shop/
├── config/            # Project settings, root URLs, exception handler
├── accounts/          # Custom user model, auth endpoints, permissions
├── customers/         # Customer records and order history
├── services/          # Laundry service catalog
├── orders/            # Orders, status workflow, tracking
├── payments/          # Payments and voiding
├── notifications/     # In-app notifications
├── dashboard/         # Dashboard summary and revenue
├── reports/           # Reports and CSV export
├── docs/API.md        # API documentation
├── manage.py
├── requirements.txt
└── .env.example
```

---

## Getting Started

### Prerequisites

- Python 3.14 or newer
- PowerShell (Windows) or any shell

### 1. Create and activate a virtual environment

```powershell
python -m venv .venv
& ".\.venv\Scripts\Activate.ps1"
```

### 2. Install dependencies

```powershell
pip install -r requirements.txt
```

### 3. Configure environment variables

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set a strong `SECRET_KEY` before deploying anywhere.

| Variable | Default | Purpose |
|---|---|---|
| `SECRET_KEY` | dev placeholder | Django secret key |
| `DEBUG` | `True` | Debug mode |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Comma-separated allowed hosts |
| `ALLOW_CLAIM_WITH_BALANCE` | `False` | Allow claiming orders with a balance |
| `DASHBOARD_RECENT_ORDERS_LIMIT` | `10` | Recent orders on the dashboard |

### 4. Apply migrations

```powershell
& ".\.venv\Scripts\python.exe" manage.py migrate
```

### 5. Create an admin account

```powershell
& ".\.venv\Scripts\python.exe" manage.py createsuperuser
```

Superusers are automatically assigned the `admin` role. Staff accounts can be
created through the Django admin at `/admin/`.

### 6. Run the development server

```powershell
& ".\.venv\Scripts\python.exe" manage.py runserver
```

- API base: `http://127.0.0.1:8000/api/`
- Django admin: `http://127.0.0.1:8000/admin/`

---

## Running Tests

```powershell
& ".\.venv\Scripts\python.exe" manage.py test
```

Run a single module:

```powershell
& ".\.venv\Scripts\python.exe" manage.py test orders
& ".\.venv\Scripts\python.exe" manage.py test reports
```

The suite covers auth, customers, services, orders, workflow, payments,
tracking, notifications, dashboard, and reports.

---

## Domain Model

### Customer

| Field | Type |
|---|---|
| `name` | `CharField(100)` |
| `phone` | `CharField(20)` |
| `address` | `TextField` (optional) |
| `created_at` | `DateTimeField` |

### Service

| Field | Type |
|---|---|
| `name` | `CharField(100)` |
| `price` | `DecimalField(10, 2)` |
| `description` | `TextField` (optional) |

### Order

| Field | Type |
|---|---|
| `order_number` | `CharField(20, unique)` |
| `customer` | FK → Customer (`CASCADE`) |
| `service` | FK → Service (`SET_NULL`) |
| `weight_kg` | `DecimalField(5, 2)`, default `1.00` |
| `total_amount` | `DecimalField(10, 2)`, computed |
| `status` | `Received`, `Processing`, `Ready`, `Claimed` |
| `payment_status` | `Unpaid`, `Partial`, `Paid` |
| `created_at` / `updated_at` | timestamps |

`amount_paid` and `balance_due` are derived from completed payments.

---

## Business Rules

- **Order workflow** only moves forward:
  `Received → Processing → Ready → Claimed`.
- **Order total** is recalculated from the service price and weight whenever the
  service or weight changes.
- **Order editing** — orders can only be deleted while `Received` and with no
  payments.
- **Payments** cannot exceed the remaining balance, and are voided rather than
  deleted. Order payment status is recalculated automatically.
- **Claim guard** — an order cannot be marked `Claimed` with an outstanding
  balance unless `ALLOW_CLAIM_WITH_BALANCE=True`.
- **Notifications** — marking an order `Ready` creates an in-app notification.
- **Deletes** — customers and services are hard-deleted. Deleting a customer
  cascades to their orders, but is blocked if any order has a recorded payment.
  Deleting a service leaves orders intact with `service = null`.
- **Access control** — staff/admin manage shop operations. Customers can read
  the service catalog and use public tracking.

---

## Authentication Quick Start

Register a customer:

```powershell
$body = @{
  username = "juan"
  email = "juan@example.com"
  first_name = "Juan"
  last_name = "Dela Cruz"
  phone = "09171234567"
  password = "Str0ngPass!2345"
  password_confirm = "Str0ngPass!2345"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/auth/register/" `
  -ContentType "application/json" -Body $body
```

Use the returned token on protected requests:

```
Authorization: Token <your_token>
```

See [`docs/API.md`](docs/API.md) for request/response examples for every module.

---

## Notes

- Email uses Django's console backend in development; notifications are stored
  in the database as in-app records.
- `db.sqlite3` is intentionally ignored by Git. Recreate it with `migrate`.
- This repository contains the backend only. Any client application should be
  developed separately against this API.
