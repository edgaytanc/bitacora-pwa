import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("logs", "0003_client_is_active"),
    ]

    operations = [
        migrations.CreateModel(
            name="ServiceAssignment",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                (
                    "service_type",
                    models.CharField(
                        choices=[
                            ("PREVENTIVE", "Preventivo"),
                            ("CORRECTIVE", "Correctivo"),
                            ("INSTALLATION", "Instalación"),
                            ("SURVEY", "Levantamiento / Inspección"),
                        ],
                        default="CORRECTIVE",
                        max_length=20,
                        verbose_name="Tipo de servicio",
                    ),
                ),
                (
                    "title",
                    models.CharField(
                        max_length=200, verbose_name="Servicio / Qué atender"
                    ),
                ),
                (
                    "summary",
                    models.TextField(
                        blank=True, verbose_name="Descripción / Instrucciones"
                    ),
                ),
                (
                    "location_notes",
                    models.TextField(
                        blank=True, verbose_name="Ubicación / Sede / Referencia"
                    ),
                ),
                (
                    "scheduled_for",
                    models.DateTimeField(
                        blank=True,
                        null=True,
                        verbose_name="Fecha y hora programada",
                    ),
                ),
                (
                    "equipment_info",
                    models.JSONField(
                        blank=True,
                        default=dict,
                        verbose_name="Información del equipo",
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("PENDING", "Pendiente"),
                            ("IN_PROGRESS", "En progreso"),
                            ("COMPLETED", "Completada"),
                            ("CANCELLED", "Cancelada"),
                        ],
                        default="PENDING",
                        max_length=20,
                        verbose_name="Estado",
                    ),
                ),
                (
                    "created_at",
                    models.DateTimeField(
                        auto_now_add=True, verbose_name="Creado el"
                    ),
                ),
                (
                    "updated_at",
                    models.DateTimeField(
                        auto_now=True, verbose_name="Actualizado el"
                    ),
                ),
                (
                    "client",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="service_assignments",
                        to="logs.client",
                        verbose_name="Cliente",
                    ),
                ),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="created_assignments",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Asignado por",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="service_assignments",
                        to="logs.organization",
                        verbose_name="Organización",
                    ),
                ),
                (
                    "technician",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="assigned_services",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Técnico asignado",
                    ),
                ),
            ],
            options={
                "verbose_name": "Asignación de servicio",
                "verbose_name_plural": "Asignaciones de servicio",
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddField(
            model_name="servicelog",
            name="assignment",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="service_logs",
                to="logs.serviceassignment",
                verbose_name="Asignación de servicio",
            ),
        ),
        migrations.AddIndex(
            model_name="serviceassignment",
            index=models.Index(
                fields=["organization", "status"],
                name="logs_assign_org_status_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="serviceassignment",
            index=models.Index(
                fields=["organization", "technician", "status"],
                name="logs_assign_org_tech_st_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="serviceassignment",
            index=models.Index(
                fields=["organization", "client"],
                name="logs_assign_org_client_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="serviceassignment",
            index=models.Index(
                fields=["organization", "scheduled_for"],
                name="logs_assign_org_sched_idx",
            ),
        ),
    ]
