from decimal import Decimal, ROUND_HALF_UP
import uuid

from django.db import transaction
from django.db.models import Count, Q, Sum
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
    _delete_field_file_on_commit,
)
from .pdf import render_workshop_order_pdf
from .permissions import (
    HasOrganization,
    IsWorkshopOrderAuthorized,
    is_org_admin,
    is_org_admin_or_reception,
)
from .serializers import (
    WorkshopOrderDetailSerializer,
    WorkshopOrderItemSerializer,
    WorkshopOrderListSerializer,
    WorkshopOrderPhotoSerializer,
    WorkshopOrderStatusUpdateSerializer,
)

TERMINAL_WORKSHOP_STATUSES = {
    WorkshopOrder.Status.DELIVERED,
    WorkshopOrder.Status.CANCELLED,
}

ACTIVE_WORKSHOP_STATUSES = {
    WorkshopOrder.Status.NEW,
    WorkshopOrder.Status.IN_PROGRESS,
    WorkshopOrder.Status.PENDING_APPROVAL,
    WorkshopOrder.Status.READY_FOR_DELIVERY,
}

WORKSHOP_STATUS_TRANSITIONS = {
    WorkshopOrder.Status.NEW: ACTIVE_WORKSHOP_STATUSES | TERMINAL_WORKSHOP_STATUSES,
    WorkshopOrder.Status.IN_PROGRESS: ACTIVE_WORKSHOP_STATUSES | TERMINAL_WORKSHOP_STATUSES,
    WorkshopOrder.Status.PENDING_APPROVAL: ACTIVE_WORKSHOP_STATUSES | TERMINAL_WORKSHOP_STATUSES,
    WorkshopOrder.Status.READY_FOR_DELIVERY: ACTIVE_WORKSHOP_STATUSES | TERMINAL_WORKSHOP_STATUSES,
    WorkshopOrder.Status.DELIVERED: ACTIVE_WORKSHOP_STATUSES,
    WorkshopOrder.Status.CANCELLED: ACTIVE_WORKSHOP_STATUSES,
}


def _locked_terminal_order_response(order: WorkshopOrder) -> Response:
    label = "entregada" if order.status == WorkshopOrder.Status.DELIVERED else "cancelada"
    return Response(
        {
            "detail": (
                f"No se puede modificar una orden {label}. "
                "Un administrador debe reabrirla antes de aplicar cambios."
            )
        },
        status=status.HTTP_409_CONFLICT,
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
        base_qs = WorkshopOrder.objects.filter(organization=user.organization)
        if self.action == "summary":
            return base_qs

        qs = base_qs.select_related(
            "client", "assigned_technician", "created_by", "organization"
        )
        if self.action == "list":
            qs = (
                qs.annotate(
                    annotated_items_count=Count("items", distinct=True),
                    annotated_photos_count=Count("photos", distinct=True),
                )
                .prefetch_related("photos")
                .order_by("-created_at")
            )
        else:
            qs = qs.prefetch_related("photos", "items", "status_history__changed_by")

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

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        """GET /api/workshop/orders/summary/ — Resumen ligero agregado de Taller Interno."""
        qs = self.get_queryset()
        if not is_org_admin_or_reception(request.user):
            qs = qs.filter(assigned_technician=request.user)

        active_statuses = [
            WorkshopOrder.Status.NEW,
            WorkshopOrder.Status.IN_PROGRESS,
            WorkshopOrder.Status.PENDING_APPROVAL,
            WorkshopOrder.Status.READY_FOR_DELIVERY,
        ]
        active_q = Q(status__in=active_statuses)

        now_local = timezone.localtime(timezone.now())
        month_start = now_local.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if now_local.month == 12:
            next_month_start = month_start.replace(year=now_local.year + 1, month=1)
        else:
            next_month_start = month_start.replace(month=now_local.month + 1)

        delivered_this_month_q = Q(status=WorkshopOrder.Status.DELIVERED) & (
            Q(delivered_at__gte=month_start, delivered_at__lt=next_month_start)
            | Q(
                delivered_at__isnull=True,
                updated_at__gte=month_start,
                updated_at__lt=next_month_start,
            )
        )

        totals = qs.aggregate(
            active_count=Count("id", filter=active_q),
            new_count=Count("id", filter=Q(status=WorkshopOrder.Status.NEW)),
            in_progress_count=Count(
                "id", filter=Q(status=WorkshopOrder.Status.IN_PROGRESS)
            ),
            pending_approval_count=Count(
                "id", filter=Q(status=WorkshopOrder.Status.PENDING_APPROVAL)
            ),
            ready_for_delivery_count=Count(
                "id", filter=Q(status=WorkshopOrder.Status.READY_FOR_DELIVERY)
            ),
            urgent_active_count=Count("id", filter=active_q & Q(is_urgent=True)),
            delivered_this_month_count=Count("id", filter=delivered_this_month_q),
            active_total_amount=Sum("total_amount", filter=active_q),
            delivered_this_month_amount=Sum(
                "total_amount", filter=delivered_this_month_q
            ),
        )

        active_total = Decimal(
            totals["active_total_amount"] or Decimal("0.00")
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        delivered_month_total = Decimal(
            totals["delivered_this_month_amount"] or Decimal("0.00")
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        return Response(
            {
                "active_count": totals["active_count"] or 0,
                "new_count": totals["new_count"] or 0,
                "in_progress_count": totals["in_progress_count"] or 0,
                "pending_approval_count": totals["pending_approval_count"] or 0,
                "ready_for_delivery_count": totals["ready_for_delivery_count"] or 0,
                "urgent_active_count": totals["urgent_active_count"] or 0,
                "delivered_this_month_count": totals["delivered_this_month_count"] or 0,
                "active_total_amount": f"{active_total:.2f}",
                "delivered_this_month_amount": f"{delivered_month_total:.2f}",
            },
            status=status.HTTP_200_OK,
        )

    def perform_create(self, serializer):
        serializer.save(
            organization=self.request.user.organization,
            created_by=self.request.user,
        )

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(instance)
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        with transaction.atomic():
            serializer.save()

    @action(
        detail=True,
        methods=["patch"],
        url_path="status",
        parser_classes=[JSONParser, MultiPartParser, FormParser],
    )
    def change_status(self, request, pk=None):
        """PATCH /api/workshop/orders/{id}/status/ — Cambia el estado validando máquina de estados y registra historial."""
        order = self.get_object()
        serializer = WorkshopOrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data["status"]
        notes = (serializer.validated_data.get("notes") or "").strip()
        old_status = order.status

        if new_status == old_status:
            return Response(
                {"status": ["La orden ya se encuentra en este estado."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        allowed_targets = WORKSHOP_STATUS_TRANSITIONS.get(old_status, set())
        if new_status not in allowed_targets:
            return Response(
                {
                    "detail": (
                        f"Transición de estado no permitida: {old_status} → {new_status}."
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )

        is_reopening_terminal = old_status in TERMINAL_WORKSHOP_STATUSES
        if is_reopening_terminal:
            if not is_org_admin(request.user):
                return Response(
                    {
                        "detail": (
                            "Solo un administrador puede reabrir una orden entregada o cancelada."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
            if not notes:
                return Response(
                    {
                        "notes": [
                            "Debes indicar el motivo de reapertura en las notas."
                        ]
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        with transaction.atomic():
            order.status = new_status
            update_fields = ["status", "updated_at"]

            if old_status == WorkshopOrder.Status.DELIVERED and is_reopening_terminal:
                old_sig = order.delivery_signature
                order.delivered_at = None
                order.delivered_to_name = ""
                order.delivery_signature = None
                update_fields.extend(
                    ["delivered_at", "delivered_to_name", "delivery_signature"]
                )
                if old_sig:
                    _delete_field_file_on_commit(old_sig)
            else:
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
        include_password = request.query_params.get("include_password") in (
            "1",
            "true",
            "yes",
        )
        pdf_bytes = render_workshop_order_pdf(
            order,
            base_url=request.build_absolute_uri("/"),
            include_password=include_password,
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

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if "order_pk" in self.kwargs:
            context["order"] = self._get_order()
        return context

    def create(self, request, *args, **kwargs):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
        return super().destroy(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(order=self._get_order())

    def partial_update_from_body(self, request, order_pk=None):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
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
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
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

    def create(self, request, *args, **kwargs):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
        return super().destroy(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(order=self._get_order())

    def destroy_from_body(self, request, order_pk=None):
        order = self._get_order()
        if order.status in TERMINAL_WORKSHOP_STATUSES:
            return _locked_terminal_order_response(order)
        photo_id = self._extract_child_id(request, "photo_id")
        if not photo_id:
            return Response(
                {"id": ["Debes proporcionar el UUID de la fotografía a eliminar."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        photo = get_object_or_404(WorkshopOrderPhoto, pk=photo_id, order=order)
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
