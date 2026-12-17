from rest_framework.permissions import SAFE_METHODS, BasePermission


def is_org_admin(user) -> bool:
    """Retorna True si el usuario autenticado tiene rol ADMIN o es superusuario."""
    return bool(
        user
        and user.is_authenticated
        and (getattr(user, "role", None) == "ADMIN" or user.is_superuser)
    )


def is_org_reception(user) -> bool:
    """Retorna True si el usuario autenticado tiene rol RECEPTION (no superusuario)."""
    return bool(
        user
        and user.is_authenticated
        and getattr(user, "role", None) == "RECEPTION"
        and not user.is_superuser
    )


def is_org_admin_or_reception(user) -> bool:
    """Retorna True si el usuario autenticado es ADMIN (o superusuario) o RECEPTION."""
    return is_org_admin(user) or is_org_reception(user)


class HasOrganization(BasePermission):
    """Garantiza que el usuario autenticado pertenezca a una organización (tenant)."""

    message = "El usuario no tiene una organización asignada."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.organization_id is not None
        )


class IsOrganizationAdmin(BasePermission):
    """Permite acceso exclusivo a usuarios con rol ADMIN (o superusuario)."""

    message = "Esta acción requiere permisos de Administrador."

    def has_permission(self, request, view):
        return is_org_admin(request.user)


class IsOrganizationAdminOrReception(BasePermission):
    """Permite acceso a usuarios con rol ADMIN (o superusuario) o RECEPTION."""

    message = "Esta acción requiere permisos de Administrador o Recepción."

    def has_permission(self, request, view):
        return is_org_admin_or_reception(request.user)


class IsOrganizationAdminOrReadOnly(BasePermission):
    """Permite lectura a cualquier miembro de la organización y escritura solo a ADMIN."""

    message = "Solo los administradores pueden crear o modificar este recurso."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in SAFE_METHODS:
            return True
        return is_org_admin(request.user)


class IsClientAuthorized(BasePermission):
    """
    Controla el acceso al catálogo de clientes por rol dentro de la organización:
    - ADMIN: acceso total (lectura, creación, edición, activación/desactivación y eliminación).
    - RECEPTION: lectura, creación y edición de clientes (sin eliminar ni desactivar).
    - TECHNICIAN: solo lectura de clientes activos.
    """

    message = "No tienes permiso para realizar esta acción sobre clientes."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in SAFE_METHODS:
            return True
        if request.method == "DELETE":
            return is_org_admin(request.user)
        return is_org_admin_or_reception(request.user)


class IsAdminOrOwnerTechnician(BasePermission):
    """
    Controla el acceso a bitácoras por rol y propiedad dentro de la organización:
    - ADMIN: acceso total a las bitácoras de su organización.
    - TECHNICIAN: acceso únicamente a las bitácoras creadas/asignadas a él mismo.
    - RECEPTION: sin acceso (403 Forbidden).
    """

    message = "No tienes permiso para acceder o modificar esta bitácora."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and not is_org_reception(request.user)
        )

    def has_object_permission(self, request, view, obj):
        if obj.organization_id != request.user.organization_id:
            return False
        if is_org_admin(request.user):
            return True
        return obj.technician_id == request.user.id


class IsAdminOrAssignedTechnician(BasePermission):
    """
    Controla el acceso a asignaciones de servicio por rol dentro de la organización:
    - ADMIN: acceso total (crear, listar, editar, reasignar, cancelar) dentro de su organización.
    - TECHNICIAN: solo lectura y actualización de estado operativo de sus propias asignaciones.
    - RECEPTION: sin acceso (403 Forbidden).
    """

    message = "No tienes permiso para acceder o modificar esta asignación de servicio."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if is_org_reception(request.user):
            return False
        if request.method in ("POST", "DELETE"):
            return is_org_admin(request.user)
        return True

    def has_object_permission(self, request, view, obj):
        if obj.organization_id != request.user.organization_id:
            return False
        if is_org_admin(request.user):
            return True
        return obj.technician_id == request.user.id
