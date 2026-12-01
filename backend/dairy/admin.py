from django.contrib import admin

from .models import DairySettings, Farmer, MilkCollection, SupportTicket


@admin.register(Farmer)
class FarmerAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "phone", "color", "is_active")
    search_fields = ("code", "name")
    list_filter = ("is_active", "color")


@admin.register(MilkCollection)
class MilkCollectionAdmin(admin.ModelAdmin):
    list_display = ("farmer", "milk_type", "litres", "fat", "amount", "status", "collected_at")
    search_fields = ("farmer__name", "farmer__code")
    list_filter = ("status", "milk_type")


@admin.register(DairySettings)
class DairySettingsAdmin(admin.ModelAdmin):
    list_display = ("dairy_name", "admin_name", "cow_rate", "buffalo_rate")


@admin.register(SupportTicket)
class SupportTicketAdmin(admin.ModelAdmin):
    list_display = ("subject", "status", "created_at")
