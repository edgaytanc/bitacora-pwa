import base64
from decimal import Decimal, ROUND_HALF_UP
import uuid

from django.core.files.base import ContentFile
from django.db.models import Sum
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from logs.models import User

from .models import (
    WorkshopOrder,
    WorkshopOrderItem,
    WorkshopOrderPhoto,
    WorkshopStatusHistory,
)
from .permissions import is_org_admin_or_reception

MAX_WORKSHOP_PHOTO_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_WORKSHOP_SIGNATURE_BYTES = 1 * 1024 * 1024  # 1 MB
MAX_WORKSHOP_AMOUNT = Decimal("9999999999.99")


class WorkshopBase64OrImageField(serializers.ImageField):
    """Acepta tanto multipart ImageField como Data URI base64 (ej. firmas desde canvas HTML5) con límite de tamaño."""

    def __init__(self, *args, max_size_bytes: int = MAX_WORKSHOP_PHOTO_BYTES, **kwargs):
        self.max_size_bytes = max_size_bytes
        super().__init__(*args, **kwargs)

    def _format_limit_mb(self) -> str:
        mb = self.max_size_bytes / (1024 * 1024)
        return f"{int(mb)} MB" if mb == int(mb) else f"{mb:.1f} MB"

    def to_internal_value(self, data):
        if isinstance(data, str) and data.startswith("data:image"):
            try:
                header, imgstr = data.split(";base64,", 1)
                ext = header.split("/")[-1].lower()
                if ext == "jpeg":
                    ext = "jpg"
            except Exception as exc:
                raise serializers.ValidationError(
                    "Formato base64 de imagen inválido."
                ) from exc

            max_b64_len = ((self.max_size_bytes + 2) // 3) * 4 + 16
            if len(imgstr) > max_b64_len:
                raise serializers.ValidationError(
                    f"La imagen supera el tamaño máximo permitido de {self._format_limit_mb()}."
                )

            try:
                decoded = base64.b64decode(imgstr)
            except Exception as exc:
                raise serializers.ValidationError(
                    "Formato base64 de imagen inválido."
                ) from exc

            if len(decoded) > self.max_size_bytes:
                raise serializers.ValidationError(
                    f"La imagen supera el tamaño máximo permitido de {self._format_limit_mb()}."
                )
            data = ContentFile(decoded, name=f"workshop_{uuid.uuid4()}.{ext}")
        elif hasattr(data, "size") and getattr(data, "size", 0) > self.max_size_bytes:
            raise serializers.ValidationError(
                f"La imagen supera el tamaño máximo permitido de {self._format_limit_mb()}."
            )

        file_obj = super().to_internal_value(data)
        if getattr(file_obj, "size", 0) > self.max_size_bytes:
            raise serializers.ValidationError(
                f"La imagen supera el tamaño máximo permitido de {self._format_limit_mb()}."
            )
        return file_obj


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

    def validate(self, attrs):
        qty = attrs.get(
            "quantity",
            getattr(self.instance, "quantity", Decimal("1.00")),
        )
        price = attrs.get(
            "unit_price",
            getattr(self.instance, "unit_price", Decimal("0.00")),
        )
        subtotal = (Decimal(qty) * Decimal(price)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        if subtotal > MAX_WORKSHOP_AMOUNT:
            raise serializers.ValidationError(
                {
                    "unit_price": (
                        "El subtotal del ítem excede el monto máximo permitido (9,999,999,999.99)."
                    )
                }
            )

        order = self.context.get("order") or getattr(self.instance, "order", None)
        if order is not None:
            existing_qs = WorkshopOrderItem.objects.filter(order_id=order.id)
            if self.instance is not None:
                existing_qs = existing_qs.exclude(pk=self.instance.pk)
            other_total = existing_qs.aggregate(total=Sum("subtotal")).get("total") or Decimal("0.00")
            projected_total = (Decimal(other_total) + subtotal).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            if projected_total > MAX_WORKSHOP_AMOUNT:
                raise serializers.ValidationError(
                    {
                        "unit_price": (
                            "El monto total acumulado de la orden excede el límite máximo permitido."
                        )
                    }
                )
        return attrs


class WorkshopOrderPhotoSerializer(serializers.ModelSerializer):
    image = WorkshopBase64OrImageField(
        required=True, max_size_bytes=MAX_WORKSHOP_PHOTO_BYTES
    )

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
    delivery_signature = WorkshopBase64OrImageField(
        required=False,
        allow_null=True,
        max_size_bytes=MAX_WORKSHOP_SIGNATURE_BYTES,
    )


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
        if hasattr(obj, "annotated_items_count"):
            return obj.annotated_items_count
        return len(obj.items.all())

    def get_photos_count(self, obj):
        if hasattr(obj, "annotated_photos_count"):
            return obj.annotated_photos_count
        return len(obj.photos.all())


class WorkshopOrderDetailSerializer(WorkshopOrderListSerializer):
    intake_signature = WorkshopBase64OrImageField(
        required=False,
        allow_null=True,
        max_size_bytes=MAX_WORKSHOP_SIGNATURE_BYTES,
    )
    delivery_signature = WorkshopBase64OrImageField(
        read_only=True,
        max_size_bytes=MAX_WORKSHOP_SIGNATURE_BYTES,
    )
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
            "intake_signed_by_name",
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
            "status",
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

    def get_fields(self):
        fields = super().get_fields()
        if self.instance is not None:
            fields["intake_signature"].read_only = True
            fields["intake_signed_by_name"].read_only = True
        return fields

    def validate_intake_signed_by_name(self, value):
        return (value or "").strip()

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
        request = self.context.get("request")
        if self.instance is not None and request and not is_org_admin_or_reception(request.user):
            current_tech_id = self.instance.assigned_technician_id
            new_tech_id = technician.id if technician is not None else None
            if new_tech_id != current_tech_id:
                is_self_claim = (
                    current_tech_id is None
                    and new_tech_id == request.user.id
                )
                if not is_self_claim:
                    raise PermissionDenied(
                        "Solo administradores o recepción pueden reasignar el técnico de esta orden."
                    )

        if technician is None:
            return None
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
