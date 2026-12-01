from django.db import models


class Farmer(models.Model):
    COLOR_CHOICES = [
        ("mint", "Mint"),
        ("peach", "Peach"),
        ("lavender", "Lavender"),
        ("yellow", "Yellow"),
    ]

    name = models.CharField(max_length=120)
    code = models.CharField(max_length=20, unique=True)
    phone = models.CharField(max_length=20, blank=True, default="")
    color = models.CharField(max_length=20, choices=COLOR_CHOICES, default="mint")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["code"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"

    @property
    def initials(self) -> str:
        parts = [part for part in self.name.strip().split() if part]
        if not parts:
            return "F"
        if len(parts) == 1:
            return parts[0][:2].upper()
        return f"{parts[0][0]}{parts[-1][0]}".upper()


class MilkCollection(models.Model):
    MILK_TYPE_CHOICES = [
        ("Cow milk", "Cow milk"),
        ("Buffalo milk", "Buffalo milk"),
    ]

    STATUS_CHOICES = [
        ("Verified", "Verified"),
        ("Pending", "Pending"),
    ]

    farmer = models.ForeignKey(
        Farmer,
        on_delete=models.CASCADE,
        related_name="collections",
    )
    milk_type = models.CharField(
        max_length=20,
        choices=MILK_TYPE_CHOICES,
        default="Cow milk",
    )
    litres = models.DecimalField(max_digits=7, decimal_places=2)
    fat = models.DecimalField(max_digits=4, decimal_places=2)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="Pending",
    )
    collected_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-collected_at", "-id"]

    def __str__(self) -> str:
        return f"{self.farmer.code} - {self.litres} L ({self.status})"


class DairySettings(models.Model):
    admin_name = models.CharField(max_length=120, default="Shivani")
    admin_role = models.CharField(max_length=120, default="Dairy administrator")
    dairy_name = models.CharField(max_length=120, default="DudhSetu")
    avg_snf = models.DecimalField(max_digits=4, decimal_places=2, default=8.70)
    temperature_c = models.DecimalField(max_digits=4, decimal_places=2, default=4.20)
    cow_rate = models.DecimalField(max_digits=6, decimal_places=2, default=45.00)
    buffalo_rate = models.DecimalField(max_digits=6, decimal_places=2, default=65.00)

    def __str__(self) -> str:
        return f"{self.dairy_name} ({self.admin_name})"

    @property
    def initials(self) -> str:
        parts = [part for part in self.admin_name.strip().split() if part]
        if not parts:
            return "AD"
        if len(parts) == 1:
            return parts[0][:2].upper()
        return f"{parts[0][0]}{parts[-1][0]}".upper()


class SupportTicket(models.Model):
    subject = models.CharField(max_length=160)
    message = models.TextField()
    status = models.CharField(max_length=20, default="Open")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.subject} ({self.status})"
