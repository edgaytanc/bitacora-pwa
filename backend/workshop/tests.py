import base64
from datetime import timedelta
from decimal import Decimal
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.template.loader import render_to_string
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from logs.models import Client, Organization, User
from workshop.barcode import (
    encode_code128b_codes,
    generate_code128_data_uri,
    generate_code128_svg,
)
from workshop.models import (
    WorkshopOrder,
    WorkshopOrderItem,
    WorkshopOrderPhoto,
    WorkshopStatusHistory,
)


def make_test_image(name="photo.png", fmt="PNG", color=(30, 110, 200)):
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), color=color)
    img.save(buf, format=fmt)
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type=f"image/{fmt.lower()}")


def make_base64_png(color=(15, 23, 42)):
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 32), color=color)
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


@override_settings(MEDIA_ROOT="/tmp/trazix_workshop_test_media")
class WorkshopAPITests(APITestCase):
    def setUp(self):
        self.org_a = Organization.objects.create(name="Taller Central Alpha")
        self.org_b = Organization.objects.create(name="Taller Externo Beta")

        self.admin_a = User.objects.create_user(
            username="ws_admin_a",
            password="password123",
            first_name="Laura",
            last_name="Admin",
            organization=self.org_a,
            role=User.Role.ADMIN,
        )
        self.tech_a1 = User.objects.create_user(
            username="ws_tech_a1",
            password="password123",
            first_name="Carlos",
            last_name="Tecnico",
            organization=self.org_a,
            role=User.Role.TECHNICIAN,
        )
        self.tech_a2 = User.objects.create_user(
            username="ws_tech_a2",
            password="password123",
            first_name="Miguel",
            last_name="Soporte",
            organization=self.org_a,
            role=User.Role.TECHNICIAN,
        )
        self.admin_b = User.objects.create_user(
            username="ws_admin_b",
            password="password123",
            organization=self.org_b,
            role=User.Role.ADMIN,
        )
        self.orphan_user = User.objects.create_user(
            username="ws_orphan",
            password="password123",
            organization=None,
            role=User.Role.TECHNICIAN,
        )

        self.client_a1 = Client.objects.create(
            organization=self.org_a,
            name="Corporativo Norte S.A.",
            contact_name="Ana Gómez",
            phone="555-0101",
        )
        self.client_a2 = Client.objects.create(
            organization=self.org_a,
            name="Logística del Sur",
            contact_name="Pedro Ruiz",
            phone="555-0202",
        )
        self.client_b = Client.objects.create(
            organization=self.org_b,
            name="Cliente Org Beta",
        )

    def authenticate(self, username, password="password123"):
        resp = self.client.post(
            "/api/v1/auth/login/",
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
        return resp.data

    def _create_order_payload(self, **overrides):
        payload = {
            "client": str(self.client_a1.id),
            "assigned_technician": str(self.tech_a1.id),
            "is_urgent": False,
            "device_model": "Dell Latitude 5430",
            "serial_number": "SN-DELL-99881",
            "device_password": "1234",
            "has_charger": True,
            "has_bag": False,
            "requires_backup": True,
            "backup_notes": "Respaldar carpeta Documentos y Escritorio",
            "reported_fault": "No enciende al presionar botón de poder.",
            "physical_condition": "Rayones leves en tapa superior.",
            "general_notes": "Cliente solicita cotización antes de cambiar tarjeta madre.",
            "intake_signature": make_base64_png(),
        }
        payload.update(overrides)
        return payload

    def test_create_order_and_automatic_correlative_and_barcode(self):
        self.authenticate("ws_admin_a")

        resp1 = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(is_urgent=True),
            format="json",
        )
        self.assertEqual(resp1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp1.data["order_number"], "A1001")
        self.assertEqual(resp1.data["barcode_value"], "TRX-A1001")
        self.assertEqual(resp1.data["status"], WorkshopOrder.Status.NEW)
        self.assertTrue(resp1.data["is_urgent"])
        self.assertEqual(Decimal(resp1.data["total_amount"]), Decimal("0.00"))
        self.assertEqual(str(resp1.data["created_by"]), str(self.admin_a.id))
        self.assertTrue(bool(resp1.data["intake_signature"]))

        resp2 = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(
                client=str(self.client_a2.id),
                device_model="MacBook Pro 14 M3",
                serial_number="SN-APL-44221",
                intake_signature=None,
            ),
            format="json",
        )
        self.assertEqual(resp2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp2.data["order_number"], "A1002")
        self.assertEqual(resp2.data["barcode_value"], "TRX-A1002")
        self.assertNotEqual(resp1.data["barcode_value"], resp2.data["barcode_value"])

        # Tercer orden verificando secuencia continua
        resp3 = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(
                device_model="HP ProBook 450 G9",
                serial_number="SN-HP-77112",
                intake_signature=None,
            ),
            format="json",
        )
        self.assertEqual(resp3.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp3.data["order_number"], "A1003")
        self.assertEqual(resp3.data["barcode_value"], "TRX-A1003")

    def test_status_change_creates_history_and_handles_delivery(self):
        self.authenticate("ws_admin_a")
        create_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(intake_signature=None),
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        order_id = create_resp.data["id"]

        # Cambio a IN_PROGRESS por el técnico asignado
        self.authenticate("ws_tech_a1")
        status_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/status/",
            {
                "status": WorkshopOrder.Status.IN_PROGRESS,
                "notes": "Iniciando diagnóstico de placa base.",
            },
            format="json",
        )
        self.assertEqual(status_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(status_resp.data["status"], WorkshopOrder.Status.IN_PROGRESS)
        self.assertEqual(len(status_resp.data["status_history"]), 1)
        history_entry = status_resp.data["status_history"][0]
        self.assertEqual(history_entry["from_status"], WorkshopOrder.Status.NEW)
        self.assertEqual(history_entry["to_status"], WorkshopOrder.Status.IN_PROGRESS)
        self.assertEqual(str(history_entry["changed_by"]), str(self.tech_a1.id))
        self.assertEqual(history_entry["notes"], "Iniciando diagnóstico de placa base.")

        # Intento repetido al mismo estado falla con 400
        dup_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/status/",
            {"status": WorkshopOrder.Status.IN_PROGRESS, "notes": "Duplicado"},
            format="json",
        )
        self.assertEqual(dup_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            WorkshopStatusHistory.objects.filter(order_id=order_id).count(), 1
        )

        # Transición a DELIVERED con firma y nombre de recepción
        deliver_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/status/",
            {
                "status": WorkshopOrder.Status.DELIVERED,
                "notes": "Equipo entregado funcionando al 100%.",
                "delivered_to_name": "Ana Gómez",
                "delivery_signature": make_base64_png(),
            },
            format="json",
        )
        self.assertEqual(deliver_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(deliver_resp.data["status"], WorkshopOrder.Status.DELIVERED)
        self.assertEqual(deliver_resp.data["delivered_to_name"], "Ana Gómez")
        self.assertIsNotNone(deliver_resp.data["delivered_at"])
        self.assertTrue(bool(deliver_resp.data["delivery_signature"]))
        self.assertEqual(
            WorkshopStatusHistory.objects.filter(order_id=order_id).count(), 2
        )

    def test_items_crud_recalculates_total_amount(self):
        self.authenticate("ws_admin_a")
        order_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(intake_signature=None),
            format="json",
        )
        order_id = order_resp.data["id"]

        # POST ítem 1: 2 x 450.50 = 901.00
        item1_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/items/",
            {
                "description": "Memoria RAM 16GB DDR4",
                "quantity": "2.00",
                "unit_price": "450.50",
            },
            format="json",
        )
        self.assertEqual(item1_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(item1_resp.data["subtotal"]), Decimal("901.00"))
        item1_id = item1_resp.data["id"]

        order = WorkshopOrder.objects.get(pk=order_id)
        self.assertEqual(order.total_amount, Decimal("901.00"))

        # POST ítem 2: 1 x 350.00 = 350.00 -> Total 1251.00
        item2_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/items/",
            {
                "description": "Mano de obra mantenimiento preventivo",
                "quantity": "1",
                "unit_price": "350.00",
            },
            format="json",
        )
        self.assertEqual(item2_resp.status_code, status.HTTP_201_CREATED)
        item2_id = item2_resp.data["id"]
        order.refresh_from_db()
        self.assertEqual(order.total_amount, Decimal("1251.00"))

        # PATCH ítem 1 vía URL con item_id: quantity 3 x 450.50 = 1351.50 -> Total 1701.50
        patch1_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/items/{item1_id}/",
            {"quantity": "3"},
            format="json",
        )
        self.assertEqual(patch1_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(patch1_resp.data["subtotal"]), Decimal("1351.50"))
        order.refresh_from_db()
        self.assertEqual(order.total_amount, Decimal("1701.50"))

        # PATCH ítem 2 vía /items/ pasando id en el body: unit_price 500.00 -> Total 1851.50
        patch2_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/items/",
            {"id": item2_id, "unit_price": "500.00"},
            format="json",
        )
        self.assertEqual(patch2_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(patch2_resp.data["subtotal"]), Decimal("500.00"))
        order.refresh_from_db()
        self.assertEqual(order.total_amount, Decimal("1851.50"))

        # DELETE ítem 1 vía URL con item_id -> Total 500.00
        del1_resp = self.client.delete(
            f"/api/workshop/orders/{order_id}/items/{item1_id}/"
        )
        self.assertEqual(del1_resp.status_code, status.HTTP_204_NO_CONTENT)
        order.refresh_from_db()
        self.assertEqual(order.total_amount, Decimal("500.00"))

        # DELETE ítem 2 vía /items/ pasando id en body -> Total 0.00
        del2_resp = self.client.delete(
            f"/api/workshop/orders/{order_id}/items/",
            {"id": item2_id},
            format="json",
        )
        self.assertEqual(del2_resp.status_code, status.HTTP_204_NO_CONTENT)
        order.refresh_from_db()
        self.assertEqual(order.total_amount, Decimal("0.00"))

        # Validación de cantidad / precio inválido
        bad_item_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/items/",
            {"description": "Inválido", "quantity": "0", "unit_price": "-10.00"},
            format="json",
        )
        self.assertEqual(bad_item_resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_photos_upload_delete_and_cover_photo_in_kanban_list(self):
        self.authenticate("ws_admin_a")
        order_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(intake_signature=None),
            format="json",
        )
        order_id = order_resp.data["id"]

        # Sin fotos INTAKE -> cover_photo es None
        list_resp = self.client.get("/api/workshop/orders/")
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertIsNone(list_resp.data["results"][0]["cover_photo"])

        # Subir primero una foto DIAGNOSIS -> cover_photo sigue siendo None
        diag_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/photos/",
            {
                "image": make_test_image("diag.png"),
                "photo_type": WorkshopOrderPhoto.PhotoType.DIAGNOSIS,
                "caption": "Placa abierta",
            },
            format="multipart",
        )
        self.assertEqual(diag_resp.status_code, status.HTTP_201_CREATED)
        list_resp = self.client.get("/api/workshop/orders/")
        self.assertIsNone(list_resp.data["results"][0]["cover_photo"])

        # Subir dos fotos INTAKE -> cover_photo debe ser la primera INTAKE
        intake1_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/photos/",
            {
                "image": make_test_image("intake1.png"),
                "photo_type": WorkshopOrderPhoto.PhotoType.INTAKE,
                "caption": "Vista frontal recepción",
            },
            format="multipart",
        )
        self.assertEqual(intake1_resp.status_code, status.HTTP_201_CREATED)
        intake1_id = intake1_resp.data["id"]

        intake2_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/photos/",
            {
                "image": make_test_image("intake2.png"),
                "photo_type": WorkshopOrderPhoto.PhotoType.INTAKE,
                "caption": "Vista trasera recepción",
            },
            format="multipart",
        )
        self.assertEqual(intake2_resp.status_code, status.HTTP_201_CREATED)
        intake2_id = intake2_resp.data["id"]

        list_resp = self.client.get("/api/workshop/orders/")
        cover_url = list_resp.data["results"][0]["cover_photo"]
        self.assertIsNotNone(cover_url)
        self.assertIn(intake1_id, cover_url)

        # Al eliminar la primera INTAKE, cover_photo pasa a la segunda INTAKE
        del_photo_resp = self.client.delete(
            f"/api/workshop/orders/{order_id}/photos/{intake1_id}/"
        )
        self.assertEqual(del_photo_resp.status_code, status.HTTP_204_NO_CONTENT)

        list_resp = self.client.get("/api/workshop/orders/")
        cover_url_2 = list_resp.data["results"][0]["cover_photo"]
        self.assertIsNotNone(cover_url_2)
        self.assertIn(intake2_id, cover_url_2)

        # Eliminar la segunda foto vía /photos/ pasando id en body
        del_photo2_resp = self.client.delete(
            f"/api/workshop/orders/{order_id}/photos/",
            {"id": intake2_id},
            format="json",
        )
        self.assertEqual(del_photo2_resp.status_code, status.HTTP_204_NO_CONTENT)
        list_resp = self.client.get("/api/workshop/orders/")
        self.assertIsNone(list_resp.data["results"][0]["cover_photo"])

    def test_filters_and_search_on_orders_list(self):
        self.authenticate("ws_admin_a")
        o1 = WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a1,
            status=WorkshopOrder.Status.NEW,
            is_urgent=True,
            device_model="Lenovo ThinkPad X1",
            serial_number="SN-LEN-001",
            reported_fault="Pantalla parpadea",
            created_by=self.admin_a,
        )
        o2 = WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a2,
            assigned_technician=self.tech_a2,
            status=WorkshopOrder.Status.IN_PROGRESS,
            is_urgent=False,
            device_model="Asus ZenBook 14",
            serial_number="SN-ASU-777",
            reported_fault="Batería hinchada",
            created_by=self.admin_a,
        )
        o3 = WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=None,
            status=WorkshopOrder.Status.READY_FOR_DELIVERY,
            is_urgent=False,
            device_model="iMac 24",
            serial_number="SN-MAC-555",
            reported_fault="Actualización SSD",
            created_by=self.admin_a,
        )

        # Filtro por status
        r = self.client.get("/api/workshop/orders/?status=IN_PROGRESS")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o2.id))

        # Filtro por assigned_technician UUID
        r = self.client.get(f"/api/workshop/orders/?assigned_technician={self.tech_a1.id}")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o1.id))

        # Filtro por assigned_technician=unassigned
        r = self.client.get("/api/workshop/orders/?assigned_technician=unassigned")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o3.id))

        # Filtro por is_urgent
        r = self.client.get("/api/workshop/orders/?is_urgent=true")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o1.id))

        # Búsqueda por order_number
        r = self.client.get(f"/api/workshop/orders/?search={o2.order_number}")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o2.id))

        # Búsqueda por client__name
        r = self.client.get("/api/workshop/orders/?search=Logística")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o2.id))

        # Búsqueda por device_model
        r = self.client.get("/api/workshop/orders/?search=ThinkPad")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o1.id))

        # Búsqueda por serial_number
        r = self.client.get("/api/workshop/orders/?search=SN-MAC-555")
        self.assertEqual(r.data["count"], 1)
        self.assertEqual(r.data["results"][0]["id"], str(o3.id))

    def test_permissions_roles_and_multi_tenant_isolation(self):
        # 1. Sin autenticación -> 401
        unauth = self.client.get("/api/workshop/orders/")
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. Usuario sin organización -> 403
        self.authenticate("ws_orphan")
        orphan_resp = self.client.get("/api/workshop/orders/")
        self.assertEqual(orphan_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Creamos orden en Org A asignada a tech_a1 (creada por admin_a)
        order_a = WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a1,
            device_model="MacBook Air M2",
            serial_number="SN-MBA-100",
            reported_fault="Teclado no responde",
            created_by=self.admin_a,
        )

        # 3. Otro tenant (Org B) no ve ni puede acceder a órdenes de Org A
        self.authenticate("ws_admin_b")
        list_b = self.client.get("/api/workshop/orders/")
        self.assertEqual(list_b.status_code, status.HTTP_200_OK)
        self.assertEqual(list_b.data["count"], 0)

        detail_b = self.client.get(f"/api/workshop/orders/{order_a.id}/")
        self.assertEqual(detail_b.status_code, status.HTTP_404_NOT_FOUND)

        status_b = self.client.patch(
            f"/api/workshop/orders/{order_a.id}/status/",
            {"status": WorkshopOrder.Status.IN_PROGRESS},
            format="json",
        )
        self.assertEqual(status_b.status_code, status.HTTP_404_NOT_FOUND)

        item_b = self.client.post(
            f"/api/workshop/orders/{order_a.id}/items/",
            {"description": "Intruso", "quantity": "1", "unit_price": "100"},
            format="json",
        )
        self.assertEqual(item_b.status_code, status.HTTP_404_NOT_FOUND)

        # Org B tampoco puede crear orden con cliente de Org A
        cross_client = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(
                client=str(self.client_a1.id),
                assigned_technician=None,
                intake_signature=None,
            ),
            format="json",
        )
        self.assertEqual(cross_client.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Técnico ajeno (tech_a2) puede ver la orden en su org, pero NO modificarla ni eliminarla
        self.authenticate("ws_tech_a2")
        get_a2 = self.client.get(f"/api/workshop/orders/{order_a.id}/")
        self.assertEqual(get_a2.status_code, status.HTTP_200_OK)

        patch_a2 = self.client.patch(
            f"/api/workshop/orders/{order_a.id}/",
            {"general_notes": "Intento no autorizado"},
            format="json",
        )
        self.assertEqual(patch_a2.status_code, status.HTTP_403_FORBIDDEN)

        status_a2 = self.client.patch(
            f"/api/workshop/orders/{order_a.id}/status/",
            {"status": WorkshopOrder.Status.IN_PROGRESS},
            format="json",
        )
        self.assertEqual(status_a2.status_code, status.HTTP_403_FORBIDDEN)

        item_a2 = self.client.post(
            f"/api/workshop/orders/{order_a.id}/items/",
            {"description": "Pieza no autorizada", "quantity": "1", "unit_price": "50"},
            format="json",
        )
        self.assertEqual(item_a2.status_code, status.HTTP_403_FORBIDDEN)

        # 5. Técnico asignado (tech_a1) sí puede editar, cambiar estado y agregar/eliminar ítems,
        #    pero NO puede eliminar la orden completa (DELETE -> 403)
        self.authenticate("ws_tech_a1")
        patch_a1 = self.client.patch(
            f"/api/workshop/orders/{order_a.id}/",
            {"general_notes": "Se requiere reemplazo de teclado"},
            format="json",
        )
        self.assertEqual(patch_a1.status_code, status.HTTP_200_OK)

        item_a1 = self.client.post(
            f"/api/workshop/orders/{order_a.id}/items/",
            {"description": "Teclado original", "quantity": "1", "unit_price": "1200.00"},
            format="json",
        )
        self.assertEqual(item_a1.status_code, status.HTTP_201_CREATED)
        item_a1_id = item_a1.data["id"]

        # tech_a1 sí puede eliminar un ítem de su propia orden
        del_item_a1 = self.client.delete(
            f"/api/workshop/orders/{order_a.id}/items/{item_a1_id}/"
        )
        self.assertEqual(del_item_a1.status_code, status.HTTP_204_NO_CONTENT)

        # tech_a1 NO puede eliminar la orden de taller
        del_order_a1 = self.client.delete(f"/api/workshop/orders/{order_a.id}/")
        self.assertEqual(del_order_a1.status_code, status.HTTP_403_FORBIDDEN)

        # 6. ADMIN sí puede eliminar la orden de taller
        self.authenticate("ws_admin_a")
        del_order_admin = self.client.delete(f"/api/workshop/orders/{order_a.id}/")
        self.assertEqual(del_order_admin.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(WorkshopOrder.objects.filter(pk=order_a.id).exists())

    def test_code128_barcode_svg_generation(self):
        codes = encode_code128b_codes("TRX-A1001")
        # Start B (104), 9 chars, checksum, Stop (106)
        self.assertEqual(codes[0], 104)
        self.assertEqual(codes[-1], 106)
        self.assertEqual(len(codes), 12)

        svg = generate_code128_svg("TRX-A1001")
        self.assertTrue(svg.startswith("<svg "))
        self.assertIn("</svg>", svg)
        self.assertIn("<rect ", svg)
        self.assertIn("TRX-A1001", svg)

        data_uri = generate_code128_data_uri("TRX-A1001")
        self.assertTrue(data_uri.startswith("data:image/svg+xml;base64,"))

        with self.assertRaises(ValueError):
            encode_code128b_codes("   ")

    def test_order_pdf_endpoint_renders_valid_pdf_and_enforces_permissions(self):
        self.authenticate("ws_admin_a")
        self.client_a1.contact_email = "ana.gomez@corporativonorte.gt"
        self.client_a1.save(update_fields=["contact_email"])

        create_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(is_urgent=True),
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        order_id = create_resp.data["id"]
        order_number = create_resp.data["order_number"]

        # Agregar ítems de trabajos / piezas de repuesto
        self.client.post(
            f"/api/workshop/orders/{order_id}/items/",
            {
                "description": "Diagnóstico electrónico en tarjeta madre",
                "quantity": "1",
                "unit_price": "390.00",
            },
            format="json",
        )
        self.client.post(
            f"/api/workshop/orders/{order_id}/items/",
            {
                "description": "SSD NVMe 512GB Kingston",
                "quantity": "1",
                "unit_price": "450.00",
            },
            format="json",
        )

        # Marcar como entregada con firma de entrega
        deliver_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/status/",
            {
                "status": WorkshopOrder.Status.DELIVERED,
                "notes": "Entrega satisfactoria al cliente.",
                "delivered_to_name": "Ana Gómez",
                "delivery_signature": make_base64_png(color=(0, 80, 140)),
            },
            format="json",
        )
        self.assertEqual(deliver_resp.status_code, status.HTTP_200_OK)

        # GET /api/workshop/orders/{id}/pdf/ (inline por defecto)
        pdf_resp = self.client.get(f"/api/workshop/orders/{order_id}/pdf/")
        self.assertEqual(pdf_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_resp["Content-Type"], "application/pdf")
        self.assertIn(
            f'inline; filename="orden_taller_{order_number}.pdf"',
            pdf_resp["Content-Disposition"],
        )
        self.assertTrue(pdf_resp.content.startswith(b"%PDF"))
        self.assertGreater(len(pdf_resp.content), 1500)

        # GET /api/workshop/orders/{id}/pdf/?download=1 -> attachment
        dl_resp = self.client.get(f"/api/workshop/orders/{order_id}/pdf/?download=1")
        self.assertEqual(dl_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(dl_resp["Content-Type"], "application/pdf")
        self.assertIn(
            f'attachment; filename="orden_taller_{order_number}.pdf"',
            dl_resp["Content-Disposition"],
        )

        # Técnico de la misma organización puede visualizar/imprimir la boleta
        self.authenticate("ws_tech_a2")
        tech_pdf = self.client.get(f"/api/workshop/orders/{order_id}/pdf/")
        self.assertEqual(tech_pdf.status_code, status.HTTP_200_OK)
        self.assertEqual(tech_pdf["Content-Type"], "application/pdf")

        # Otra organización recibe 404 (aislamiento multi-tenant)
        self.authenticate("ws_admin_b")
        other_org_pdf = self.client.get(f"/api/workshop/orders/{order_id}/pdf/")
        self.assertEqual(other_org_pdf.status_code, status.HTTP_404_NOT_FOUND)

        # Sin autenticación recibe 401
        self.client.credentials()
        unauth_pdf = self.client.get(f"/api/workshop/orders/{order_id}/pdf/")
        self.assertEqual(unauth_pdf.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_technical_diagnosis_and_resolution_notes_crud_and_pdf(self):
        self.authenticate("ws_admin_a")

        # 1. Al crear sin diagnóstico ni resolución, ambos inician vacíos ("")
        create_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(intake_signature=None),
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        order_id = create_resp.data["id"]
        self.assertEqual(create_resp.data["technical_diagnosis"], "")
        self.assertEqual(create_resp.data["resolution_notes"], "")

        # Verificar que el HTML de la boleta omite el bloque cuando ambos están vacíos
        order = WorkshopOrder.objects.get(pk=order_id)
        empty_html = render_to_string(
            "workshop/workshop_order_pdf.html",
            {
                "order": order,
                "org": order.organization,
                "client": order.client,
                "company": {"name": "Taller Test", "currency_symbol": "Q"},
                "terms": {"title": "Términos", "clauses": []},
                "technician_name": "Carlos Tecnico",
                "created_at_local": order.created_at,
                "delivered_at_local": None,
                "items": [],
                "total_display": "0.00",
                "technical_diagnosis": "",
                "resolution_notes": "",
                "barcode_uri": "",
            },
        )
        self.assertNotIn("Diagnóstico Técnico y Resolución", empty_html)

        # 2. El técnico asignado puede guardar diagnóstico y resolución vía PATCH
        self.authenticate("ws_tech_a1")
        patch_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/",
            {
                "technical_diagnosis": "Cortocircuito en MOSFET de entrada de 19V y batería degradada al 32%.",
                "resolution_notes": "Se reemplazó MOSFET de alimentación, se limpió placa y se validó carga estable.",
            },
            format="json",
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            patch_resp.data["technical_diagnosis"],
            "Cortocircuito en MOSFET de entrada de 19V y batería degradada al 32%.",
        )
        self.assertEqual(
            patch_resp.data["resolution_notes"],
            "Se reemplazó MOSFET de alimentación, se limpió placa y se validó carga estable.",
        )

        # Verificar persistencia en base de datos y lectura GET detalle
        order.refresh_from_db()
        self.assertIn("MOSFET", order.technical_diagnosis)
        self.assertIn("carga estable", order.resolution_notes)

        detail_resp = self.client.get(f"/api/workshop/orders/{order_id}/")
        self.assertEqual(detail_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_resp.data["technical_diagnosis"], order.technical_diagnosis)
        self.assertEqual(detail_resp.data["resolution_notes"], order.resolution_notes)

        # 3. Otro técnico no asignado NO puede modificar diagnóstico ni resolución (403)
        self.authenticate("ws_tech_a2")
        forbidden_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/",
            {"technical_diagnosis": "Edición no autorizada"},
            format="json",
        )
        self.assertEqual(forbidden_resp.status_code, status.HTTP_403_FORBIDDEN)

        # 4. Admin puede actualizar ambos campos y crear orden con valores iniciales
        self.authenticate("ws_admin_a")
        admin_patch = self.client.patch(
            f"/api/workshop/orders/{order_id}/",
            {
                "resolution_notes": "Reemplazo de MOSFET, pasta térmica nueva y prueba de estrés de 2 horas sin fallos.",
            },
            format="json",
        )
        self.assertEqual(admin_patch.status_code, status.HTTP_200_OK)
        self.assertIn("prueba de estrés", admin_patch.data["resolution_notes"])
        # technical_diagnosis se mantiene intacto tras PATCH parcial
        self.assertIn("MOSFET", admin_patch.data["technical_diagnosis"])

        # 5. El HTML y el PDF incluyen el bloque técnico/resolución cuando hay contenido
        order.refresh_from_db()
        filled_html = render_to_string(
            "workshop/workshop_order_pdf.html",
            {
                "order": order,
                "org": order.organization,
                "client": order.client,
                "company": {"name": "Taller Test", "currency_symbol": "Q"},
                "terms": {"title": "Términos", "clauses": []},
                "technician_name": "Carlos Tecnico",
                "created_at_local": order.created_at,
                "delivered_at_local": None,
                "items": [],
                "total_display": "0.00",
                "technical_diagnosis": order.technical_diagnosis.strip(),
                "resolution_notes": order.resolution_notes.strip(),
                "barcode_uri": "",
            },
        )
        self.assertIn("Diagnóstico Técnico y Resolución", filled_html)
        self.assertIn("Cortocircuito en MOSFET", filled_html)
        self.assertIn("prueba de estrés", filled_html)

        pdf_resp = self.client.get(f"/api/workshop/orders/{order_id}/pdf/")
        self.assertEqual(pdf_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_resp["Content-Type"], "application/pdf")
        self.assertTrue(pdf_resp.content.startswith(b"%PDF"))

    def test_reception_role_workshop_permissions_matrix(self):
        reception_a = User.objects.create_user(
            username="ws_reception_a",
            password="password123",
            first_name="Sofía",
            last_name="Recepción",
            organization=self.org_a,
            role=User.Role.RECEPTION,
        )

        # Orden creada por ADMIN y asignada a tech_a1 (orden ajena para RECEPTION)
        foreign_order = WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a1,
            created_by=self.admin_a,
            device_model="ThinkPad T14 Gen 3",
            reported_fault="No carga la batería",
        )
        # Orden de otra organización (debe permanecer aislada)
        other_org_order = WorkshopOrder.objects.create(
            organization=self.org_b,
            client=self.client_b,
            created_by=self.admin_b,
            device_model="HP ProBook 450",
            reported_fault="Pantalla rota",
        )

        self.authenticate("ws_reception_a")

        # 1. Listar órdenes: ve solo su organización
        list_resp = self.client.get("/api/workshop/orders/")
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        listed_ids = {o["id"] for o in list_resp.data["results"]}
        self.assertIn(str(foreign_order.id), listed_ids)
        self.assertNotIn(str(other_org_order.id), listed_ids)

        # Aislamiento multi-tenant
        self.assertEqual(
            self.client.get(f"/api/workshop/orders/{other_org_order.id}/").status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # 2. Crear nueva orden asignando un técnico válido (201)
        create_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(assigned_technician=str(self.tech_a1.id)),
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        own_order_id = create_resp.data["id"]

        # No puede asignar un usuario RECEPTION como técnico reparador (400)
        bad_assign_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(assigned_technician=str(reception_a.id)),
            format="json",
        )
        self.assertEqual(bad_assign_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Editar orden ajena (asignada a tech_a1 y creada por admin_a) y reasignar a tech_a2
        patch_resp = self.client.patch(
            f"/api/workshop/orders/{foreign_order.id}/",
            {
                "assigned_technician": str(self.tech_a2.id),
                "is_urgent": True,
                "general_notes": "Cliente pidió entrega prioritaria en mostrador.",
            },
            format="json",
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(str(patch_resp.data["assigned_technician"]), str(self.tech_a2.id))
        self.assertTrue(patch_resp.data["is_urgent"])

        # 4. Gestionar ítems (POST, PATCH, DELETE) en orden ajena
        item_create = self.client.post(
            f"/api/workshop/orders/{foreign_order.id}/items/",
            {
                "description": "Cambio de cargador USB-C",
                "quantity": "1.00",
                "unit_price": "350.00",
            },
            format="json",
        )
        self.assertEqual(item_create.status_code, status.HTTP_201_CREATED)
        item_id = item_create.data["id"]

        item_patch = self.client.patch(
            f"/api/workshop/orders/{foreign_order.id}/items/{item_id}/",
            {"unit_price": "400.00"},
            format="json",
        )
        self.assertEqual(item_patch.status_code, status.HTTP_200_OK)

        item_delete = self.client.delete(
            f"/api/workshop/orders/{foreign_order.id}/items/{item_id}/"
        )
        self.assertEqual(item_delete.status_code, status.HTTP_204_NO_CONTENT)

        # 5. Subir y borrar fotos en orden ajena
        photo_create = self.client.post(
            f"/api/workshop/orders/{foreign_order.id}/photos/",
            {
                "image": make_test_image("recepcion_foto.png"),
                "photo_type": WorkshopOrderPhoto.PhotoType.INTAKE,
                "caption": "Ingreso en mostrador",
            },
            format="multipart",
        )
        self.assertEqual(photo_create.status_code, status.HTTP_201_CREATED)
        photo_id = photo_create.data["id"]

        photo_delete = self.client.delete(
            f"/api/workshop/orders/{foreign_order.id}/photos/{photo_id}/"
        )
        self.assertEqual(photo_delete.status_code, status.HTTP_204_NO_CONTENT)

        # 6. Cambiar estado y entregar con firma
        status_resp = self.client.patch(
            f"/api/workshop/orders/{foreign_order.id}/status/",
            {
                "status": WorkshopOrder.Status.DELIVERED,
                "delivered_to_name": "Ana Gómez",
                "delivery_signature": make_base64_png(),
                "notes": "Entregado y cobrado en recepción.",
            },
            format="json",
        )
        self.assertEqual(status_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(status_resp.data["status"], WorkshopOrder.Status.DELIVERED)

        # 7. Descargar boleta PDF
        pdf_resp = self.client.get(f"/api/workshop/orders/{foreign_order.id}/pdf/")
        self.assertEqual(pdf_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_resp["Content-Type"], "application/pdf")
        self.assertTrue(pdf_resp.content.startswith(b"%PDF"))

        # 8. DELETE de órdenes de taller está prohibido para RECEPTION (403 Forbidden)
        del_foreign = self.client.delete(f"/api/workshop/orders/{foreign_order.id}/")
        self.assertEqual(del_foreign.status_code, status.HTTP_403_FORBIDDEN)

        del_own = self.client.delete(f"/api/workshop/orders/{own_order_id}/")
        self.assertEqual(del_own.status_code, status.HTTP_403_FORBIDDEN)

        # Verificar que ambas órdenes siguen existiendo
        self.assertTrue(WorkshopOrder.objects.filter(pk=foreign_order.id).exists())
        self.assertTrue(WorkshopOrder.objects.filter(pk=own_order_id).exists())

    def test_workshop_orders_summary_endpoint_by_role_and_tenant(self):
        # 1. Sin autenticación -> 401
        unauth = self.client.get("/api/workshop/orders/summary/")
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. Usuario sin organización -> 403
        self.authenticate("ws_orphan")
        orphan = self.client.get("/api/workshop/orders/summary/")
        self.assertEqual(orphan.status_code, status.HTTP_403_FORBIDDEN)

        reception_a = User.objects.create_user(
            username="ws_reception_summary",
            password="password123",
            first_name="Clara",
            last_name="Mostrador",
            organization=self.org_a,
            role=User.Role.RECEPTION,
        )

        now_local = timezone.localtime(timezone.now())
        current_month_start = now_local.replace(
            day=1, hour=0, minute=0, second=0, microsecond=0
        )
        previous_month_dt = current_month_start - timedelta(days=5)

        # Org A — Órdenes activas (4 en total: 1 NEW, 1 IN_PROGRESS, 1 PENDING_APPROVAL, 1 READY_FOR_DELIVERY)
        # tech_a1 tiene: NEW (urgente, Q 150.00), READY_FOR_DELIVERY (no urgente, Q 425.50), DELIVERED mes actual (Q 800.00), DELIVERED mes anterior (Q 999.00)
        # tech_a2 tiene: IN_PROGRESS (urgente, Q 300.00), CANCELLED (urgente, Q 500.00 - no debe contar como activa ni urgente)
        # sin asignar: PENDING_APPROVAL (no urgente, Q 200.00), DELIVERED mes actual (urgente, Q 450.25 - no debe contar como urgente activa)
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a1,
            status=WorkshopOrder.Status.NEW,
            is_urgent=True,
            device_model="Dell Latitude 7420",
            reported_fault="No enciende",
            total_amount=Decimal("150.00"),
            created_by=self.admin_a,
        )
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a2,
            status=WorkshopOrder.Status.IN_PROGRESS,
            is_urgent=True,
            device_model="MacBook Pro M2",
            reported_fault="Pantalla sin imagen",
            total_amount=Decimal("300.00"),
            created_by=self.admin_a,
        )
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a2,
            assigned_technician=None,
            status=WorkshopOrder.Status.PENDING_APPROVAL,
            is_urgent=False,
            device_model="HP EliteBook 840",
            reported_fault="Cotización teclado",
            total_amount=Decimal("200.00"),
            created_by=reception_a,
        )
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a1,
            status=WorkshopOrder.Status.READY_FOR_DELIVERY,
            is_urgent=False,
            device_model="Lenovo ThinkPad T14",
            reported_fault="Cambio de SSD",
            total_amount=Decimal("425.50"),
            created_by=self.admin_a,
        )
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a1,
            status=WorkshopOrder.Status.DELIVERED,
            is_urgent=False,
            device_model="Asus VivoBook 15",
            reported_fault="Mantenimiento general",
            total_amount=Decimal("800.00"),
            delivered_at=now_local,
            created_by=self.admin_a,
        )
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a2,
            assigned_technician=None,
            status=WorkshopOrder.Status.DELIVERED,
            is_urgent=True,
            device_model="iMac 24",
            reported_fault="Fuente de poder",
            total_amount=Decimal("450.25"),
            delivered_at=now_local,
            created_by=reception_a,
        )
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            assigned_technician=self.tech_a1,
            status=WorkshopOrder.Status.DELIVERED,
            is_urgent=True,
            device_model="Dell XPS 13",
            reported_fault="Entregado mes pasado",
            total_amount=Decimal("999.00"),
            delivered_at=previous_month_dt,
            created_by=self.admin_a,
        )
        WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a2,
            assigned_technician=self.tech_a2,
            status=WorkshopOrder.Status.CANCELLED,
            is_urgent=True,
            device_model="Acer Nitro 5",
            reported_fault="Cliente rechazó cotización",
            total_amount=Decimal("500.00"),
            created_by=self.admin_a,
        )

        # Org B — Orden aislada en otro tenant
        WorkshopOrder.objects.create(
            organization=self.org_b,
            client=self.client_b,
            assigned_technician=None,
            status=WorkshopOrder.Status.NEW,
            is_urgent=True,
            device_model="ThinkPad X1 Carbon",
            reported_fault="Aislamiento tenant B",
            total_amount=Decimal("1200.00"),
            created_by=self.admin_b,
        )

        # 3. ADMIN en Org A ve el resumen consolidado de toda su organización
        self.authenticate("ws_admin_a")
        admin_resp = self.client.get("/api/workshop/orders/summary/")
        self.assertEqual(admin_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            admin_resp.data,
            {
                "active_count": 4,
                "new_count": 1,
                "in_progress_count": 1,
                "pending_approval_count": 1,
                "ready_for_delivery_count": 1,
                "urgent_active_count": 2,
                "delivered_this_month_count": 2,
                "active_total_amount": "1075.50",
                "delivered_this_month_amount": "1250.25",
            },
        )

        # 4. RECEPTION en Org A ve el mismo resumen organizacional
        self.authenticate("ws_reception_summary")
        reception_resp = self.client.get("/api/workshop/orders/summary/")
        self.assertEqual(reception_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(reception_resp.data, admin_resp.data)

        # 5. TECHNICIAN (tech_a1) ve únicamente sus órdenes asignadas
        self.authenticate("ws_tech_a1")
        tech1_resp = self.client.get("/api/workshop/orders/summary/")
        self.assertEqual(tech1_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            tech1_resp.data,
            {
                "active_count": 2,
                "new_count": 1,
                "in_progress_count": 0,
                "pending_approval_count": 0,
                "ready_for_delivery_count": 1,
                "urgent_active_count": 1,
                "delivered_this_month_count": 1,
                "active_total_amount": "575.50",
                "delivered_this_month_amount": "800.00",
            },
        )

        # 6. TECHNICIAN (tech_a2) ve únicamente sus órdenes asignadas (sin contar CANCELLED)
        self.authenticate("ws_tech_a2")
        tech2_resp = self.client.get("/api/workshop/orders/summary/")
        self.assertEqual(tech2_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            tech2_resp.data,
            {
                "active_count": 1,
                "new_count": 0,
                "in_progress_count": 1,
                "pending_approval_count": 0,
                "ready_for_delivery_count": 0,
                "urgent_active_count": 1,
                "delivered_this_month_count": 0,
                "active_total_amount": "300.00",
                "delivered_this_month_amount": "0.00",
            },
        )

        # 7. Aislamiento multi-tenant: ADMIN de Org B solo ve su propia orden
        self.authenticate("ws_admin_b")
        org_b_resp = self.client.get("/api/workshop/orders/summary/")
        self.assertEqual(org_b_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            org_b_resp.data,
            {
                "active_count": 1,
                "new_count": 1,
                "in_progress_count": 0,
                "pending_approval_count": 0,
                "ready_for_delivery_count": 0,
                "urgent_active_count": 1,
                "delivered_this_month_count": 0,
                "active_total_amount": "1200.00",
                "delivered_this_month_amount": "0.00",
            },
        )

    def test_phase1_state_machine_locks_reopen_and_read_only_fields(self):
        """CRIT-01: Máquina de estados, bloqueo 409 en DELIVERED/CANCELLED y reapertura controlada solo ADMIN."""
        self.authenticate("ws_admin_a")
        order_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(intake_signature=make_base64_png()),
            format="json",
        )
        self.assertEqual(order_resp.status_code, status.HTTP_201_CREATED)
        order_id = order_resp.data["id"]

        # PATCH directo no puede alterar status, delivered_at ni delivery_signature
        bypass_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/",
            {
                "status": WorkshopOrder.Status.DELIVERED,
                "delivered_to_name": "Bypass",
                "general_notes": "Nota válida",
            },
            format="json",
        )
        self.assertEqual(bypass_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(bypass_resp.data["status"], WorkshopOrder.Status.NEW)
        self.assertEqual(bypass_resp.data["delivered_to_name"], "")

        # Agregar un ítem y una foto antes de entregar
        item_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/items/",
            {"description": "Limpieza", "quantity": "1", "unit_price": "100.00"},
            format="json",
        )
        item_id = item_resp.data["id"]
        photo_resp = self.client.post(
            f"/api/workshop/orders/{order_id}/photos/",
            {
                "image": make_test_image("before_deliver.png"),
                "photo_type": WorkshopOrderPhoto.PhotoType.INTAKE,
            },
            format="multipart",
        )
        photo_id = photo_resp.data["id"]

        # Entregar vía /status/
        deliver_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/status/",
            {
                "status": WorkshopOrder.Status.DELIVERED,
                "delivered_to_name": "Ana Gómez",
                "delivery_signature": make_base64_png(),
                "notes": "Entregado al cliente.",
            },
            format="json",
        )
        self.assertEqual(deliver_resp.status_code, status.HTTP_200_OK)

        # Mutaciones bloqueadas con 409 Conflict en DELIVERED
        self.assertEqual(
            self.client.patch(
                f"/api/workshop/orders/{order_id}/",
                {"general_notes": "Alteración post-entrega"},
                format="json",
            ).status_code,
            status.HTTP_409_CONFLICT,
        )
        self.assertEqual(
            self.client.post(
                f"/api/workshop/orders/{order_id}/items/",
                {"description": "Extra", "quantity": "1", "unit_price": "50.00"},
                format="json",
            ).status_code,
            status.HTTP_409_CONFLICT,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/workshop/orders/{order_id}/items/{item_id}/",
                {"unit_price": "999.00"},
                format="json",
            ).status_code,
            status.HTTP_409_CONFLICT,
        )
        self.assertEqual(
            self.client.delete(
                f"/api/workshop/orders/{order_id}/items/{item_id}/"
            ).status_code,
            status.HTTP_409_CONFLICT,
        )
        self.assertEqual(
            self.client.post(
                f"/api/workshop/orders/{order_id}/photos/",
                {
                    "image": make_test_image("after_deliver.png"),
                    "photo_type": WorkshopOrderPhoto.PhotoType.DELIVERY,
                },
                format="multipart",
            ).status_code,
            status.HTTP_409_CONFLICT,
        )
        self.assertEqual(
            self.client.delete(
                f"/api/workshop/orders/{order_id}/photos/{photo_id}/"
            ).status_code,
            status.HTTP_409_CONFLICT,
        )

        # Transición directa DELIVERED -> CANCELLED prohibida (409)
        self.assertEqual(
            self.client.patch(
                f"/api/workshop/orders/{order_id}/status/",
                {"status": WorkshopOrder.Status.CANCELLED, "notes": "Intento"},
                format="json",
            ).status_code,
            status.HTTP_409_CONFLICT,
        )

        # Técnico no puede reabrir DELIVERED -> 403
        self.authenticate("ws_tech_a1")
        self.assertEqual(
            self.client.patch(
                f"/api/workshop/orders/{order_id}/status/",
                {"status": WorkshopOrder.Status.IN_PROGRESS, "notes": "Garantía"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # ADMIN sin notas -> 400; con notas -> 200 y limpia entrega/firma previa
        self.authenticate("ws_admin_a")
        self.assertEqual(
            self.client.patch(
                f"/api/workshop/orders/{order_id}/status/",
                {"status": WorkshopOrder.Status.IN_PROGRESS, "notes": "   "},
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        reopen_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/status/",
            {
                "status": WorkshopOrder.Status.IN_PROGRESS,
                "notes": "Reingreso por garantía de teclado.",
            },
            format="json",
        )
        self.assertEqual(reopen_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(reopen_resp.data["status"], WorkshopOrder.Status.IN_PROGRESS)
        self.assertIsNone(reopen_resp.data["delivered_at"])
        self.assertEqual(reopen_resp.data["delivered_to_name"], "")
        self.assertIsNone(reopen_resp.data["delivery_signature"])

        # Cancelar y verificar que CANCELLED -> DELIVERED está prohibido (409) y bloquea edición (409)
        cancel_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/status/",
            {"status": WorkshopOrder.Status.CANCELLED, "notes": "Cliente desistió"},
            format="json",
        )
        self.assertEqual(cancel_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.patch(
                f"/api/workshop/orders/{order_id}/status/",
                {"status": WorkshopOrder.Status.DELIVERED, "notes": "Intento"},
                format="json",
            ).status_code,
            status.HTTP_409_CONFLICT,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/workshop/orders/{order_id}/",
                {"general_notes": "No debe editar cancelada"},
                format="json",
            ).status_code,
            status.HTTP_409_CONFLICT,
        )

    def test_phase1_per_org_sequence_pdf_css_escape_password_mask_and_overflow(self):
        """CRIT-02, CRIT-03, HIGH-06, HIGH-07 y MED-09."""
        from django.template.loader import render_to_string
        from workshop.pdf import render_workshop_order_pdf

        # CRIT-03: Correlativo independiente por organización (ambas arrancan en A1001)
        self.org_a.name = 'PC & Chips - "Pro"'
        self.org_a.save(update_fields=["name"])

        reception_a = User.objects.create_user(
            username="ws_recep_phase1",
            password="password123",
            first_name="Laura",
            last_name="Mostrador",
            organization=self.org_a,
            role=User.Role.RECEPTION,
        )

        order_a = WorkshopOrder.objects.create(
            organization=self.org_a,
            client=self.client_a1,
            created_by=reception_a,
            assigned_technician=None,
            device_model="Lenovo Yoga",
            device_password="PIN-9876",
            reported_fault="No carga",
        )
        client_b = Client.objects.create(
            organization=self.org_b,
            name="Cliente Beta Taller",
        )
        order_b = WorkshopOrder.objects.create(
            organization=self.org_b,
            client=client_b,
            created_by=self.admin_b,
            assigned_technician=None,
            device_model="Dell XPS",
            reported_fault="Batería",
        )
        self.assertEqual(order_a.order_number, "A1001")
        self.assertEqual(order_b.order_number, "A1001")
        self.assertEqual(order_a.barcode_value, "TRX-A1001")
        self.assertEqual(order_b.barcode_value, "TRX-A1001")

        # CRIT-02, HIGH-07 y MED-09: PDF sin \u0026/\u002D, técnico "Sin asignar" (no recepcionista), PIN enmascarado
        from core.security import escape_css_string

        escaped_footer = escape_css_string(
            f'{self.org_a.name} · Orden de Taller #{order_a.order_number} · TRAZIX'
        )
        self.assertIn("PC & Chips -", escaped_footer)
        self.assertNotIn("u0026", escaped_footer)
        self.assertNotIn("u002D", escaped_footer)

        pdf_default = render_workshop_order_pdf(order_a)
        self.assertTrue(pdf_default.startswith(b"%PDF-"))
        pdf_with_pwd = render_workshop_order_pdf(order_a, include_password=True)
        self.assertTrue(pdf_with_pwd.startswith(b"%PDF-"))

        # Verificar HTML renderizado (técnico Sin asignar y contraseña oculta por defecto)
        from unittest.mock import patch as _patch
        import weasyprint as _wp

        real_html = _wp.HTML
        captured_html = []

        def _capture_html(*args, **kwargs):
            captured_html.append(kwargs.get("string", ""))
            return real_html(*args, **kwargs)

        with _patch("workshop.pdf.weasyprint.HTML", side_effect=_capture_html):
            render_workshop_order_pdf(order_a)
            render_workshop_order_pdf(order_a, include_password=True)

        self.assertIn("Sin asignar", captured_html[0])
        self.assertIn("Registrada (uso interno)", captured_html[0])
        self.assertNotIn("PIN-9876", captured_html[0])
        self.assertNotIn("u0026", captured_html[0])
        self.assertNotIn("u002D", captured_html[0])
        self.assertIn("PIN-9876", captured_html[1])

        self.authenticate("ws_admin_a")
        pdf_http = self.client.get(f"/api/workshop/orders/{order_a.id}/pdf/")
        self.assertEqual(pdf_http.status_code, status.HTTP_200_OK)

        # HIGH-06: Desbordamiento numérico en ítems -> 400 (no 500)
        overflow_resp = self.client.post(
            f"/api/workshop/orders/{order_a.id}/items/",
            {
                "description": "Desbordamiento",
                "quantity": "99999999.00",
                "unit_price": "999999.00",
            },
            format="json",
        )
        self.assertEqual(overflow_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # MED-09: recalculate_total actualiza updated_at
        old_updated = order_a.updated_at
        item_ok = self.client.post(
            f"/api/workshop/orders/{order_a.id}/items/",
            {"description": "Cargador USB-C", "quantity": "1", "unit_price": "250.00"},
            format="json",
        )
        self.assertEqual(item_ok.status_code, status.HTTP_201_CREATED)
        order_a.refresh_from_db()
        self.assertGreaterEqual(order_a.updated_at, old_updated)

        # MED-09: firma base64 > 1 MB rechazada con 400
        oversized_b64 = "data:image/png;base64," + ("A" * (1_500_000))
        oversized_resp = self.client.post(
            "/api/workshop/orders/",
            self._create_order_payload(intake_signature=oversized_b64),
            format="json",
        )
        self.assertEqual(oversized_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # HIGH-07: Técnico puede auto-asignarse orden sin asignar, pero no reasignar a otro técnico
        self.authenticate("ws_tech_a1")
        self_claim = self.client.patch(
            f"/api/workshop/orders/{order_a.id}/",
            {"assigned_technician": str(self.tech_a1.id)},
            format="json",
        )
        self.assertEqual(self_claim.status_code, status.HTTP_200_OK)
        reassign_other = self.client.patch(
            f"/api/workshop/orders/{order_a.id}/",
            {"assigned_technician": str(self.tech_a2.id)},
            format="json",
        )
        self.assertEqual(reassign_other.status_code, status.HTTP_403_FORBIDDEN)

    def test_intake_signed_by_name_and_pdf_cleanups_phase2(self):
        # HIGH-13 + LOW-04: intake_signed_by_name persistido, inmutable en PATCH y priorizado en PDF
        from unittest.mock import patch as _patch
        import weasyprint as _wp
        from workshop.pdf import render_workshop_order_pdf
        from workshop.pdf_config import get_workshop_legal_terms

        self.authenticate("ws_admin_a")
        payload = self._create_order_payload(
            intake_signature=make_base64_png(),
            intake_signed_by_name="Carlos Mensajero",
        )
        create_resp = self.client.post("/api/workshop/orders/", payload, format="json")
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_resp.data["intake_signed_by_name"], "Carlos Mensajero")
        order_id = create_resp.data["id"]

        # En PATCH, intake_signed_by_name es read_only (no se sobreescribe)
        patch_resp = self.client.patch(
            f"/api/workshop/orders/{order_id}/",
            {"intake_signed_by_name": "Intruso"},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_resp.data["intake_signed_by_name"], "Carlos Mensajero")

        order = WorkshopOrder.objects.get(pk=order_id)
        captured_html = []
        real_html = _wp.HTML

        def _capture(*args, **kwargs):
            captured_html.append(kwargs.get("string", ""))
            return real_html(*args, **kwargs)

        with _patch("workshop.pdf.weasyprint.HTML", side_effect=_capture):
            render_workshop_order_pdf(order)

        self.assertIn("Carlos Mensajero", captured_html[0])

        # LOW-04: cláusulas legales parametrizadas reflejan overrides
        with self.settings(WORKSHOP_PDF_TERMS={"storage_fee_per_day": "Q12.50"}):
            terms = get_workshop_legal_terms()
            self.assertTrue(any("Q12.50" in c for c in terms["clauses"]))
