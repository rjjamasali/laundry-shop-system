from django.urls import path

from .views import DashboardSummaryView, RecentOrdersView, RevenueReportView

app_name = "dashboard"

urlpatterns = [
    path("summary/", DashboardSummaryView.as_view(), name="summary"),
    path("recent-orders/", RecentOrdersView.as_view(), name="recent-orders"),
    path("revenue/", RevenueReportView.as_view(), name="revenue"),
]
