from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    WorkshopOrderItemViewSet,
    WorkshopOrderPhotoViewSet,
    WorkshopOrderViewSet,
)

router = DefaultRouter()
router.register(r"orders", WorkshopOrderViewSet, basename="workshop-order")

workshop_order_items = WorkshopOrderItemViewSet.as_view(
    {
        "get": "list",
        "post": "create",
        "patch": "partial_update_from_body",
        "delete": "destroy_from_body",
    }
)
workshop_order_item_detail = WorkshopOrderItemViewSet.as_view(
    {
        "get": "retrieve",
        "patch": "partial_update",
        "put": "update",
        "delete": "destroy",
    }
)

workshop_order_photos = WorkshopOrderPhotoViewSet.as_view(
    {
        "get": "list",
        "post": "create",
        "delete": "destroy_from_body",
    }
)
workshop_order_photo_detail = WorkshopOrderPhotoViewSet.as_view(
    {
        "get": "retrieve",
        "delete": "destroy",
    }
)

urlpatterns = [
    path(
        "orders/<uuid:order_pk>/items/",
        workshop_order_items,
        name="workshop-order-items",
    ),
    path(
        "orders/<uuid:order_pk>/items/<uuid:pk>/",
        workshop_order_item_detail,
        name="workshop-order-item-detail",
    ),
    path(
        "orders/<uuid:order_pk>/photos/",
        workshop_order_photos,
        name="workshop-order-photos",
    ),
    path(
        "orders/<uuid:order_pk>/photos/<uuid:pk>/",
        workshop_order_photo_detail,
        name="workshop-order-photo-detail",
    ),
    path("", include(router.urls)),
]
