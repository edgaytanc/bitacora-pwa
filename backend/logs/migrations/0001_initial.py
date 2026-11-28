import uuid

import django.contrib.auth.models
import django.contrib.auth.validators
import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models

import logs.models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [
        migrations.CreateModel(
            name="Organization",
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
                ("name", models.CharField(max_length=200, verbose_name="Nombre")),
                (
                    "tax_id",
                    models.CharField(
                        blank=True, max_length=50, verbose_name="RFC / NIF / Tax ID"
                    ),
                ),
                (
                    "phone",
                    models.CharField(blank=True, max_length=50, verbose_name="Teléfono"),
                ),
                (
                    "email",
                    models.EmailField(
                        blank=True, max_length=254, verbose_name="Correo electrónico"
                    ),
                ),
                ("address", models.TextField(blank=True, verbose_name="Dirección")),
                (
                    "logo",
                    models.ImageField(
                        blank=True,
                        null=True,
                        upload_to=logs.models.org_logo_upload_to,
                        verbose_name="Logotipo",
                    ),
                ),
                (
                    "webhook_url",
                    models.URLField(blank=True, verbose_name="Webhook URL"),
                ),
                (
                    "created_at",
                    models.DateTimeField(auto_now_add=True, verbose_name="Creado el"),
                ),
            ],
            options={
                "verbose_name": "Organización",
                "verbose_name_plural": "Organizaciones",
                "ordering": ["name"],
            },
        ),
        migrations.CreateModel(
            name="User",
            fields=[
                ("password", models.CharField(max_length=128, verbose_name="password")),
                (
                    "last_login",
                    models.DateTimeField(
                        blank=True, null=True, verbose_name="last login"
                    ),
                ),
                (
                    "is_superuser",
                    models.BooleanField(
                        default=False,
                        help_text="Designates that this user has all permissions without explicitly assigning them.",
                        verbose_name="superuser status",
                    ),
                ),
                (
                    "username",
                    models.CharField(
                        error_messages={
                            "unique": "A user with that username already exists."
                        },
                        help_text="Required. 150 characters or fewer. Letters, digits and @/./+/-/_ only.",
                        max_length=150,
                        unique=True,
                        validators=[
                            django.contrib.auth.validators.UnicodeUsernameValidator()
                        ],
                        verbose_name="username",
                    ),
                ),
                (
                    "first_name",
                    models.CharField(
                        blank=True, max_length=150, verbose_name="first name"
                    ),
                ),
                (
                    "last_name",
                    models.CharField(
                        blank=True, max_length=150, verbose_name="last name"
                    ),
                ),
                (
                    "email",
                    models.EmailField(
                        blank=True, max_length=254, verbose_name="email address"
                    ),
                ),
                (
                    "is_staff",
                    models.BooleanField(
                        default=False,
                        help_text="Designates whether the user can log into this admin site.",
                        verbose_name="staff status",
                    ),
                ),
                (
                    "is_active",
                    models.BooleanField(
                        default=True,
                        help_text="Designates whether this user should be treated as active. Unselect this instead of deleting accounts.",
                        verbose_name="active",
                    ),
                ),
                (
                    "date_joined",
                    models.DateTimeField(
                        default=django.utils.timezone.now, verbose_name="date joined"
                    ),
                ),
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
                    "role",
                    models.CharField(
                        choices=[("ADMIN", "Administrador"), ("TECHNICIAN", "Técnico")],
                        default="TECHNICIAN",
                        max_length=20,
                        verbose_name="Rol",
                    ),
                ),
                (
                    "groups",
                    models.ManyToManyField(
                        blank=True,
                        help_text="The groups this user belongs to. A user will get all permissions granted to each of their groups.",
                        related_name="user_set",
                        related_query_name="user",
                        to="auth.group",
                        verbose_name="groups",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="users",
                        to="logs.organization",
                        verbose_name="Organización",
                    ),
                ),
                (
                    "user_permissions",
                    models.ManyToManyField(
                        blank=True,
                        help_text="Specific permissions for this user.",
                        related_name="user_set",
                        related_query_name="user",
                        to="auth.permission",
                        verbose_name="user permissions",
                    ),
                ),
            ],
            options={
                "verbose_name": "Usuario",
                "verbose_name_plural": "Usuarios",
                "ordering": ["username"],
            },
            managers=[
                ("objects", django.contrib.auth.models.UserManager()),
            ],
        ),
        migrations.CreateModel(
            name="Client",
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
                    "name",
                    models.CharField(
                        max_length=200, verbose_name="Razón social / Nombre"
                    ),
                ),
                (
                    "contact_name",
                    models.CharField(
                        blank=True, max_length=150, verbose_name="Nombre de contacto"
                    ),
                ),
                (
                    "contact_email",
                    models.EmailField(
                        blank=True, max_length=254, verbose_name="Correo de contacto"
                    ),
                ),
                (
                    "phone",
                    models.CharField(blank=True, max_length=50, verbose_name="Teléfono"),
                ),
                ("address", models.TextField(blank=True, verbose_name="Dirección")),
                (
                    "created_at",
                    models.DateTimeField(auto_now_add=True, verbose_name="Creado el"),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="clients",
                        to="logs.organization",
                        verbose_name="Organización",
                    ),
                ),
            ],
            options={
                "verbose_name": "Cliente",
                "verbose_name_plural": "Clientes",
                "ordering": ["name"],
            },
        ),
        migrations.CreateModel(
            name="ServiceLog",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, primary_key=True, serialize=False
                    ),
                ),
                (
                    "correlative",
                    models.PositiveIntegerField(
                        editable=False, verbose_name="Folio correlativo"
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
                    "equipment_info",
                    models.JSONField(
                        blank=True, default=dict, verbose_name="Información del equipo"
                    ),
                ),
                (
                    "checklist",
                    models.JSONField(
                        blank=True,
                        default=list,
                        verbose_name="Checklist de verificación",
                    ),
                ),
                ("findings", models.TextField(verbose_name="Diagnóstico / Hallazgos")),
                (
                    "work_done",
                    models.TextField(blank=True, verbose_name="Trabajo realizado"),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("DRAFT", "Borrador"),
                            ("SYNCED", "Sincronizado"),
                            ("SIGNED", "Firmado"),
                            ("CLOSED", "Cerrado"),
                        ],
                        default="SYNCED",
                        max_length=20,
                        verbose_name="Estado",
                    ),
                ),
                ("started_at", models.DateTimeField(verbose_name="Inicio de visita")),
                (
                    "finished_at",
                    models.DateTimeField(
                        blank=True, null=True, verbose_name="Fin de visita"
                    ),
                ),
                (
                    "synced_at",
                    models.DateTimeField(
                        auto_now_add=True, verbose_name="Sincronizado el"
                    ),
                ),
                (
                    "signature_image",
                    models.ImageField(
                        blank=True,
                        null=True,
                        upload_to=logs.models.signature_upload_to,
                        verbose_name="Firma del cliente",
                    ),
                ),
                (
                    "signed_by_name",
                    models.CharField(
                        blank=True, max_length=150, verbose_name="Nombre de quien firma"
                    ),
                ),
                (
                    "client",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="service_logs",
                        to="logs.client",
                        verbose_name="Cliente",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="service_logs",
                        to="logs.organization",
                        verbose_name="Organización",
                    ),
                ),
                (
                    "technician",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="service_logs",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="Técnico",
                    ),
                ),
            ],
            options={
                "verbose_name": "Bitácora de servicio",
                "verbose_name_plural": "Bitácoras de servicio",
                "ordering": ["-started_at", "-correlative"],
            },
        ),
        migrations.CreateModel(
            name="ServicePhoto",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, primary_key=True, serialize=False
                    ),
                ),
                (
                    "image",
                    models.ImageField(
                        upload_to=logs.models.photo_upload_to, verbose_name="Fotografía"
                    ),
                ),
                (
                    "tag",
                    models.CharField(
                        choices=[
                            ("BEFORE", "Antes"),
                            ("AFTER", "Después"),
                            ("EVIDENCE", "Evidencia"),
                        ],
                        default="EVIDENCE",
                        max_length=20,
                        verbose_name="Etiqueta",
                    ),
                ),
                (
                    "caption",
                    models.CharField(
                        blank=True, max_length=255, verbose_name="Descripción"
                    ),
                ),
                (
                    "created_at",
                    models.DateTimeField(auto_now_add=True, verbose_name="Subida el"),
                ),
                (
                    "service_log",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="photos",
                        to="logs.servicelog",
                        verbose_name="Bitácora",
                    ),
                ),
            ],
            options={
                "verbose_name": "Fotografía de servicio",
                "verbose_name_plural": "Fotografías de servicio",
                "ordering": ["created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="client",
            index=models.Index(
                fields=["organization", "name"], name="logs_client_organiz_9a9c2a_idx"
            ),
        ),
        migrations.AddIndex(
            model_name="servicelog",
            index=models.Index(
                fields=["organization", "-started_at"],
                name="logs_servic_organiz_06f5e6_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="servicelog",
            index=models.Index(
                fields=["organization", "status"], name="logs_servic_organiz_5a4f78_idx"
            ),
        ),
        migrations.AddIndex(
            model_name="servicelog",
            index=models.Index(
                fields=["organization", "client"], name="logs_servic_organiz_03b2c0_idx"
            ),
        ),
        migrations.AddConstraint(
            model_name="servicelog",
            constraint=models.UniqueConstraint(
                fields=("organization", "correlative"),
                name="unique_correlative_per_organization",
            ),
        ),
    ]
