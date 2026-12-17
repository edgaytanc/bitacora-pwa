import uuid

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (
    WorkshopOrder,
    WorkshopOrderItem,
    WorkshopOrderPhoto,
    WorkshopStatusHistory,
)
from .pdf import render_workshop_order_pdf
from .permissions import HasOrganization, IsWorkshopOrderAuthorized
from .serializers import (
    WorkshopOrderDetailSerializer,
    WorkshopOrderItemSerializer,
    WorkshopOrderListSerializer,
    WorkshopOrderPhotoSerializer,
    WorkshopOrderStatusUpdateSerializer,
)


def _parse_optional_uuid(raw_value: str | None) -> uuid.UUID | None:
    if not raw_value:
        return None
    try:
        return uuid.UUID(str(raw_value))
    except (ValueError, TypeError):
        return None


def _parse_optional_bool(raw_value: str | None) -> bool | None:
    if raw_value is None:
        return None
    normalized = raw_value.strip().lower()
    if normalized in ("true", "1", "yes"):
        return True
    if normalized in ("false", "0", "no"):
        return False
    return None


class WorkshopOrderViewSet(viewsets.ModelViewSet):
    """
    Gestión de Órdenes de Taller Interno (TRAZIX):
    - GET/POST /api/workshop/orders/
    - GET/PATCH/DELETE /api/workshop/orders/{id}/
    - PATCH /api/workshop/orders/{id}/status/
    """

    is_workshop_order_root = True
    permission_classes = [IsAuthenticated, HasOrganization, IsWorkshopOrderAuthorized]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    search_fields = ["order_number", "client__name", "device_model", "serial_number"]
    ordering_fields = [
        "created_at",
        "updated_at",
        "order_number",
        "status",
        "is_urgent",
        "total_amount",
    ]

    def get_serializer_class(self):
        if self.action == "list":
            return WorkshopOrderListSerializer
        if self.action == "change_status":
            return WorkshopOrderStatusUpdateSerializer
        return WorkshopOrderDetailSerializer

    def get_queryset(self):
        user = self.request.user
        qs = (
            WorkshopOrder.objects.filter(organization=user.organization)
            .select_related("client", "assigned_technician", "created_by", "organization")
            .prefetch_related("photos", "items", "status_history__changed_by")
        )

        status_param = self.request.query_params.get("status")
        if status_param:
            statuses = [s.strip() for s in status_param.split(",") if s.strip()]
            if len(statuses) == 1:
                qs = qs.filter(status=statuses[0])
            elif statuses:
                qs = qs.filter(status__in=statuses)

        tech_raw = self.request.query_params.get("assigned_technician")
        if tech_raw:
            normalized_tech = tech_raw.strip().lower()
            if normalized_tech in ("unassigned", "null", "none"):
                qs = qs.filter(assigned_technician__isnull=True)
            else:
                tech_uuid = _parse_optional_uuid(tech_raw)
                if tech_uuid:
                    qs = qs.filter(assigned_technician_id=tech_uuid)
                else:
                    return qs.none()

        is_urgent = _parse_optional_bool(self.request.query_params.get("is_urgent"))
        if is_urgent is not None:
            qs = qs.filter(is_urgent=is_urgent)

        return qs

    def perform_create(self, serializer):
        serializer.save(
            organization=self.request.user.organization,
            created_by=self.request.user,
        )

    def perform_update(self, serializer):
        old_status = serializer.instance.status
        with transaction.atomic():
            order = serializer.save()
            if order.status != old_status:
                if (
                    order.status == WorkshopOrder.Status.DELIVERED
                    and order.delivered_at is None
                ):
                    order.delivered_at = timezone.now()
                    order.save(update_fields=["delivered_at", "updated_at"])
                WorkshopStatusHistory.objects.create(
                    order=order,
                    from_status=old_status,
                    to_status=order.status,
                    changed_by=self.request.user,
                    notes="",
                )

    @action(
        detail=True,
        methods=["patch"],
        url_path="status",
        parser_classes=[JSONParser, MultiPartParser, FormParser],
    )
    def change_status(self, request, pk=None):
        """PATCH /api/workshop/orders/{id}/status/ — Cambia el estado y registra historial."""
        order = self.get_object()
        serializer = WorkshopOrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data["status"]
        notes = serializer.validated_data.get("notes", "")

        if new_status == order.status:
            return Response(
                {"status": ["La orden ya se encuentra en este estado."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            old_status = order.status
            order.status = new_status
            update_fields = ["status", "updated_at"]

            if "delivered_to_name" in serializer.validated_data:
                order.delivered_to_name = serializer.validated_data["delivered_to_name"]
                update_fields.append("delivered_to_name")

            if "delivery_signature" in serializer.validated_data:
                order.delivery_signature = serializer.validated_data["delivery_signature"]
                update_fields.append("delivery_signature")

            if (
                new_status == WorkshopOrder.Status.DELIVERED
                and order.delivered_at is None
            ):
                order.delivered_at = timezone.now()
                update_fields.append("delivered_at")

            order.save(update_fields=update_fields)
            WorkshopStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status=new_status,
                changed_by=request.user,
                notes=notes,
            )

        refreshed = self.get_queryset().get(pk=order.pk)
        output = WorkshopOrderDetailSerializer(refreshed, context={"request": request})
        return Response(output.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get"], url_path="pdf")
    def pdf(self, request, pk=None):
        """GET /api/workshop/orders/{id}/pdf/ — Genera la boleta imprimible tamaño carta."""
        order = self.get_object()
        pdf_bytes = render_workshop_order_pdf(
            order, base_url=request.build_absolute_uri("/")
        )
        disposition = (
            "attachment"
            if request.query_params.get("download") in ("1", "true", "yes")
            else "inline"
        )
        filename = f"orden_taller_{order.order_number}.pdf"
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'{disposition}; filename="{filename}"'
        return response


class _NestedWorkshopOrderMixin:
    """Resuelve la orden padre validando tenant y permisos de objeto."""

    is_workshop_order_root = False
    permission_classes = [IsAuthenticated, HasOrganization, IsWorkshopOrderAuthorized]
    pagination_class = None

    def _get_order(self) -> WorkshopOrder:
        if hasattr(self, "_cached_order"):
            return self._cached_order
        order = get_object_or_404(
            WorkshopOrder,
            pk=self.kwargs["order_pk"],
            organization=self.request.user.organization,
        )
        self.check_object_permissions(self.request, order)
        self._cached_order = order
        return order

    def _extract_child_id(self, request, alt_key: str) -> uuid.UUID | None:
        raw = (
            request.data.get("id")
            or request.data.get(alt_key)
            or request.query_params.get("id")
            or request.query_params.get(alt_key)
        )
        return _parse_optional_uuid(raw)


class WorkshopOrderItemViewSet(_NestedWorkshopOrderMixin, viewsets.ModelViewSet):
    """
    Ítems de cotización/reparación de una orden de taller:
    - GET/POST/PATCH/DELETE /api/workshop/orders/{id}/items/
    - GET/PATCH/DELETE /api/workshop/orders/{id}/items/{item_id}/
    """

    serializer_class = WorkshopOrderItemSerializer

    def get_queryset(self):
        return WorkshopOrderItem.objects.filter(order=self._get_order())

    def perform_create(self, serializer):
        serializer.save(order=self._get_order())

    def partial_update_from_body(self, request, order_pk=None):
        order = self._get_order()
        item_id = self._extract_child_id(request, "item_id")
        if not item_id:
            return Response(
                {"id": ["Debes proporcionar el UUID del ítem a actualizar."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        item = get_object_or_404(WorkshopOrderItem, pk=item_id, order=order)
        serializer = self.get_serializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    def destroy_from_body(self, request, order_pk=None):
        order = self._get_order()
        item_id = self._extract_child_id(request, "item_id")
        if not item_id:
            return Response(
                {"id": ["Debes proporcionar el UUID del ítem a eliminar."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        item = get_object_or_404(WorkshopOrderItem, pk=item_id, order=order)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WorkshopOrderPhotoViewSet(_NestedWorkshopOrderMixin, viewsets.ModelViewSet):
    """
    Fotografías de una orden de taller:
    - GET/POST/DELETE /api/workshop/orders/{id}/photos/
    - GET/DELETE /api/workshop/orders/{id}/photos/{photo_id}/
    """

    serializer_class = WorkshopOrderPhotoSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        return WorkshopOrderPhoto.objects.filter(order=self._get_order())

    def perform_create(self, serializer):
        serializer.save(order=self._get_order())

    def destroy_from_body(self, request, order_pk=None):
        order = self._get_order()
        photo_id = self._extract_child_id(request, "photo_id")
        if not photo_id:
            return Response(
                {"id": ["Debes proporcionar el UUID de la fotografía a eliminar."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        photo = get_object_or_404(WorkshopOrderPhoto, pk=photo_id, order=order)
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
