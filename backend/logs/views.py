import logging
import uuid

from django.db import transaction
from django.db.models.deletion import ProtectedError
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.auth import revoke_user_tokens
from reports.tasks import process_closed_service_log, render_service_log_pdf

from .models import Client, ServiceAssignment, ServiceLog, ServicePhoto, User
from .permissions import (
    HasOrganization,
    IsAdminOrAssignedTechnician,
    IsAdminOrOwnerTechnician,
    IsClientAuthorized,
    IsOrganizationAdmin,
    IsOrganizationAdminOrReadOnly,
    IsOrganizationAdminOrReception,
    is_org_admin,
)
from .serializers import (
    ClientSerializer,
    OrganizationSerializer,
    OrganizationUserCreateSerializer,
    OrganizationUserSerializer,
    OrganizationUserUpdateSerializer,
    ServiceAssignmentSerializer,
    ServiceLogSerializer,
    ServicePhotoSerializer,
    SignatureUploadSerializer,
    UserResetPasswordSerializer,
)

logger = logging.getLogger(__name__)
MAX_PHOTOS_PER_LOG = 3


def _enqueue_closed_service_log(service_log_id: uuid.UUID) -> None:
    """Encola la tarea Celery tras confirmar la transacción sin bloquear la respuesta si Redis falla."""
    log_id_str = str(service_log_id)

    def _dispatch():
        try:
            process_closed_service_log.delay(log_id_str)
        except Exception:
            logger.warning(
                "No se pudo encolar process_closed_service_log para %s",
                log_id_str,
                exc_info=True,
            )

    transaction.on_commit(_dispatch)


def _parse_optional_uuid(raw_value: str | None) -> uuid.UUID | None:
    if not raw_value:
        return None
    try:
        return uuid.UUID(str(raw_value))
    except (ValueError, TypeError):
        return None


def _sync_assignment_status_from_log(service_log: ServiceLog) -> None:
    """
    Actualiza de forma idempotente el estado de la asignación vinculada a una bitácora:
    - Si la bitácora está SYNCED, SIGNED o CLOSED -> COMPLETED.
    - Si la bitácora está DRAFT y la asignación estaba PENDING -> IN_PROGRESS.
    - No sobreescribe asignaciones CANCELLED.
    """
    if not service_log.assignment_id:
        return
    assignment = (
        ServiceAssignment.objects.filter(
            pk=service_log.assignment_id,
            organization_id=service_log.organization_id,
        )
        .only("id", "status")
        .first()
    )
    if assignment is None or assignment.status == ServiceAssignment.Status.CANCELLED:
        return

    target_status = None
    if service_log.status in (
        ServiceLog.Status.SYNCED,
        ServiceLog.Status.SIGNED,
        ServiceLog.Status.CLOSED,
    ):
        target_status = ServiceAssignment.Status.COMPLETED
    elif (
        service_log.status == ServiceLog.Status.DRAFT
        and assignment.status == ServiceAssignment.Status.PENDING
    ):
        target_status = ServiceAssignment.Status.IN_PROGRESS

    if target_status and assignment.status != target_status:
        assignment.status = target_status
        assignment.save(update_fields=["status", "updated_at"])


class OrganizationView(APIView):
    """
    GET / PATCH de la organización del usuario autenticado:
    - GET: permitido para cualquier usuario autenticado de la organización.
    - PATCH: permitido exclusivamente para ADMIN (403 para TECHNICIAN y RECEPTION).
    Soporta multipart/form-data (logo PNG/JPG/WEBP/SVG), JSON y eliminación de logo.
    """

    permission_classes = [
        IsAuthenticated,
        HasOrganization,
        IsOrganizationAdminOrReadOnly,
    ]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        serializer = OrganizationSerializer(
            request.user.organization, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = OrganizationSerializer(
            request.user.organization,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)


class ClientViewSet(viewsets.ModelViewSet):
    serializer_class = ClientSerializer
    permission_classes = [
        IsAuthenticated,
        HasOrganization,
        IsClientAuthorized,
    ]
    search_fields = ["name", "contact_name", "contact_email", "phone", "address"]
    ordering_fields = ["name", "created_at", "is_active"]

    def get_queryset(self):
        qs = Client.objects.filter(organization=self.request.user.organization)
        if not is_org_admin(self.request.user):
            return qs.filter(is_active=True)

        is_active_param = self.request.query_params.get("is_active")
        if is_active_param is not None:
            normalized = is_active_param.strip().lower()
            if normalized in ("true", "1", "yes"):
                qs = qs.filter(is_active=True)
            elif normalized in ("false", "0", "no"):
                qs = qs.filter(is_active=False)
        return qs

    def perform_create(self, serializer):
        serializer.save(organization=self.request.user.organization)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            self.perform_destroy(instance)
        except ProtectedError:
            return Response(
                {
                    "detail": (
                        "No se puede eliminar este cliente porque tiene bitácoras, "
                        "asignaciones u órdenes de taller asociadas. Desactívalo en su lugar."
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizationTechnicianViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Lista los técnicos/administradores asignables de la organización
    (excluye usuarios con rol RECEPTION). Accesible para ADMIN y RECEPTION.
    """

    serializer_class = OrganizationUserSerializer
    permission_classes = [
        IsAuthenticated,
        HasOrganization,
        IsOrganizationAdminOrReception,
    ]
    pagination_class = None

    def get_queryset(self):
        return User.objects.filter(
            organization=self.request.user.organization,
            role__in=[User.Role.TECHNICIAN, User.Role.ADMIN],
        ).order_by("first_name", "last_name", "username")


class OrganizationUserManagementViewSet(viewsets.ModelViewSet):
    """
    Gestión de usuarios y roles dentro de la organización (uso exclusivo de ADMIN).
    Permite listar, crear (TECHNICIAN/RECEPTION/ADMIN), actualizar (rol/perfil/is_active) y restablecer contraseña.
    """

    permission_classes = [IsAuthenticated, HasOrganization, IsOrganizationAdmin]
    http_method_names = ["get", "post", "patch", "head", "options"]
    pagination_class = None
    search_fields = ["username", "first_name", "last_name", "email"]
    ordering_fields = ["username", "first_name", "role", "is_active", "date_joined"]

    def get_queryset(self):
        qs = User.objects.filter(
            organization=self.request.user.organization
        ).order_by("first_name", "last_name", "username")

        role_param = self.request.query_params.get("role")
        if role_param in User.Role.values:
            qs = qs.filter(role=role_param)

        is_active_param = self.request.query_params.get("is_active")
        if is_active_param is not None:
            normalized = is_active_param.strip().lower()
            if normalized in ("true", "1", "yes"):
                qs = qs.filter(is_active=True)
            elif normalized in ("false", "0", "no"):
                qs = qs.filter(is_active=False)

        return qs

    def get_serializer_class(self):
        if self.action == "create":
            return OrganizationUserCreateSerializer
        if self.action in ("update", "partial_update"):
            return OrganizationUserUpdateSerializer
        if self.action == "reset_password":
            return UserResetPasswordSerializer
        return OrganizationUserSerializer

    def perform_update(self, serializer):
        was_active = serializer.instance.is_active
        updated_user = serializer.save()
        if was_active and not updated_user.is_active:
            revoke_user_tokens(updated_user)

    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        """POST /api/v1/users/{id}/reset-password/ — Restablece la contraseña de un usuario de la organización."""
        target_user = self.get_object()
        serializer = UserResetPasswordSerializer(
            data=request.data,
            context={"request": request, "target_user": target_user},
        )
        serializer.is_valid(raise_exception=True)
        target_user.set_password(serializer.validated_data["password"])
        target_user.save(update_fields=["password"])
        revoke_user_tokens(target_user)
        return Response(
            {"detail": "Contraseña actualizada correctamente."},
            status=status.HTTP_200_OK,
        )


class ServiceAssignmentViewSet(viewsets.ModelViewSet):
    """
    Asignación de servicios de clientes a técnicos dentro de la organización:
    - ADMIN: crea, lista, filtra, edita, reasigna o cancela asignaciones de su organización.
    - TECHNICIAN: consulta sus propias asignaciones y actualiza su estado operativo (IN_PROGRESS / COMPLETED).
    """

    serializer_class = ServiceAssignmentSerializer
    permission_classes = [IsAuthenticated, HasOrganization, IsAdminOrAssignedTechnician]
    search_fields = [
        "title",
        "summary",
        "location_notes",
        "client__name",
        "client__address",
        "technician__username",
        "technician__first_name",
        "technician__last_name",
    ]
    ordering_fields = ["scheduled_for", "created_at", "updated_at", "status"]

    def get_queryset(self):
        user = self.request.user
        qs = (
            ServiceAssignment.objects.filter(organization=user.organization)
            .select_related("client", "technician", "created_by")
            .prefetch_related("service_logs")
        )

        if not is_org_admin(user):
            qs = qs.filter(technician=user)
        else:
            technician_param = _parse_optional_uuid(
                self.request.query_params.get("technician")
            )
            if technician_param:
                qs = qs.filter(technician_id=technician_param)

        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)

        client_param = _parse_optional_uuid(self.request.query_params.get("client"))
        if client_param:
            qs = qs.filter(client_id=client_param)

        service_type_param = self.request.query_params.get("service_type")
        if service_type_param:
            qs = qs.filter(service_type=service_type_param)

        date_from = parse_date(self.request.query_params.get("date_from") or "")
        if date_from:
            qs = qs.filter(scheduled_for__date__gte=date_from)

        date_to = parse_date(self.request.query_params.get("date_to") or "")
        if date_to:
            qs = qs.filter(scheduled_for__date__lte=date_to)

        return qs

    def perform_create(self, serializer):
        serializer.save(
            organization=self.request.user.organization,
            created_by=self.request.user,
        )


class ServiceLogViewSet(viewsets.ModelViewSet):
    serializer_class = ServiceLogSerializer
    permission_classes = [IsAuthenticated, HasOrganization, IsAdminOrOwnerTechnician]
    search_fields = ["findings", "work_done", "signed_by_name", "client__name"]
    ordering_fields = ["started_at", "correlative", "synced_at", "status"]

    def get_queryset(self):
        user = self.request.user
        qs = (
            ServiceLog.objects.filter(organization=user.organization)
            .select_related("client", "technician", "organization", "assignment")
            .prefetch_related("photos")
        )

        # TECHNICIAN solo ve sus propias bitácoras; ADMIN ve todas las de su organización
        if not is_org_admin(user):
            qs = qs.filter(technician=user)
        else:
            technician_param = _parse_optional_uuid(
                self.request.query_params.get("technician")
            )
            if technician_param:
                qs = qs.filter(technician_id=technician_param)

        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)

        client_param = _parse_optional_uuid(self.request.query_params.get("client"))
        if client_param:
            qs = qs.filter(client_id=client_param)

        assignment_param = _parse_optional_uuid(
            self.request.query_params.get("assignment")
        )
        if assignment_param:
            qs = qs.filter(assignment_id=assignment_param)

        service_type_param = self.request.query_params.get("service_type")
        if service_type_param:
            qs = qs.filter(service_type=service_type_param)

        date_from = parse_date(self.request.query_params.get("date_from") or "")
        if date_from:
            qs = qs.filter(started_at__date__gte=date_from)

        date_to = parse_date(self.request.query_params.get("date_to") or "")
        if date_to:
            qs = qs.filter(started_at__date__lte=date_to)

        return qs

    def create(self, request, *args, **kwargs):
        """
        POST idempotente para soporte offline-first:
        - Si el cliente envía un `id` (UUID) que ya existe en su organización,
          actualiza el registro y responde 200 OK sin colisión (respetando rol/propiedad).
        - Si el UUID pertenece a otra organización, responde 409 Conflict.
        - Si el UUID pertenece a otro técnico y el solicitante es TECHNICIAN, responde 403 Forbidden.
        - Si no existe, lo crea con ese UUID y responde 201 Created.
        """
        raw_id = request.data.get("id")
        if raw_id:
            try:
                parsed_id = uuid.UUID(str(raw_id))
            except (ValueError, TypeError):
                return Response(
                    {"id": ["Debe ser un UUID válido."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            existing = ServiceLog.objects.filter(pk=parsed_id).first()
            if existing is not None:
                if existing.organization_id != request.user.organization_id:
                    return Response(
                        {"detail": "El UUID proporcionado ya está en uso."},
                        status=status.HTTP_409_CONFLICT,
                    )
                if (
                    not is_org_admin(request.user)
                    and existing.technician_id != request.user.id
                ):
                    return Response(
                        {
                            "detail": "No tienes permiso para modificar la bitácora de otro técnico."
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )
                if existing.status == ServiceLog.Status.CLOSED:
                    return Response(
                        {
                            "detail": "Esta bitácora ya está cerrada y no puede modificarse."
                        },
                        status=status.HTTP_409_CONFLICT,
                    )
                previous_status = existing.status
                serializer = self.get_serializer(
                    existing, data=request.data, partial=False
                )
                serializer.is_valid(raise_exception=True)
                updated = serializer.save()
                _sync_assignment_status_from_log(updated)
                if (
                    previous_status != ServiceLog.Status.CLOSED
                    and updated.status == ServiceLog.Status.CLOSED
                ):
                    _enqueue_closed_service_log(updated.id)
                return Response(serializer.data, status=status.HTTP_200_OK)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        created = serializer.save(
            organization=request.user.organization,
            technician=request.user,
        )
        _sync_assignment_status_from_log(created)
        if created.status == ServiceLog.Status.CLOSED:
            _enqueue_closed_service_log(created.id)
        headers = self.get_success_headers(serializer.data)
        return Response(
            serializer.data, status=status.HTTP_201_CREATED, headers=headers
        )

    def update(self, request, *args, **kwargs):
        """
        PUT idempotente (upsert) para soporte offline-first:
        - Si el UUID de la URL no existe aún (y no es PATCH), lo crea con ese UUID.
        - Si existe en la organización del usuario y tiene permiso (ADMIN o técnico dueño), lo actualiza.
        """
        partial = kwargs.pop("partial", False)
        pk = kwargs.get(self.lookup_url_kwarg or self.lookup_field)

        if not partial and pk:
            try:
                parsed_id = uuid.UUID(str(pk))
            except (ValueError, TypeError):
                return Response(
                    {"detail": "UUID inválido."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            existing = ServiceLog.objects.filter(pk=parsed_id).first()
            if existing is None:
                data = request.data.copy()
                data["id"] = str(parsed_id)
                serializer = self.get_serializer(data=data)
                serializer.is_valid(raise_exception=True)
                created = serializer.save(
                    id=parsed_id,
                    organization=request.user.organization,
                    technician=request.user,
                )
                _sync_assignment_status_from_log(created)
                if created.status == ServiceLog.Status.CLOSED:
                    _enqueue_closed_service_log(created.id)
                return Response(serializer.data, status=status.HTTP_201_CREATED)

        instance = self.get_object()
        if instance.status == ServiceLog.Status.CLOSED:
            return Response(
                {"detail": "Esta bitácora ya está cerrada y no puede modificarse."},
                status=status.HTTP_409_CONFLICT,
            )
        previous_status = instance.status
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        _sync_assignment_status_from_log(updated)
        if (
            previous_status != ServiceLog.Status.CLOSED
            and updated.status == ServiceLog.Status.CLOSED
        ):
            _enqueue_closed_service_log(updated.id)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.status == ServiceLog.Status.CLOSED:
            return Response(
                {"detail": "Esta bitácora ya está cerrada y no puede eliminarse."},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["get"], url_path="pdf")
    def pdf(self, request, pk=None):
        """
        GET /api/v1/service-logs/{id}/pdf/
        Genera y devuelve el Acta de Servicio en formato PDF (inline o attachment).
        """
        service_log = self.get_object()
        pdf_bytes = render_service_log_pdf(
            service_log, base_url=request.build_absolute_uri("/")
        )
        disposition = (
            "attachment"
            if request.query_params.get("download") in ("1", "true", "yes")
            else "inline"
        )
        filename = f"trazix_acta_{service_log.correlative:04d}.pdf"
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'{disposition}; filename="{filename}"'
        return response

    @action(
        detail=True,
        methods=["post"],
        url_path="upload-photo",
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_photo(self, request, pk=None):
        """
        Sube una foto de evidencia (máx. 3 por bitácora).
        Acepta `id` (UUID) del cliente de forma idempotente.
        """
        service_log = self.get_object()
        if service_log.status == ServiceLog.Status.CLOSED:
            return Response(
                {
                    "detail": "No se pueden agregar ni modificar fotografías en una bitácora cerrada."
                },
                status=status.HTTP_409_CONFLICT,
            )
        raw_id = request.data.get("id")

        if raw_id:
            try:
                parsed_id = uuid.UUID(str(raw_id))
            except (ValueError, TypeError):
                return Response(
                    {"id": ["Debe ser un UUID válido."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            existing_photo = ServicePhoto.objects.filter(pk=parsed_id).first()
            if existing_photo is not None:
                if existing_photo.service_log_id != service_log.id:
                    return Response(
                        {"detail": "El UUID de fotografía ya está en uso."},
                        status=status.HTTP_409_CONFLICT,
                    )
                serializer = ServicePhotoSerializer(
                    existing_photo,
                    data=request.data,
                    partial=True,
                    context={"request": request},
                )
                serializer.is_valid(raise_exception=True)
                serializer.save()
                return Response(serializer.data, status=status.HTTP_200_OK)

        if service_log.photos.count() >= MAX_PHOTOS_PER_LOG:
            return Response(
                {
                    "detail": f"Se alcanzó el límite máximo de {MAX_PHOTOS_PER_LOG} fotografías por bitácora."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ServicePhotoSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save(service_log=service_log)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["post"],
        url_path="upload-signature",
        parser_classes=[MultiPartParser, FormParser, JSONParser],
    )
    def upload_signature(self, request, pk=None):
        """
        Recibe la firma táctil del cliente (archivo multipart o Data URI base64)
        junto con `signed_by_name`, y actualiza el estado de la bitácora a SIGNED.
        """
        service_log = self.get_object()
        if service_log.status == ServiceLog.Status.CLOSED:
            return Response(
                {
                    "detail": "No se puede modificar la firma de una bitácora cerrada."
                },
                status=status.HTTP_409_CONFLICT,
            )
        serializer = SignatureUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        service_log.signature_image = serializer.validated_data["signature_image"]
        service_log.signed_by_name = serializer.validated_data["signed_by_name"]
        if service_log.status != ServiceLog.Status.CLOSED:
            service_log.status = ServiceLog.Status.SIGNED
        if service_log.finished_at is None:
            service_log.finished_at = timezone.now()
        service_log.save(
            update_fields=["signature_image", "signed_by_name", "status", "finished_at"]
        )
        _sync_assignment_status_from_log(service_log)
        _enqueue_closed_service_log(service_log.id)

        output = self.get_serializer(service_log)
        return Response(output.data, status=status.HTTP_200_OK)
