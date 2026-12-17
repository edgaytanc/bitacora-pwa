import base64
from decimal import Decimal
import uuid

from django.core.files.base import ContentFile
from rest_framework import serializers

from logs.models import User

from .models import (
    WorkshopOrder,
    WorkshopOrderItem,
    WorkshopOrderPhoto,
    WorkshopStatusHistory,
)


class WorkshopBase64OrImageField(serializers.ImageField):
    """Acepta tanto multipart ImageField como Data URI base64 (ej. firmas desde canvas HTML5)."""

    def to_internal_value(self, data):
        if isinstance(data, str) and data.startswith("data:image"):
            try:
                header, imgstr = data.split(";base64,", 1)
                ext = header.split("/")[-1].lower()
                if ext == "jpeg":
                    ext = "jpg"
                decoded = base64.b64decode(imgstr)
                data = ContentFile(decoded, name=f"workshop_{uuid.uuid4()}.{ext}")
            except Exception as exc:
                raise serializers.ValidationError(
                    "Formato base64 de imagen inválido."
                ) from exc
        return super().to_internal_value(data)


class WorkshopOrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkshopOrderItem
        fields = [
            "id",
            "order",
            "description",
            "quantity",
            "unit_price",
            "subtotal",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "order", "subtotal", "created_at", "updated_at"]

    def validate_description(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("La descripción del ítem es obligatoria.")
        return cleaned

    def validate_quantity(self, value):
        if value <= Decimal("0"):
            raise serializers.ValidationError("La cantidad debe ser mayor a cero.")
        return value

    def validate_unit_price(self, value):
        if value < Decimal("0"):
            raise serializers.ValidationError("El precio unitario no puede ser negativo.")
        return value


class WorkshopOrderPhotoSerializer(serializers.ModelSerializer):
    image = WorkshopBase64OrImageField(required=True)

    class Meta:
        model = WorkshopOrderPhoto
        fields = [
            "id",
            "order",
            "image",
            "photo_type",
            "caption",
            "uploaded_at",
        ]
        read_only_fields = ["id", "order", "uploaded_at"]


class WorkshopStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = WorkshopStatusHistory
        fields = [
            "id",
            "order",
            "from_status",
            "to_status",
            "changed_by",
            "changed_by_name",
            "notes",
            "changed_at",
        ]
        read_only_fields = fields

    def get_changed_by_name(self, obj):
        if not obj.changed_by:
            return ""
        return obj.changed_by.get_full_name() or obj.changed_by.username


class WorkshopOrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=WorkshopOrder.Status.choices, required=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    delivered_to_name = serializers.CharField(
        max_length=150, required=False, allow_blank=True
    )
    delivery_signature = WorkshopBase64OrImageField(required=False, allow_null=True)


class WorkshopOrderListSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    client_phone = serializers.CharField(source="client.phone", read_only=True)
    client_email = serializers.CharField(source="client.contact_email", read_only=True)
    client_contact_name = serializers.CharField(
        source="client.contact_name", read_only=True
    )
    assigned_technician_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    cover_photo = serializers.SerializerMethodField()
    items_count = serializers.SerializerMethodField()
    photos_count = serializers.SerializerMethodField()

    class Meta:
        model = WorkshopOrder
        fields = [
            "id",
            "organization",
            "order_number",
            "barcode_value",
            "client",
            "client_name",
            "client_phone",
            "client_email",
            "client_contact_name",
            "assigned_technician",
            "assigned_technician_name",
            "status",
            "status_display",
            "is_urgent",
            "device_model",
            "serial_number",
            "has_charger",
            "has_bag",
            "requires_backup",
            "reported_fault",
            "total_amount",
            "cover_photo",
            "items_count",
            "photos_count",
            "delivered_to_name",
            "delivered_at",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_assigned_technician_name(self, obj):
        if not obj.assigned_technician:
            return ""
        return obj.assigned_technician.get_full_name() or obj.assigned_technician.username

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return ""
        return obj.created_by.get_full_name() or obj.created_by.username

    def get_cover_photo(self, obj):
        for photo in obj.photos.all():
            if photo.photo_type == WorkshopOrderPhoto.PhotoType.INTAKE and photo.image:
                request = self.context.get("request")
                if request is not None:
                    return request.build_absolute_uri(photo.image.url)
                return photo.image.url
        return None

    def get_items_count(self, obj):
        return len(obj.items.all())

    def get_photos_count(self, obj):
        return len(obj.photos.all())


class WorkshopOrderDetailSerializer(WorkshopOrderListSerializer):
    intake_signature = WorkshopBase64OrImageField(required=False, allow_null=True)
    delivery_signature = WorkshopBase64OrImageField(required=False, allow_null=True)
    items = WorkshopOrderItemSerializer(many=True, read_only=True)
    photos = WorkshopOrderPhotoSerializer(many=True, read_only=True)
    status_history = WorkshopStatusHistorySerializer(many=True, read_only=True)

    class Meta:
        model = WorkshopOrder
        fields = [
            "id",
            "organization",
            "order_number",
            "barcode_value",
            "client",
            "client_name",
            "client_phone",
            "client_email",
            "client_contact_name",
            "assigned_technician",
            "assigned_technician_name",
            "status",
            "status_display",
            "is_urgent",
            "device_model",
            "serial_number",
            "device_password",
            "has_charger",
            "has_bag",
            "requires_backup",
            "backup_notes",
            "reported_fault",
            "physical_condition",
            "general_notes",
            "technical_diagnosis",
            "resolution_notes",
            "intake_signature",
            "delivery_signature",
            "delivered_to_name",
            "delivered_at",
            "total_amount",
            "cover_photo",
            "items_count",
            "photos_count",
            "items",
            "photos",
            "status_history",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "organization",
            "order_number",
            "barcode_value",
            "total_amount",
            "cover_photo",
            "items_count",
            "photos_count",
            "items",
            "photos",
            "status_history",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]

    def validate_device_model(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("El modelo del equipo es obligatorio.")
        return cleaned

    def validate_reported_fault(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("La falla reportada es obligatoria.")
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
                "El cliente está inactivo y no admite nuevas órdenes de taller."
            )
        return client

    def validate_assigned_technician(self, technician):
        if technician is None:
            return None
        request = self.context.get("request")
        if request and request.user.organization_id:
            if technician.organization_id != request.user.organization_id:
                raise serializers.ValidationError(
                    "El técnico seleccionado no pertenece a tu organización."
                )
        if not technician.is_active and (
            self.instance is None or self.instance.assigned_technician_id != technician.id
        ):
            raise serializers.ValidationError(
                "No se puede asignar una orden a un usuario inactivo."
            )
        if technician.role == User.Role.RECEPTION and (
            self.instance is None or self.instance.assigned_technician_id != technician.id
        ):
            raise serializers.ValidationError(
                "No se puede asignar una orden de taller a un usuario con rol Recepción."
            )
        return technician
