from django.contrib import admin

from .models import (
    WorkshopOrder,
    WorkshopOrderItem,
    WorkshopOrderPhoto,
    WorkshopStatusHistory,
)


class WorkshopOrderItemInline(admin.TabularInline):
    model = WorkshopOrderItem
    extra = 0
    readonly_fields = ("subtotal", "created_at", "updated_at")


class WorkshopOrderPhotoInline(admin.TabularInline):
    model = WorkshopOrderPhoto
    extra = 0
    readonly_fields = ("uploaded_at",)


class WorkshopStatusHistoryInline(admin.TabularInline):
    model = WorkshopStatusHistory
    extra = 0
    readonly_fields = ("from_status", "to_status", "changed_by", "notes", "changed_at")
    can_delete = False


@admin.register(WorkshopOrder)
class WorkshopOrderAdmin(admin.ModelAdmin):
    list_display = (
        "order_number",
        "organization",
        "client",
        "device_model",
        "status",
        "is_urgent",
        "assigned_technician",
        "total_amount",
        "created_at",
    )
    list_filter = ("organization", "status", "is_urgent")
    search_fields = (
        "order_number",
        "barcode_value",
        "client__name",
        "device_model",
        "serial_number",
    )
    readonly_fields = (
        "sequence_number",
        "order_number",
        "barcode_value",
        "total_amount",
        "created_at",
        "updated_at",
    )
    inlines = [
        WorkshopOrderItemInline,
        WorkshopOrderPhotoInline,
        WorkshopStatusHistoryInline,
    ]


@admin.register(WorkshopOrderItem)
class WorkshopOrderItemAdmin(admin.ModelAdmin):
    list_display = ("order", "description", "quantity", "unit_price", "subtotal")
    search_fields = ("order__order_number", "description")
    readonly_fields = ("subtotal",)


@admin.register(WorkshopOrderPhoto)
class WorkshopOrderPhotoAdmin(admin.ModelAdmin):
    list_display = ("order", "photo_type", "caption", "uploaded_at")
    list_filter = ("photo_type",)


@admin.register(WorkshopStatusHistory)
class WorkshopStatusHistoryAdmin(admin.ModelAdmin):
    list_display = ("order", "from_status", "to_status", "changed_by", "changed_at")
    list_filter = ("to_status",)
    readonly_fields = ("changed_at",)
