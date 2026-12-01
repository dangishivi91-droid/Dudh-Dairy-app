from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    DairySettingsView,
    DashboardSummaryView,
    ExportCollectionsCSVView,
    FarmerViewSet,
    MilkCollectionViewSet,
    ReportsView,
    SupportTicketViewSet,
)

router = DefaultRouter()
router.register(r"farmers", FarmerViewSet, basename="farmer")
router.register(r"collections", MilkCollectionViewSet, basename="collection")
router.register(r"support", SupportTicketViewSet, basename="support")

urlpatterns = [
    path("dashboard/", DashboardSummaryView.as_view(), name="dashboard-summary"),
    path("settings/", DairySettingsView.as_view(), name="dairy-settings"),
    path("reports/", ReportsView.as_view(), name="dairy-reports"),
    path("reports/export/", ExportCollectionsCSVView.as_view(), name="dairy-reports-export"),
    path("", include(router.urls)),
]
