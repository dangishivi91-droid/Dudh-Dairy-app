from decimal import Decimal

from rest_framework import serializers

from .models import DairySettings, Farmer, MilkCollection, SupportTicket


class FarmerSerializer(serializers.ModelSerializer):
    initials = serializers.ReadOnlyField()
    total_litres = serializers.SerializerMethodField()
    total_amount = serializers.SerializerMethodField()
    collections_count = serializers.SerializerMethodField()

    class Meta:
        model = Farmer
        fields = [
            "id",
            "name",
            "code",
            "phone",
            "color",
            "is_active",
            "initials",
            "total_litres",
            "total_amount",
            "collections_count",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "initials",
            "total_litres",
            "total_amount",
            "collections_count",
            "created_at",
        ]

    def get_total_litres(self, obj) -> float:
        return float(sum((c.litres for c in obj.collections.all()), Decimal("0")))

    def get_total_amount(self, obj) -> float:
        return float(sum((c.amount for c in obj.collections.all()), Decimal("0")))

    def get_collections_count(self, obj) -> int:
        return obj.collections.count()


class MilkCollectionSerializer(serializers.ModelSerializer):
    farmer_name = serializers.CharField(source="farmer.name", read_only=True)
    farmer_code = serializers.CharField(source="farmer.code", read_only=True)
    farmer_initials = serializers.CharField(source="farmer.initials", read_only=True)
    farmer_color = serializers.CharField(source="farmer.color", read_only=True)

    class Meta:
        model = MilkCollection
        fields = [
            "id",
            "farmer",
            "farmer_name",
            "farmer_code",
            "farmer_initials",
            "farmer_color",
            "milk_type",
            "litres",
            "fat",
            "amount",
            "status",
            "collected_at",
        ]
        read_only_fields = [
            "id",
            "farmer_name",
            "farmer_code",
            "farmer_initials",
            "farmer_color",
            "collected_at",
        ]

    def validate_litres(self, value):
        if value <= 0:
            raise serializers.ValidationError("Quantity in litres must be positive.")
        return value

    def validate_fat(self, value):
        if value <= 0 or value > 15:
            raise serializers.ValidationError("Fat percentage must be between 0 and 15.")
        return value

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be positive.")
        return value


class DairySettingsSerializer(serializers.ModelSerializer):
    initials = serializers.ReadOnlyField()

    class Meta:
        model = DairySettings
        fields = [
            "id",
            "admin_name",
            "admin_role",
            "dairy_name",
            "initials",
            "avg_snf",
            "temperature_c",
            "cow_rate",
            "buffalo_rate",
        ]
        read_only_fields = ["id", "initials"]


class SupportTicketSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportTicket
        fields = ["id", "subject", "message", "status", "created_at"]
        read_only_fields = ["id", "status", "created_at"]
