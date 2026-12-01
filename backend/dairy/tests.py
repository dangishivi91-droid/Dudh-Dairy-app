from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Farmer, MilkCollection


class DairyAPITests(APITestCase):
    def setUp(self):
        self.farmer = Farmer.objects.create(
            name="Ramesh Patel",
            code="F-102",
            color="mint",
        )
        self.collection = MilkCollection.objects.create(
            farmer=self.farmer,
            milk_type="Cow milk",
            litres=Decimal("18.50"),
            fat=Decimal("4.20"),
            amount=Decimal("832.00"),
            status="Pending",
        )

    def test_dashboard_summary_and_chart_range(self):
        url = reverse("dashboard-summary")
        response = self.client.get(url, {"range": "last_week"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["stats"]["active_farmers"], 1)
        self.assertEqual(response.data["stats"]["today_collection_litres"], 18.5)
        self.assertEqual(response.data["stats"]["pending_payments"], 832.0)
        self.assertEqual(response.data["chart"]["range"], "last_week")
        self.assertEqual(len(response.data["chart"]["series"]), 7)
        self.assertEqual(response.data["quality"]["avg_fat"], 4.2)

    def test_create_verify_and_verify_all(self):
        list_url = reverse("collection-list")
        create_res = self.client.post(
            list_url,
            {
                "farmer": self.farmer.id,
                "milk_type": "Buffalo milk",
                "litres": "10.00",
                "fat": "6.50",
                "amount": "650.00",
                "status": "Pending",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)

        verify_all_url = reverse("collection-verify-all")
        verify_res = self.client.post(verify_all_url)
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertEqual(verify_res.data["verified_count"], 2)

    def test_settings_reports_and_support(self):
        settings_url = reverse("dairy-settings")
        patch_res = self.client.patch(
            settings_url,
            {"admin_name": "Shivani", "avg_snf": "8.90"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["initials"], "SH")

        reports_res = self.client.get(reverse("dairy-reports"))
        self.assertEqual(reports_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(reports_res.data["by_milk_type"]), 1)

        csv_res = self.client.get(reverse("dairy-reports-export"))
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", csv_res["Content-Type"])

        support_res = self.client.post(
            reverse("support-list"),
            {"subject": "Rate sync", "message": "Need help updating fat chart."},
            format="json",
        )
        self.assertEqual(support_res.status_code, status.HTTP_201_CREATED)
