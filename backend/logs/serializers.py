import base64
import uuid

from django.core.files.base import ContentFile
from rest_framework import serializers

from .models import Client, Organization, ServiceLog, ServicePhoto, User


class OrganizationSerializer(serializers.ModelSerializer):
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
            "webhook_url",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class UserMeSerializer(serializers.ModelSerializer):
    organization = OrganizationSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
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
        ]
        read_only_fields = fields

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username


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
