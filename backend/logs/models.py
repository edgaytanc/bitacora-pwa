import os
import uuid
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models, transaction
from django.db.models import Max


def org_logo_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1].lower() or ".png"
    return f"orgs/{instance.id}/logos/{uuid.uuid4()}{ext}"


def signature_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1].lower() or ".png"
    return f"orgs/{instance.organization_id}/logs/{instance.id}/signatures/{uuid.uuid4()}{ext}"


def photo_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1].lower() or ".jpg"
    org_id = instance.service_log.organization_id
    return f"orgs/{org_id}/logs/{instance.service_log_id}/photos/{instance.id}{ext}"


class Organization(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField("Nombre", max_length=200)
    tax_id = models.CharField("RFC / NIF / Tax ID", max_length=50, blank=True)
    phone = models.CharField("Teléfono", max_length=50, blank=True)
    email = models.EmailField("Correo electrónico", blank=True)
    address = models.TextField("Dirección", blank=True)
    logo = models.ImageField(
        "Logotipo", upload_to=org_logo_upload_to, max_length=255, null=True, blank=True
    )
    webhook_url = models.URLField("Webhook URL", blank=True)
    created_at = models.DateTimeField("Creado el", auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Organización"
        verbose_name_plural = "Organizaciones"

    def __str__(self):
        return self.name


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Administrador"
        TECHNICIAN = "TECHNICIAN", "Técnico"
        RECEPTION = "RECEPTION", "Recepción"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="users",
        null=True,
        blank=True,
        verbose_name="Organización",
    )
    role = models.CharField(
        "Rol",
        max_length=20,
        choices=Role.choices,
        default=Role.TECHNICIAN,
    )

    class Meta:
        ordering = ["username"]
        verbose_name = "Usuario"
        verbose_name_plural = "Usuarios"

    def __str__(self):
        return f"{self.get_full_name() or self.username} ({self.role})"


class Client(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="clients",
        verbose_name="Organización",
    )
    name = models.CharField("Razón social / Nombre", max_length=200)
    contact_name = models.CharField("Nombre de contacto", max_length=150, blank=True)
    contact_email = models.EmailField("Correo de contacto", blank=True)
    phone = models.CharField("Teléfono", max_length=50, blank=True)
    address = models.TextField("Dirección", blank=True)
    is_active = models.BooleanField("Activo", default=True)
    created_at = models.DateTimeField("Creado el", auto_now_add=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Cliente"
        verbose_name_plural = "Clientes"
        indexes = [
            models.Index(fields=["organization", "name"]),
            models.Index(
                fields=["organization", "is_active"],
                name="logs_client_org_active_idx",
            ),
        ]

    def __str__(self):
        return self.name


class ServiceLog(models.Model):
    class ServiceType(models.TextChoices):
        PREVENTIVE = "PREVENTIVE", "Preventivo"
        CORRECTIVE = "CORRECTIVE", "Correctivo"
        INSTALLATION = "INSTALLATION", "Instalación"
        SURVEY = "SURVEY", "Levantamiento / Inspección"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Borrador"
        SYNCED = "SYNCED", "Sincronizado"
        SIGNED = "SIGNED", "Firmado"
        CLOSED = "CLOSED", "Cerrado"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=True)
    correlative = models.PositiveIntegerField("Folio correlativo", editable=False)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="service_logs",
        verbose_name="Organización",
    )
    client = models.ForeignKey(
        Client,
        on_delete=models.PROTECT,
        related_name="service_logs",
        verbose_name="Cliente",
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="service_logs",
        verbose_name="Técnico",
    )
    assignment = models.ForeignKey(
        "ServiceAssignment",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="service_logs",
        verbose_name="Asignación de servicio",
    )
    service_type = models.CharField(
        "Tipo de servicio",
        max_length=20,
        choices=ServiceType.choices,
        default=ServiceType.CORRECTIVE,
    )
    equipment_info = models.JSONField(
        "Información del equipo", default=dict, blank=True
    )
    checklist = models.JSONField("Checklist de verificación", default=list, blank=True)
    findings = models.TextField("Diagnóstico / Hallazgos")
    work_done = models.TextField("Trabajo realizado", blank=True)
    status = models.CharField(
        "Estado",
        max_length=20,
        choices=Status.choices,
        default=Status.SYNCED,
    )
    started_at = models.DateTimeField("Inicio de visita")
    finished_at = models.DateTimeField("Fin de visita", null=True, blank=True)
    synced_at = models.DateTimeField("Sincronizado el", auto_now_add=True)
    signature_image = models.ImageField(
        "Firma del cliente",
        upload_to=signature_upload_to,
        max_length=255,
        null=True,
        blank=True,
    )
    signed_by_name = models.CharField("Nombre de quien firma", max_length=150, blank=True)

    class Meta:
        ordering = ["-started_at", "-correlative"]
        verbose_name = "Bitácora de servicio"
        verbose_name_plural = "Bitácoras de servicio"
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "correlative"],
                name="unique_correlative_per_organization",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "-started_at"]),
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["organization", "client"]),
        ]

    def __str__(self):
        return f"Bitácora #{self.correlative} - {self.client.name}"

    def save(self, *args, **kwargs):
        if self.correlative is None and self.organization_id:
            with transaction.atomic():
                Organization.objects.select_for_update().get(pk=self.organization_id)
                last_correlative = (
                    ServiceLog.objects.filter(organization_id=self.organization_id)
                    .aggregate(max_val=Max("correlative"))
                    .get("max_val")
                    or 0
                )
                self.correlative = last_correlative + 1
                super().save(*args, **kwargs)
                return
        super().save(*args, **kwargs)


class ServicePhoto(models.Model):
    class Tag(models.TextChoices):
        BEFORE = "BEFORE", "Antes"
        AFTER = "AFTER", "Después"
        EVIDENCE = "EVIDENCE", "Evidencia"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=True)
    service_log = models.ForeignKey(
        ServiceLog,
        on_delete=models.CASCADE,
        related_name="photos",
        verbose_name="Bitácora",
    )
    image = models.ImageField("Fotografía", upload_to=photo_upload_to, max_length=255)
    tag = models.CharField(
        "Etiqueta",
        max_length=20,
        choices=Tag.choices,
        default=Tag.EVIDENCE,
    )
    caption = models.CharField("Descripción", max_length=255, blank=True)
    created_at = models.DateTimeField("Subida el", auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        verbose_name = "Fotografía de servicio"
        verbose_name_plural = "Fotografías de servicio"

    def __str__(self):
        return f"Foto {self.tag} - Bitácora #{self.service_log.correlative}"


class ServiceAssignment(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pendiente"
        IN_PROGRESS = "IN_PROGRESS", "En progreso"
        COMPLETED = "COMPLETED", "Completada"
        CANCELLED = "CANCELLED", "Cancelada"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="service_assignments",
        verbose_name="Organización",
    )
    client = models.ForeignKey(
        Client,
        on_delete=models.PROTECT,
        related_name="service_assignments",
        verbose_name="Cliente",
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="assigned_services",
        verbose_name="Técnico asignado",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_assignments",
        verbose_name="Asignado por",
    )
    service_type = models.CharField(
        "Tipo de servicio",
        max_length=20,
        choices=ServiceLog.ServiceType.choices,
        default=ServiceLog.ServiceType.CORRECTIVE,
    )
    title = models.CharField("Servicio / Qué atender", max_length=200)
    summary = models.TextField("Descripción / Instrucciones", blank=True)
    location_notes = models.TextField("Ubicación / Sede / Referencia", blank=True)
    scheduled_for = models.DateTimeField(
        "Fecha y hora programada", null=True, blank=True
    )
    equipment_info = models.JSONField(
        "Información del equipo", default=dict, blank=True
    )
    status = models.CharField(
        "Estado",
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField("Creado el", auto_now_add=True)
    updated_at = models.DateTimeField("Actualizado el", auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Asignación de servicio"
        verbose_name_plural = "Asignaciones de servicio"
        indexes = [
            models.Index(
                fields=["organization", "status"],
                name="logs_assign_org_status_idx",
            ),
            models.Index(
                fields=["organization", "technician", "status"],
                name="logs_assign_org_tech_st_idx",
            ),
            models.Index(
                fields=["organization", "client"],
                name="logs_assign_org_client_idx",
            ),
            models.Index(
                fields=["organization", "scheduled_for"],
                name="logs_assign_org_sched_idx",
            ),
        ]

    def __str__(self):
        return f"{self.title} - {self.client.name} ({self.status})"
