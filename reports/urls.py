from django.urls import path

from .views import (
    CustomersReportView,
    OrdersReportView,
    PaymentsReportView,
    SalesExportView,
    SalesReportView,
    ServicesReportView,
)

app_name = "reports"

urlpatterns = [
    path("sales/export/", SalesExportView.as_view(), name="sales-export"),
    path("sales/", SalesReportView.as_view(), name="sales"),
    path("orders/", OrdersReportView.as_view(), name="orders"),
    path("payments/", PaymentsReportView.as_view(), name="payments"),
    path("customers/", CustomersReportView.as_view(), name="customers"),
    path("services/", ServicesReportView.as_view(), name="services"),
]
