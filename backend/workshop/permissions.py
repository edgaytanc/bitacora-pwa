from rest_framework.permissions import SAFE_METHODS, BasePermission

from logs.permissions import (
    HasOrganization,
    is_org_admin,
    is_org_admin_or_reception,
    is_org_reception,
)

__all__ = [
    "HasOrganization",
    "IsWorkshopOrderAuthorized",
    "is_org_admin",
    "is_org_admin_or_reception",
    "is_org_reception",
]


class IsWorkshopOrderAuthorized(BasePermission):
    """
    Controla el acceso al módulo de Taller Interno dentro de la organización:
    - Requiere usuario autenticado perteneciente a una organización.
    - ADMIN: acceso total a todas las órdenes, ítems, fotos y eliminaciones de su organización.
    - RECEPTION:
      * Lectura, creación y edición de cualquier orden de su organización,
        cambio de estados, gestión de ítems, subida/eliminación de fotos y descarga de PDF.
      * No puede eliminar órdenes de taller (DELETE sobre la orden es exclusivo de ADMIN).
    - TECHNICIAN:
      * Lectura de órdenes de taller de su organización (soporte para tablero Kanban).
      * Creación de órdenes de taller.
      * Edición, cambio de estado y gestión de ítems/fotos en órdenes asignadas a él,
        sin asignar, o creadas por él.
      * No puede eliminar órdenes de taller (DELETE sobre la orden es exclusivo de ADMIN).
      * No puede modificar órdenes asignadas explícitamente a otro técnico.
    """

    message = "No tienes permiso para realizar esta acción sobre la orden de taller."

    def has_permission(self, request, view):
        if not (
            request.user
            and request.user.is_authenticated
            and request.user.organization_id is not None
        ):
            return False

        if getattr(view, "is_workshop_order_root", False) and request.method == "DELETE":
            return is_org_admin(request.user)

        return True

    def has_object_permission(self, request, view, obj):
        order = obj if hasattr(obj, "organization_id") else obj.order

        if order.organization_id != request.user.organization_id:
            return False

        if is_org_admin(request.user):
            return True

        if getattr(view, "is_workshop_order_root", False) and request.method == "DELETE":
            return False

        if is_org_reception(request.user):
            return True

        if request.method in SAFE_METHODS:
            return True

        return (
            order.assigned_technician_id is None
            or order.assigned_technician_id == request.user.id
            or order.created_by_id == request.user.id
        )
