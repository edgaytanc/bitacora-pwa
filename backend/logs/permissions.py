from rest_framework.permissions import BasePermission


class HasOrganization(BasePermission):
    """Garantiza que el usuario autenticado pertenezca a una organización (tenant)."""

    message = "El usuario no tiene una organización asignada."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.organization_id is not None
        )


class IsOrganizationAdminOrReadOnly(BasePermission):
    """Permite lectura a cualquier miembro de la org y escritura solo a ADMIN."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return True
        return request.user.role == "ADMIN" or request.user.is_superuser
