from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import (
    Client,
    Organization,
    ServiceAssignment,
    ServiceLog,
    ServicePhoto,
    User,
)


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "tax_id", "email", "phone", "created_at")
    search_fields = ("name", "tax_id", "email")


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "organization", "role", "is_staff")
    list_filter = ("role", "organization", "is_staff", "is_active")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("Multi-tenant", {"fields": ("organization", "role")}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ("Multi-tenant", {"fields": ("organization", "role")}),
    )


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "organization",
        "contact_name",
        "contact_email",
        "phone",
        "is_active",
    )
    list_filter = ("organization", "is_active")
    search_fields = ("name", "contact_name", "contact_email", "phone", "address")


class ServicePhotoInline(admin.TabularInline):
    model = ServicePhoto
    extra = 0


@admin.register(ServiceLog)
class ServiceLogAdmin(admin.ModelAdmin):
    list_display = (
        "correlative",
        "organization",
        "client",
        "technician",
        "service_type",
        "status",
        "started_at",
    )
    list_filter = ("organization", "service_type", "status")
    search_fields = ("findings", "work_done", "signed_by_name", "client__name")
    readonly_fields = ("correlative", "synced_at")
    inlines = [ServicePhotoInline]


@admin.register(ServicePhoto)
class ServicePhotoAdmin(admin.ModelAdmin):
    list_display = ("id", "service_log", "tag", "caption", "created_at")
    list_filter = ("tag",)


@admin.register(ServiceAssignment)
class ServiceAssignmentAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "organization",
        "client",
        "technician",
        "service_type",
        "status",
        "scheduled_for",
        "created_at",
    )
    list_filter = ("organization", "service_type", "status")
    search_fields = ("title", "summary", "location_notes", "client__name", "technician__username")
