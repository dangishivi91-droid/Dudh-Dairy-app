from decimal import Decimal

from django.core.management.base import BaseCommand

from dairy.models import Farmer, MilkCollection


INITIAL_DATA = [
    {
        "farmer": {"name": "Ramesh Patel", "code": "F-102", "color": "mint"},
        "collection": {
            "milk_type": "Cow milk",
            "litres": Decimal("18.50"),
            "fat": Decimal("4.20"),
            "amount": Decimal("832.00"),
            "status": "Verified",
        },
    },
    {
        "farmer": {"name": "Sita Devi", "code": "F-118", "color": "peach"},
        "collection": {
            "milk_type": "Buffalo milk",
            "litres": Decimal("24.00"),
            "fat": Decimal("6.80"),
            "amount": Decimal("1560.00"),
            "status": "Verified",
        },
    },
    {
        "farmer": {"name": "Mohan Yadav", "code": "F-087", "color": "lavender"},
        "collection": {
            "milk_type": "Cow milk",
            "litres": Decimal("12.00"),
            "fat": Decimal("3.90"),
            "amount": Decimal("516.00"),
            "status": "Pending",
        },
    },
    {
        "farmer": {"name": "Kavita Sharma", "code": "F-121", "color": "yellow"},
        "collection": {
            "milk_type": "Cow milk",
            "litres": Decimal("20.50"),
            "fat": Decimal("4.50"),
            "amount": Decimal("943.00"),
            "status": "Verified",
        },
    },
]


class Command(BaseCommand):
    help = "Seed initial farmers and milk collections for DudhSetu."

    def handle(self, *args, **options):
        created_farmers = 0
        created_collections = 0

        for entry in INITIAL_DATA:
            farmer_data = entry["farmer"]
            farmer, created = Farmer.objects.get_or_create(
                code=farmer_data["code"],
                defaults={
                    "name": farmer_data["name"],
                    "color": farmer_data["color"],
                },
            )
            if created:
                created_farmers += 1

            if not farmer.collections.exists():
                MilkCollection.objects.create(farmer=farmer, **entry["collection"])
                created_collections += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {created_farmers} farmers and {created_collections} collections."
            )
        )
