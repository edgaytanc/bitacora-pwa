from decimal import Decimal, ROUND_HALF_UP
import os
import uuid

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import IntegrityError, models, transaction
from django.db.models import Max, Sum
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone

from logs.models import Client, Organization


def _delete_field_file_on_commit(file_field) -> None:
    """Elimina un archivo en storage al confirmar la transacción para evitar huérfanos."""
    if not file_field or not getattr(file_field, "name", None):
        return
    file_name = file_field.name
    storage = file_field.storage

    def _cleanup():
        try:
            if storage and storage.exists(file_name):
                storage.delete(file_name)
        except OSError:
            pass

    transaction.on_commit(_cleanup)


def workshop_intake_signature_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1].lower() or ".png"
    return f"orgs/{instance.organization_id}/workshop/{instance.id}/signatures/intake_{uuid.uuid4()}{ext}"


def workshop_delivery_signature_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1].lower() or ".png"
    return f"orgs/{instance.organization_id}/workshop/{instance.id}/signatures/delivery_{uuid.uuid4()}{ext}"


def workshop_photo_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1].lower() or ".jpg"
    org_id = instance.order.organization_id
    return f"orgs/{org_id}/workshop/{instance.order_id}/photos/{instance.id}{ext}"


class WorkshopOrder(models.Model):
    class Status(models.TextChoices):
        NEW = "NEW", "Nuevo"
        IN_PROGRESS = "IN_PROGRESS", "En progreso"
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pendiente confirmación"
        READY_FOR_DELIVERY = "READY_FOR_DELIVERY", "Lista para entrega"
        DELIVERED = "DELIVERED", "Entregado"
        CANCELLED = "CANCELLED", "Cancelado"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="workshop_orders",
        verbose_name="Organización",
    )
    sequence_number = models.PositiveIntegerField(
        "Secuencia correlativa",
        editable=False,
    )
    order_number = models.CharField(
        "Número de orden",
        max_length=20,
        editable=False,
    )
    client = models.ForeignKey(
        Client,
        on_delete=models.PROTECT,
        related_name="workshop_orders",
        verbose_name="Cliente",
    )
    assigned_technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_workshop_orders",
        verbose_name="Técnico asignado",
    )
    status = models.CharField(
        "Estado",
        max_length=30,
        choices=Status.choices,
        default=Status.NEW,
    )
    is_urgent = models.BooleanField("Celeridad / Urgente", default=False)

    # Datos del equipo
    device_model = models.CharField("Modelo del equipo", max_length=200)
    serial_number = models.CharField("Número de serie", max_length=120, blank=True)
    device_password = models.CharField(
        "Contraseña / PIN del equipo", max_length=120, blank=True
    )
    has_charger = models.BooleanField("Incluye cargador", default=False)
    has_bag = models.BooleanField("Incluye funda / maletín", default=False)
    requires_backup = models.BooleanField("Requiere respaldo", default=False)
    backup_notes = models.TextField("Notas de respaldo", blank=True)

    # Recepción
    reported_fault = models.TextField("Falla reportada")
    physical_condition = models.TextField("Condición física", blank=True)
    general_notes = models.TextField("Notas generales", blank=True)

    # Diagnóstico y resolución técnica
    technical_diagnosis = models.TextField(
        "Diagnóstico técnico", blank=True, default=""
    )
    resolution_notes = models.TextField(
        "Trabajo realizado / Resolución", blank=True, default=""
    )

    # Firmas y entrega
    intake_signature = models.ImageField(
        "Firma de recepción",
        upload_to=workshop_intake_signature_upload_to,
        max_length=255,
        null=True,
        blank=True,
    )
    intake_signed_by_name = models.CharField(
        "Firmado en recepción por", max_length=150, blank=True
    )
    delivery_signature = models.ImageField(
        "Firma de entrega",
        upload_to=workshop_delivery_signature_upload_to,
        max_length=255,
        null=True,
        blank=True,
    )
    delivered_to_name = models.CharField("Entregado a", max_length=150, blank=True)
    delivered_at = models.DateTimeField("Fecha de entrega", null=True, blank=True)

    # Código de barras y monto
    barcode_value = models.CharField(
        "Código de barras",
        max_length=64,
        editable=False,
    )
    total_amount = models.DecimalField(
        "Monto total",
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )

    # Auditoría y timestamps
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_workshop_orders",
        verbose_name="Creado por",
    )
    created_at = models.DateTimeField("Creado el", auto_now_add=True)
    updated_at = models.DateTimeField("Actualizado el", auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Orden de taller"
        verbose_name_plural = "Órdenes de taller"
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "sequence_number"],
                name="unique_workshop_seq_per_org",
            ),
            models.UniqueConstraint(
                fields=["organization", "order_number"],
                name="unique_workshop_order_number_per_org",
            ),
            models.UniqueConstraint(
                fields=["organization", "barcode_value"],
                name="unique_workshop_barcode_per_org",
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization", "status"],
                name="workshop_ord_org_status_idx",
            ),
            models.Index(
                fields=["organization", "assigned_technician"],
                name="workshop_ord_org_tech_idx",
            ),
            models.Index(
                fields=["organization", "is_urgent"],
                name="workshop_ord_org_urgent_idx",
            ),
            models.Index(
                fields=["organization", "-created_at"],
                name="workshop_ord_org_created_idx",
            ),
        ]

    def __str__(self):
        return f"{self.order_number} - {self.device_model} ({self.client.name})"

    def recalculate_total(self, save: bool = True) -> Decimal:
        total = self.items.aggregate(total=Sum("subtotal")).get("total") or Decimal("0.00")
        total = Decimal(total).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        self.total_amount = total
        if save and self.pk:
            now = timezone.now()
            self.updated_at = now
            WorkshopOrder.objects.filter(pk=self.pk).update(
                total_amount=total, updated_at=now
            )
        return total

    def save(self, *args, **kwargs):
        if self.organization_id is None and self.client_id is not None:
            self.organization_id = self.client.organization_id

        if not self.order_number:
            custom_barcode = bool(self.barcode_value)
            max_attempts = 5
            for attempt in range(max_attempts):
                try:
                    with transaction.atomic():
                        if self.organization_id:
                            Organization.objects.select_for_update().get(
                                pk=self.organization_id
                            )
                        seq_qs = WorkshopOrder.objects.all()
                        if self.organization_id:
                            seq_qs = seq_qs.filter(organization_id=self.organization_id)
                        last_seq = (
                            seq_qs.aggregate(max_val=Max("sequence_number")).get(
                                "max_val"
                            )
                            or 1000
                        )
                        next_seq = last_seq + 1
                        self.sequence_number = next_seq
                        self.order_number = f"A{next_seq}"
                        if not custom_barcode:
                            self.barcode_value = f"TRX-{self.order_number}"
                        super().save(*args, **kwargs)
                        return
                except IntegrityError:
                    self.sequence_number = None
                    self.order_number = ""
                    if not custom_barcode:
                        self.barcode_value = ""
                    if attempt == max_attempts - 1:
                        raise
            return

        if not self.barcode_value:
            self.barcode_value = f"TRX-{self.order_number}"
        super().save(*args, **kwargs)


class WorkshopOrderItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        WorkshopOrder,
        on_delete=models.CASCADE,
        related_name="items",
        verbose_name="Orden de taller",
    )
    description = models.CharField("Descripción", max_length=255)
    quantity = models.DecimalField(
        "Cantidad",
        max_digits=10,
        decimal_places=2,
        default=Decimal("1.00"),
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    unit_price = models.DecimalField(
        "Precio unitario",
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    subtotal = models.DecimalField(
        "Subtotal",
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        editable=False,
    )
    created_at = models.DateTimeField("Creado el", auto_now_add=True)
    updated_at = models.DateTimeField("Actualizado el", auto_now=True)

    class Meta:
        ordering = ["created_at"]
        verbose_name = "Ítem de orden de taller"
        verbose_name_plural = "Ítems de orden de taller"

    def __str__(self):
        return f"{self.description} ({self.quantity} x {self.unit_price})"

    def save(self, *args, **kwargs):
        qty = Decimal(self.quantity)
        price = Decimal(self.unit_price)
        self.subtotal = (qty * price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if kwargs.get("update_fields") is not None:
            update_fields = set(kwargs["update_fields"])
            update_fields.add("subtotal")
            kwargs["update_fields"] = list(update_fields)
        super().save(*args, **kwargs)
        self.order.recalculate_total(save=True)


@receiver(post_delete, sender=WorkshopOrderItem)
def _recalculate_order_total_on_item_delete(sender, instance, **kwargs):
    order = WorkshopOrder.objects.filter(pk=instance.order_id).first()
    if order is not None:
        order.recalculate_total(save=True)


class WorkshopOrderPhoto(models.Model):
    class PhotoType(models.TextChoices):
        INTAKE = "INTAKE", "Recepción"
        DIAGNOSIS = "DIAGNOSIS", "Diagnóstico"
        DELIVERY = "DELIVERY", "Entrega"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        WorkshopOrder,
        on_delete=models.CASCADE,
        related_name="photos",
        verbose_name="Orden de taller",
    )
    image = models.ImageField(
        "Fotografía",
        upload_to=workshop_photo_upload_to,
        max_length=255,
    )
    photo_type = models.CharField(
        "Tipo de fotografía",
        max_length=20,
        choices=PhotoType.choices,
        default=PhotoType.INTAKE,
    )
    caption = models.CharField("Descripción", max_length=255, blank=True)
    uploaded_at = models.DateTimeField("Subida el", auto_now_add=True)

    class Meta:
        ordering = ["uploaded_at"]
        verbose_name = "Fotografía de taller"
        verbose_name_plural = "Fotografías de taller"

    def __str__(self):
        return f"Foto {self.photo_type} - {self.order.order_number}"


@receiver(post_delete, sender=WorkshopOrderPhoto)
def _delete_workshop_photo_file_on_delete(sender, instance, **kwargs):
    _delete_field_file_on_commit(instance.image)


@receiver(post_delete, sender=WorkshopOrder)
def _delete_workshop_order_signatures_on_delete(sender, instance, **kwargs):
    _delete_field_file_on_commit(instance.intake_signature)
    _delete_field_file_on_commit(instance.delivery_signature)


class WorkshopStatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        WorkshopOrder,
        on_delete=models.CASCADE,
        related_name="status_history",
        verbose_name="Orden de taller",
    )
    from_status = models.CharField(
        "Estado anterior",
        max_length=30,
        choices=WorkshopOrder.Status.choices,
        blank=True,
    )
    to_status = models.CharField(
        "Nuevo estado",
        max_length=30,
        choices=WorkshopOrder.Status.choices,
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="workshop_status_changes",
        verbose_name="Modificado por",
    )
    notes = models.TextField("Notas", blank=True)
    changed_at = models.DateTimeField("Fecha de cambio", auto_now_add=True)

    class Meta:
        ordering = ["-changed_at"]
        verbose_name = "Historial de estado de taller"
        verbose_name_plural = "Historial de estados de taller"

    def __str__(self):
        return f"{self.order.order_number}: {self.from_status} -> {self.to_status}"
