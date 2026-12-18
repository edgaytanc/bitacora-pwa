import base64
import io
import os
import uuid

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from core.security import validate_safe_webhook_url

from .models import Client, Organization, ServiceAssignment, ServiceLog, ServicePhoto, User
from .permissions import is_org_admin, is_org_reception

MAX_ORG_LOGO_BYTES = 2 * 1024 * 1024  # 2 MB
MAX_ORG_LOGO_DIMENSION = 4096
ALLOWED_ORG_LOGO_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_ORG_LOGO_RASTER_FORMATS = {"PNG", "JPEG", "WEBP"}


class OrganizationLogoField(serializers.FileField):
    """
    Campo de logotipo de organización que acepta únicamente imágenes raster seguras
    (PNG, JPG/JPEG, WEBP), valida tamaño y dimensiones, re-codifica con Pillow para
    eliminar metadatos/payloads ocultos, y permite limpiar el logo con null o "".
    """

    def to_internal_value(self, data):
        if data in (None, ""):
            return None

        file_obj = super().to_internal_value(data)

        if getattr(file_obj, "size", 0) > MAX_ORG_LOGO_BYTES:
            raise serializers.ValidationError(
                "El logotipo supera el tamaño máximo permitido de 2 MB."
            )

        ext = os.path.splitext(getattr(file_obj, "name", "") or "")[1].lower()
        if ext not in ALLOWED_ORG_LOGO_EXTENSIONS:
            raise serializers.ValidationError(
                "Formato de logotipo no compatible. Usa PNG, JPG o WEBP."
            )

        try:
            file_obj.seek(0)
            with Image.open(file_obj) as img:
                img_format = (img.format or "").upper()
                img.verify()
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise serializers.ValidationError(
                "El archivo seleccionado no es una imagen válida."
            ) from exc

        if img_format not in ALLOWED_ORG_LOGO_RASTER_FORMATS:
            raise serializers.ValidationError(
                "Formato de imagen no compatible. Usa PNG, JPG o WEBP."
            )

        try:
            file_obj.seek(0)
            with Image.open(file_obj) as img:
                width, height = img.size
                if width > MAX_ORG_LOGO_DIMENSION or height > MAX_ORG_LOGO_DIMENSION:
                    raise serializers.ValidationError(
                        f"Las dimensiones del logotipo exceden el máximo permitido ({MAX_ORG_LOGO_DIMENSION}x{MAX_ORG_LOGO_DIMENSION}px)."
                    )
                img.load()
                output = io.BytesIO()
                if img_format == "JPEG":
                    clean_img = img.convert("RGB")
                    clean_img.save(output, format="JPEG", quality=90, optimize=True)
                    target_ext = ".jpg"
                elif img_format == "WEBP":
                    target_mode = "RGBA" if "A" in img.getbands() else "RGB"
                    clean_img = img.convert(target_mode)
                    clean_img.save(output, format="WEBP", quality=90)
                    target_ext = ".webp"
                else:
                    target_mode = "RGBA" if ("A" in img.getbands() or "transparency" in img.info) else "RGB"
                    clean_img = img.convert(target_mode)
                    clean_img.save(output, format="PNG", optimize=True)
                    target_ext = ".png"
        except serializers.ValidationError:
            raise
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise serializers.ValidationError(
                "No se pudo procesar el archivo de imagen seleccionado."
            ) from exc

        encoded_bytes = output.getvalue()
        if len(encoded_bytes) > MAX_ORG_LOGO_BYTES:
            raise serializers.ValidationError(
                "El logotipo supera el tamaño máximo permitido de 2 MB."
            )
        return ContentFile(encoded_bytes, name=f"logo_{uuid.uuid4()}{target_ext}")


class OrganizationPublicSerializer(serializers.ModelSerializer):
    """Representación pública de la organización (sin webhook_url) para /auth/me/ y roles no-admin."""

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "tax_id",
            "phone",
            "email",
            "address",
            "logo",
            "created_at",
        ]
        read_only_fields = fields


class OrganizationSerializer(serializers.ModelSerializer):
    logo = OrganizationLogoField(required=False, allow_null=True)
    remove_logo = serializers.BooleanField(
        required=False, default=False, write_only=True
    )

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "tax_id",
            "phone",
            "email",
            "address",
            "logo",
            "remove_logo",
            "webhook_url",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        request = self.context.get("request")
        if not request or not is_org_admin(request.user):
            ret.pop("webhook_url", None)
        return ret

    def validate_name(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("El nombre de la empresa es obligatorio.")
        return cleaned

    def validate_tax_id(self, value):
        return (value or "").strip()

    def validate_phone(self, value):
        return (value or "").strip()

    def validate_email(self, value):
        return (value or "").strip()

    def validate_address(self, value):
        return (value or "").strip()

    def validate_webhook_url(self, value):
        try:
            return validate_safe_webhook_url(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def update(self, instance, validated_data):
        remove_logo = validated_data.pop("remove_logo", False)
        logo_provided = "logo" in validated_data
        new_logo = validated_data.get("logo")

        old_logo_name = instance.logo.name if instance.logo else None
        old_logo_storage = instance.logo.storage if instance.logo else None

        if remove_logo and not new_logo:
            validated_data["logo"] = None
            logo_provided = True

        updated = super().update(instance, validated_data)

        if logo_provided and old_logo_name:
            current_logo_name = updated.logo.name if updated.logo else None
            if old_logo_name != current_logo_name:
                try:
                    if old_logo_storage and old_logo_storage.exists(old_logo_name):
                        old_logo_storage.delete(old_logo_name)
                except OSError:
                    pass

        return updated


class UserMeSerializer(serializers.ModelSerializer):
    organization = OrganizationPublicSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "is_superuser",
            "organization",
        ]
        read_only_fields = fields


class OrganizationUserSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "is_active",
            "date_joined",
            "last_login",
        ]
        read_only_fields = fields

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username


class OrganizationUserCreateSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    role = serializers.ChoiceField(
        choices=User.Role.choices, default=User.Role.TECHNICIAN
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "is_active",
            "password",
            "date_joined",
            "last_login",
        ]
        read_only_fields = ["id", "full_name", "date_joined", "last_login"]

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username

    def validate_username(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("El nombre de usuario es obligatorio.")
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("Ya existe un usuario con ese username.")
        return cleaned

    def validate(self, attrs):
        password = attrs.get("password")
        if password is not None:
            candidate_user = User(
                username=attrs.get("username", ""),
                email=attrs.get("email", ""),
                first_name=attrs.get("first_name", ""),
                last_name=attrs.get("last_name", ""),
            )
            try:
                validate_password(password, user=candidate_user)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        request = self.context.get("request")
        organization = request.user.organization if request else None
        user = User(
            **validated_data,
            organization=organization,
            is_staff=False,
            is_superuser=False,
        )
        user.set_password(password)
        user.save()
        return user


class OrganizationUserUpdateSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "is_active",
            "date_joined",
            "last_login",
        ]
        read_only_fields = ["id", "username", "full_name", "date_joined", "last_login"]

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username

    def validate(self, attrs):
        request = self.context.get("request")
        instance = self.instance
        if request and instance and instance.id == request.user.id:
            if attrs.get("is_active") is False:
                raise serializers.ValidationError(
                    {"is_active": "No puedes desactivar tu propia cuenta de administrador."}
                )
            if "role" in attrs and attrs["role"] != User.Role.ADMIN:
                raise serializers.ValidationError(
                    {"role": "No puedes cambiar tu propio rol fuera de ADMIN."}
                )
        return attrs


class UserResetPasswordSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_password(self, value):
        target_user = self.context.get("target_user")
        try:
            validate_password(value, user=target_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return value


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = [
            "id",
            "organization",
            "name",
            "contact_name",
            "contact_email",
            "phone",
            "address",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "organization", "created_at"]

    def validate_name(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("El nombre del cliente es obligatorio.")
        return cleaned

    def validate(self, attrs):
        request = self.context.get("request")
        if request and is_org_reception(request.user) and "is_active" in attrs:
            if self.instance is None and attrs["is_active"] is False:
                raise PermissionDenied(
                    "Solo los administradores pueden crear clientes desactivados."
                )
            if (
                self.instance is not None
                and attrs["is_active"] != self.instance.is_active
            ):
                raise PermissionDenied(
                    "Solo los administradores pueden activar o desactivar clientes."
                )
        return attrs


class ServicePhotoSerializer(serializers.ModelSerializer):
    # Definido explícitamente sin UniqueValidator para soportar carga idempotente offline-first
    id = serializers.UUIDField(required=False)

    class Meta:
        model = ServicePhoto
        fields = [
            "id",
            "service_log",
            "image",
            "tag",
            "caption",
            "created_at",
        ]
        read_only_fields = ["service_log", "created_at"]


class ServiceLogSerializer(serializers.ModelSerializer):
    # Definido explícitamente sin UniqueValidator para soportar POST/PUT idempotente por UUID
    id = serializers.UUIDField(required=False)
    photos = ServicePhotoSerializer(many=True, read_only=True)
    client_name = serializers.CharField(source="client.name", read_only=True)
    technician_name = serializers.SerializerMethodField()
    assignment_title = serializers.CharField(
        source="assignment.title", read_only=True, default=None
    )

    class Meta:
        model = ServiceLog
        fields = [
            "id",
            "correlative",
            "organization",
            "client",
            "client_name",
            "technician",
            "technician_name",
            "assignment",
            "assignment_title",
            "service_type",
            "equipment_info",
            "checklist",
            "findings",
            "work_done",
            "status",
            "started_at",
            "finished_at",
            "synced_at",
            "signature_image",
            "signed_by_name",
            "photos",
        ]
        read_only_fields = [
            "correlative",
            "organization",
            "technician",
            "synced_at",
            "signature_image",
            "assignment_title",
        ]

    def get_technician_name(self, obj):
        return obj.technician.get_full_name() or obj.technician.username

    def validate_client(self, client):
        request = self.context.get("request")
        if request and request.user.organization_id:
            if client.organization_id != request.user.organization_id:
                raise serializers.ValidationError(
                    "El cliente no pertenece a tu organización."
                )
        if self.instance is None and not client.is_active:
            raise serializers.ValidationError(
                "El cliente está inactivo y no admite nuevas bitácoras."
            )
        return client

    def validate_assignment(self, assignment):
        if assignment is None:
            return None
        request = self.context.get("request")
        if request and request.user.organization_id:
            if assignment.organization_id != request.user.organization_id:
                raise serializers.ValidationError(
                    "La asignación no pertenece a tu organización."
                )
            if (
                not is_org_admin(request.user)
                and assignment.technician_id != request.user.id
            ):
                raise serializers.ValidationError(
                    "Esta asignación está asignada a otro técnico."
                )
        return assignment

    def validate_equipment_info(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError(
                "equipment_info debe ser un objeto JSON."
            )
        return value

    def validate_checklist(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError(
                "checklist debe ser una lista de ítems."
            )
        for item in value:
            if not isinstance(item, dict) or "label" not in item:
                raise serializers.ValidationError(
                    "Cada ítem del checklist debe contener al menos la clave 'label'."
                )
        return value


class ServiceAssignmentSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    client_address = serializers.CharField(source="client.address", read_only=True)
    client_contact_name = serializers.CharField(
        source="client.contact_name", read_only=True
    )
    client_phone = serializers.CharField(source="client.phone", read_only=True)
    technician_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    service_log_ids = serializers.SerializerMethodField()
    latest_service_log_id = serializers.SerializerMethodField()

    class Meta:
        model = ServiceAssignment
        fields = [
            "id",
            "organization",
            "client",
            "client_name",
            "client_address",
            "client_contact_name",
            "client_phone",
            "technician",
            "technician_name",
            "created_by",
            "created_by_name",
            "service_type",
            "title",
            "summary",
            "location_notes",
            "scheduled_for",
            "equipment_info",
            "status",
            "service_log_ids",
            "latest_service_log_id",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "organization",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def get_technician_name(self, obj):
        return obj.technician.get_full_name() or obj.technician.username

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return ""
        return obj.created_by.get_full_name() or obj.created_by.username

    def get_service_log_ids(self, obj):
        return [str(log.id) for log in obj.service_logs.all()]

    def get_latest_service_log_id(self, obj):
        logs = list(obj.service_logs.all())
        if not logs:
            return None
        return str(logs[0].id)

    def validate_title(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError(
                "El título o resumen del servicio a atender es obligatorio."
            )
        return cleaned

    def validate_client(self, client):
        request = self.context.get("request")
        if request and request.user.organization_id:
            if client.organization_id != request.user.organization_id:
                raise serializers.ValidationError(
                    "El cliente no pertenece a tu organización."
                )
        if self.instance is None and not client.is_active:
            raise serializers.ValidationError(
                "No se puede asignar un servicio a un cliente inactivo."
            )
        return client

    def validate_technician(self, technician):
        request = self.context.get("request")
        if request and request.user.organization_id:
            if technician.organization_id != request.user.organization_id:
                raise serializers.ValidationError(
                    "El técnico seleccionado no pertenece a tu organización."
                )
        if not technician.is_active and (
            self.instance is None or self.instance.technician_id != technician.id
        ):
            raise serializers.ValidationError(
                "No se puede asignar un servicio a un usuario inactivo."
            )
        if technician.role == User.Role.RECEPTION and (
            self.instance is None or self.instance.technician_id != technician.id
        ):
            raise serializers.ValidationError(
                "No se puede asignar un servicio en campo a un usuario con rol Recepción."
            )
        return technician

    def validate_equipment_info(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError(
                "equipment_info debe ser un objeto JSON."
            )
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        if request and not is_org_admin(request.user):
            # Un TECHNICIAN solo puede actualizar el estado operativo de su propia asignación
            disallowed_fields = set(attrs.keys()) - {"status"}
            if disallowed_fields:
                raise PermissionDenied(
                    "Solo los administradores pueden modificar los datos o reasignar este servicio."
                )
            new_status = attrs.get("status")
            if new_status is not None:
                if self.instance and self.instance.status == ServiceAssignment.Status.CANCELLED:
                    raise serializers.ValidationError(
                        {"status": "No se puede modificar una asignación cancelada."}
                    )
                if new_status not in (
                    ServiceAssignment.Status.IN_PROGRESS,
                    ServiceAssignment.Status.COMPLETED,
                ):
                    raise serializers.ValidationError(
                        {
                            "status": "Un técnico solo puede actualizar el estado a EN PROGRESO o COMPLETADA."
                        }
                    )
        return attrs


class Base64OrImageField(serializers.ImageField):
    """Acepta tanto multipart ImageField como Data URI base64 (ej. firma desde canvas HTML5)."""

    def to_internal_value(self, data):
        if isinstance(data, str) and data.startswith("data:image"):
            try:
                header, imgstr = data.split(";base64,", 1)
                ext = header.split("/")[-1].lower()
                if ext == "jpeg":
                    ext = "jpg"
                decoded = base64.b64decode(imgstr)
                data = ContentFile(decoded, name=f"signature_{uuid.uuid4()}.{ext}")
            except Exception as exc:
                raise serializers.ValidationError(
                    "Formato base64 de firma inválido."
                ) from exc
        return super().to_internal_value(data)


class SignatureUploadSerializer(serializers.Serializer):
    signature_image = Base64OrImageField(required=True)
    signed_by_name = serializers.CharField(max_length=150, required=True, allow_blank=False)
