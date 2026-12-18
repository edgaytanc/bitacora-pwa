from decimal import Decimal
import io
from pathlib import Path
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from logs.models import Client, Organization, ServiceLog, ServicePhoto, User
from reports.tasks import process_closed_service_log
from workshop.models import WorkshopOrder, WorkshopOrderItem


def make_test_image(name="evidence.png", color=(15, 118, 110)):
    buf = io.BytesIO()
    img = Image.new("RGB", (80, 60), color=color)
    img.save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


@override_settings(
    MEDIA_ROOT="/tmp/bitacora_reports_test_media",
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
)
class ReportsModuleTests(APITestCase):
    def setUp(self):
        self.org = Organization.objects.create(
            name="Servicios Industriales Demo S.A.",
            tax_id="SID250101XYZ",
            phone="+52 55 1234 5678",
            email="contacto@servicios.demo",
            address="Av. Insurgentes Sur 500, CDMX",
            logo=make_test_image("logo.png", color=(2, 132, 199)),
            webhook_url="https://erp.example.com/webhooks/bitacoras",
        )
        self.other_org = Organization.objects.create(name="Otra Org")

        self.admin = User.objects.create_user(
            username="admin_reports",
            password="password123",
            first_name="Laura",
            last_name="Directora",
            organization=self.org,
            role=User.Role.ADMIN,
        )
        self.tech = User.objects.create_user(
            username="tech_reports",
            password="password123",
            first_name="Carlos",
            last_name="Ramírez",
            organization=self.org,
            role=User.Role.TECHNICIAN,
        )
        self.tech2 = User.objects.create_user(
            username="tech_reports_2",
            password="password123",
            first_name="Miguel",
            last_name="Soto",
            organization=self.org,
            role=User.Role.TECHNICIAN,
        )
        self.reception = User.objects.create_user(
            username="reception_reports",
            password="password123",
            first_name="Sofía",
            last_name="Mostrador",
            organization=self.org,
            role=User.Role.RECEPTION,
        )
        self.other_tech = User.objects.create_user(
            username="other_tech",
            password="password123",
            organization=self.other_org,
            role=User.Role.TECHNICIAN,
        )

        self.client_obj = Client.objects.create(
            organization=self.org,
            name="Planta Norte S.A.",
            contact_name="Ing. Elena Torres",
            contact_email="elena@plantanorte.demo",
            phone="+52 55 9999 0000",
            address="Parque Industrial Vallejo, Nave 3",
        )

        self.log = ServiceLog.objects.create(
            organization=self.org,
            client=self.client_obj,
            technician=self.tech,
            service_type=ServiceLog.ServiceType.PREVENTIVE,
            equipment_info={
                "brand": "Carrier",
                "model": "AquaSnap 30RB",
                "serial": "CR-2026-9981",
                "location": "Azotea Edificio B",
            },
            checklist=[
                {"label": "Revisión de presiones de refrigerante", "checked": True},
                {"label": "Limpieza de serpentín condensador", "checked": True},
                {"label": "Reemplazo de filtro deshidratador", "checked": False},
            ],
            findings="Condensador con obstrucción parcial por polvo.",
            work_done="Lavado químico de serpentín y verificación de amperajes.",
            status=ServiceLog.Status.SIGNED,
            started_at=timezone.now(),
            finished_at=timezone.now(),
            signature_image=make_test_image("sig.png", color=(15, 23, 42)),
            signed_by_name="Ing. Elena Torres",
        )

        ServicePhoto.objects.create(
            service_log=self.log,
            image=make_test_image("before.png", color=(217, 119, 6)),
            tag=ServicePhoto.Tag.BEFORE,
            caption="Estado inicial del serpentín",
        )
        ServicePhoto.objects.create(
            service_log=self.log,
            image=make_test_image("after.png", color=(22, 163, 74)),
            tag=ServicePhoto.Tag.AFTER,
            caption="Equipo limpio y operando",
        )

    def authenticate(self, username):
        resp = self.client.post(
            "/api/v1/auth/login/",
            {"username": username, "password": "password123"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")

    def test_service_log_pdf_endpoint_returns_valid_pdf_and_enforces_tenant(self):
        # Sin autenticación -> 401
        unauth = self.client.get(f"/api/v1/service-logs/{self.log.id}/pdf/")
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # Otra organización -> 404
        self.authenticate("other_tech")
        cross_tenant = self.client.get(f"/api/v1/service-logs/{self.log.id}/pdf/")
        self.assertEqual(cross_tenant.status_code, status.HTTP_404_NOT_FOUND)

        # Organización dueña -> 200 PDF válido
        self.authenticate("tech_reports")
        resp = self.client.get(f"/api/v1/service-logs/{self.log.id}/pdf/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp["Content-Type"], "application/pdf")
        self.assertTrue(resp.content.startswith(b"%PDF-"))
        self.assertIn("trazix_acta_0001.pdf", resp["Content-Disposition"])

    @patch("reports.tasks.requests.post")
    def test_process_closed_service_log_generates_pdf_sends_email_and_calls_webhook(
        self, mock_post
    ):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.raise_for_status.return_value = None
        mock_post.return_value = mock_response

        result = process_closed_service_log(str(self.log.id))

        self.assertTrue(result["email_sent"])
        self.assertEqual(result["email_to"], "elena@plantanorte.demo")
        self.assertTrue(result["webhook_dispatched"])
        self.assertEqual(result["webhook_status_code"], 200)

        # Verifica que el PDF se guardó en disco
        saved_pdf = Path(settings.MEDIA_ROOT) / result["pdf_path"]
        self.assertTrue(saved_pdf.exists())
        self.assertTrue(saved_pdf.read_bytes().startswith(b"%PDF-"))

        # Verifica correo enviado con adjunto PDF
        self.assertEqual(len(mail.outbox), 1)
        sent_email = mail.outbox[0]
        self.assertEqual(sent_email.to, ["elena@plantanorte.demo"])
        self.assertIn("#0001", sent_email.subject)
        self.assertEqual(len(sent_email.attachments), 1)
        att_name, att_content, att_mime = sent_email.attachments[0]
        self.assertEqual(att_name, "trazix_acta_0001.pdf")
        self.assertEqual(att_mime, "application/pdf")
        self.assertTrue(att_content.startswith(b"%PDF-"))

        # Verifica llamada al webhook con payload JSON
        mock_post.assert_called_once()
        call_args, call_kwargs = mock_post.call_args
        self.assertEqual(call_args[0], "https://erp.example.com/webhooks/bitacoras")
        payload = call_kwargs["json"]
        self.assertEqual(payload["event"], "service_log.closed")
        self.assertEqual(payload["service_log_id"], str(self.log.id))
        self.assertEqual(payload["correlative"], 1)
        self.assertEqual(payload["client"]["name"], "Planta Norte S.A.")
        self.assertEqual(payload["photos_count"], 2)

    def test_pdf_endpoint_enforces_technician_ownership_and_allows_admin(self):
        # Otro técnico de la misma organización no puede descargar el PDF de una bitácora ajena
        self.authenticate("tech_reports_2")
        resp_other_tech = self.client.get(f"/api/v1/service-logs/{self.log.id}/pdf/")
        self.assertEqual(resp_other_tech.status_code, status.HTTP_404_NOT_FOUND)

        resp_other_tech_alt = self.client.get(
            f"/api/v1/reports/service-logs/{self.log.id}/pdf/"
        )
        self.assertEqual(resp_other_tech_alt.status_code, status.HTTP_404_NOT_FOUND)

        # El ADMIN de la organización sí puede descargar el PDF de cualquier bitácora de su org
        self.authenticate("admin_reports")
        resp_admin = self.client.get(f"/api/v1/service-logs/{self.log.id}/pdf/")
        self.assertEqual(resp_admin.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_admin["Content-Type"], "application/pdf")
        self.assertTrue(resp_admin.content.startswith(b"%PDF-"))

    def test_executive_report_permissions_and_exports(self):
        # Crear una segunda bitácora abierta de tech2 y una de otra organización
        client2 = Client.objects.create(
            organization=self.org,
            name="Bodega Sur S.A.",
        )
        ServiceLog.objects.create(
            organization=self.org,
            client=client2,
            technician=self.tech2,
            service_type=ServiceLog.ServiceType.CORRECTIVE,
            status=ServiceLog.Status.SYNCED,
            findings="Falla en compresor",
            started_at=timezone.now(),
        )
        other_client = Client.objects.create(
            organization=self.other_org, name="Cliente Ajeno"
        )
        ServiceLog.objects.create(
            organization=self.other_org,
            client=other_client,
            technician=self.other_tech,
            service_type=ServiceLog.ServiceType.INSTALLATION,
            status=ServiceLog.Status.CLOSED,
            findings="No debe mezclarse",
            started_at=timezone.now(),
        )

        # Sin autenticación -> 401
        r_unauth = self.client.get("/api/v1/reports/executive/")
        self.assertEqual(r_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # TECHNICIAN -> 403 Forbidden
        self.authenticate("tech_reports")
        r_forbidden = self.client.get("/api/v1/reports/executive/")
        self.assertEqual(r_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # ADMIN -> 200 JSON con métricas exactas de su organización
        self.authenticate("admin_reports")
        r_json = self.client.get("/api/v1/reports/executive/")
        self.assertEqual(r_json.status_code, status.HTTP_200_OK)
        summary = r_json.data["summary"]
        self.assertEqual(summary["total_logs"], 2)
        self.assertEqual(summary["closed_or_signed"], 1)
        self.assertEqual(summary["open_or_pending"], 1)
        self.assertEqual(summary["completion_rate"], 50.0)
        self.assertEqual(len(r_json.data["by_technician"]), 2)
        self.assertEqual(len(r_json.data["by_client"]), 2)
        self.assertEqual(len(r_json.data["by_service_type"]), 4)

        # Filtro por técnico y tipo de servicio
        r_filtered = self.client.get(
            f"/api/v1/reports/executive/?technician={self.tech.id}&service_type=PREVENTIVE"
        )
        self.assertEqual(r_filtered.status_code, status.HTTP_200_OK)
        self.assertEqual(r_filtered.data["summary"]["total_logs"], 1)
        self.assertEqual(r_filtered.data["summary"]["completion_rate"], 100.0)

        # Exportación CSV
        r_csv = self.client.get("/api/v1/reports/executive/?export=csv")
        self.assertEqual(r_csv.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", r_csv["Content-Type"])
        self.assertIn("trazix_reporte_ejecutivo_", r_csv["Content-Disposition"])
        csv_text = r_csv.content.decode("utf-8-sig")
        self.assertIn("Planta Norte S.A.", csv_text)
        self.assertIn("Bodega Sur S.A.", csv_text)
        self.assertNotIn("Cliente Ajeno", csv_text)

        # Exportación PDF con WeasyPrint
        r_pdf = self.client.get("/api/v1/reports/executive/?export=pdf")
        self.assertEqual(r_pdf.status_code, status.HTTP_200_OK)
        self.assertEqual(r_pdf["Content-Type"], "application/pdf")
        self.assertIn("trazix_reporte_ejecutivo_", r_pdf["Content-Disposition"])
        self.assertTrue(r_pdf.content.startswith(b"%PDF-"))

    def test_phase1_csv_injection_sanitization_and_ssrf_webhook_guard(self):
        """HIGH-19 y HIGH-18: saneamiento anti CSV Injection y bloqueo SSRF antes de requests.post."""
        formula_client = Client.objects.create(
            organization=self.org,
            name="=CMD|' /C calc'!A0",
        )
        ServiceLog.objects.create(
            organization=self.org,
            client=formula_client,
            technician=self.tech,
            service_type=ServiceLog.ServiceType.CORRECTIVE,
            status=ServiceLog.Status.SIGNED,
            findings="- Cambio de fusible principal",
            work_done="+SUM(A1:A2)",
            signed_by_name="@admin_evil",
            started_at=timezone.now(),
        )

        self.authenticate("admin_reports")
        r_csv = self.client.get("/api/v1/reports/executive/?export=csv")
        self.assertEqual(r_csv.status_code, status.HTTP_200_OK)
        csv_text = r_csv.content.decode("utf-8-sig")
        self.assertIn("'=CMD|' /C calc'!A0", csv_text)
        self.assertIn("'- Cambio de fusible principal", csv_text)
        self.assertIn("'+SUM(A1:A2)", csv_text)
        self.assertIn("'@admin_evil", csv_text)

        # Bloqueo SSRF en tarea de webhook incluso si la DB tuviera una IP interna
        self.org.webhook_url = "https://169.254.169.254/latest/meta-data/"
        self.org.save(update_fields=["webhook_url"])
        with patch("reports.tasks.requests.post") as mock_post:
            result = process_closed_service_log(str(self.log.id))
            mock_post.assert_not_called()
            self.assertFalse(result["webhook_dispatched"])

    def test_executive_report_datetime_tz_and_pdf_labels_phase2(self):
        # MED-15: filtro datetime indexable respetando parámetro tz IANA
        from datetime import datetime, timezone as dt_tz
        import weasyprint as _wp
        from reports.views import _build_filters_summary_text

        # Bitácora a las 02:30 UTC del 2026-06-15 -> 14 de junio en America/Guatemala (UTC-6), 15 de junio en UTC
        boundary_log = ServiceLog.objects.create(
            organization=self.org,
            client=self.client_obj,
            technician=self.tech,
            service_type=ServiceLog.ServiceType.PREVENTIVE,
            findings="Revisión nocturna",
            work_done="Completada",
            status=ServiceLog.Status.SIGNED,
            started_at=datetime(2026, 6, 15, 2, 30, tzinfo=dt_tz.utc),
        )

        self.authenticate("admin_reports")
        r_gt = self.client.get(
            "/api/v1/reports/executive/?date_from=2026-06-14&date_to=2026-06-14&tz=America/Guatemala"
        )
        self.assertEqual(r_gt.status_code, status.HTTP_200_OK)
        self.assertEqual(r_gt.data["summary"]["total_logs"], 1)

        r_utc = self.client.get(
            "/api/v1/reports/executive/?date_from=2026-06-14&date_to=2026-06-14&tz=UTC"
        )
        self.assertEqual(r_utc.status_code, status.HTTP_200_OK)
        self.assertEqual(r_utc.data["summary"]["total_logs"], 0)

        # MED-16: resumen de filtros con nombres reales y etiquetas en español (sin enums en inglés)
        summary_text = _build_filters_summary_text(
            {
                "date_from": "2026-06-14",
                "date_to": "2026-06-15",
                "status": "SIGNED",
                "service_type": "PREVENTIVE",
                "technician": str(self.tech.id),
                "client": str(self.client_obj.id),
            },
            organization=self.org,
        )
        self.assertIn("Estado: Firmada", summary_text)
        self.assertIn("Servicio: Preventivo", summary_text)
        self.assertIn(self.client_obj.name, summary_text)
        self.assertNotIn("SIGNED", summary_text)
        self.assertNotIn("PREVENTIVE", summary_text)

        # PDF aclara alcance Servicio en Sitio y no imprime códigos en inglés
        captured_html = []
        real_html = _wp.HTML

        def _capture(*args, **kwargs):
            captured_html.append(kwargs.get("string", ""))
            return real_html(*args, **kwargs)

        with patch("reports.tasks.weasyprint.HTML", side_effect=_capture):
            r_pdf = self.client.get(
                f"/api/v1/reports/executive/?export=pdf&status=SIGNED&service_type=PREVENTIVE&client={self.client_obj.id}"
            )
        self.assertEqual(r_pdf.status_code, status.HTTP_200_OK)
        self.assertIn("Todos (Sitio + Taller)", captured_html[0])
        self.assertIn("NIT / RFC:", captured_html[0])
        self.assertNotIn("(PREVENTIVE)", captured_html[0])
        self.assertNotIn("cliente(s)", captured_html[0])
        self.assertNotIn("sinc.", captured_html[0])
        self.assertTrue(boundary_log.id)

    def test_executive_report_reception_forbidden_and_query_validation_phase3(self):
        """LOW-07 y LOW-08: RECEPTION -> 403, validación 400 de fechas/export y branding TRAZIX."""
        # RECEPTION -> 403 Forbidden en JSON, CSV y PDF
        self.authenticate("reception_reports")
        for qs in ("", "?export=csv", "?export=pdf"):
            resp = self.client.get(f"/api/v1/reports/executive/{qs}")
            self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

        # ADMIN con parámetros malformados o rango invertido -> 400 Bad Request
        self.authenticate("admin_reports")
        r_bad_from = self.client.get("/api/v1/reports/executive/?date_from=2026-99-99")
        self.assertEqual(r_bad_from.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("date_from", r_bad_from.data)

        r_bad_to = self.client.get("/api/v1/reports/executive/?date_to=no-es-fecha")
        self.assertEqual(r_bad_to.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("date_to", r_bad_to.data)

        r_inverted = self.client.get(
            "/api/v1/reports/executive/?date_from=2026-06-20&date_to=2026-06-10"
        )
        self.assertEqual(r_inverted.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("date_range", r_inverted.data)

        r_bad_export = self.client.get("/api/v1/reports/executive/?export=xml")
        self.assertEqual(r_bad_export.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("export", r_bad_export.data)

        # LOW-08: etiqueta fiscal unificada en service_log_pdf.html y default noreply@trazix.local
        from django.template.loader import render_to_string
        rendered_acta = render_to_string(
            "reports/service_log_pdf.html",
            {
                "log": self.log,
                "org": self.org,
                "client": self.client_obj,
                "technician_name": "Carlos Ramírez",
                "org_logo_uri": None,
                "signature_uri": None,
                "photos": [],
                "checklist": [],
                "equipment_items": [],
                "pdf_footer_left": "Demo",
            },
        )
        self.assertIn("NIT / RFC:", rendered_acta)
        self.assertNotIn("RFC / NIF:", rendered_acta)
        settings_source = (Path(settings.BASE_DIR) / "core" / "settings.py").read_text(
            encoding="utf-8"
        )
        self.assertIn('noreply@trazix.local', settings_source)

    def test_executive_report_phase10_unifies_field_and_workshop_channels(self):
        """Fase 10: unificación Campo + Taller con filtro channel, cruce by_client/by_technician y totales Q."""
        from datetime import datetime, timezone as dt_tz

        workshop_only_client = Client.objects.create(
            organization=self.org,
            name="Comercial Centro S.A.",
        )
        other_client = Client.objects.create(
            organization=self.other_org,
            name="Cliente Taller Ajeno",
        )

        # Dos órdenes de taller para self.client_obj (mismo cliente que ya tiene self.log en sitio)
        order_delivered = WorkshopOrder.objects.create(
            organization=self.org,
            client=self.client_obj,
            assigned_technician=self.tech,
            status=WorkshopOrder.Status.DELIVERED,
            is_urgent=True,
            device_model="Laptop Dell Latitude 5430",
            reported_fault="No enciende la placa madre",
            resolution_notes="Cambio de módulo de poder",
            delivered_to_name="Ing. Elena Torres",
            delivered_at=timezone.now(),
        )
        WorkshopOrderItem.objects.create(
            order=order_delivered,
            description="Módulo de poder",
            quantity=Decimal("1.00"),
            unit_price=Decimal("750.50"),
        )

        order_in_progress = WorkshopOrder.objects.create(
            organization=self.org,
            client=self.client_obj,
            assigned_technician=self.tech,
            status=WorkshopOrder.Status.IN_PROGRESS,
            is_urgent=False,
            device_model="Impresora Zebra ZT411",
            reported_fault="Atasco de etiqueta",
        )
        WorkshopOrderItem.objects.create(
            order=order_in_progress,
            description="Rodillo térmico",
            quantity=Decimal("2.00"),
            unit_price=Decimal("160.00"),
        )

        # Una orden de taller para un cliente distinto atendido por tech2
        order_new = WorkshopOrder.objects.create(
            organization=self.org,
            client=workshop_only_client,
            assigned_technician=self.tech2,
            status=WorkshopOrder.Status.NEW,
            is_urgent=False,
            device_model="UPS APC 1500VA",
            reported_fault="Batería agotada",
        )
        WorkshopOrderItem.objects.create(
            order=order_new,
            description="Diagnóstico inicial",
            quantity=Decimal("1.00"),
            unit_price=Decimal("150.00"),
        )

        # Orden en otra organización (no debe filtrarse nunca al reporte de self.org)
        other_order = WorkshopOrder.objects.create(
            organization=self.other_org,
            client=other_client,
            assigned_technician=self.other_tech,
            status=WorkshopOrder.Status.DELIVERED,
            device_model="Equipo Ajeno",
            reported_fault="Aislamiento tenant",
        )
        WorkshopOrderItem.objects.create(
            order=other_order,
            description="Cobro ajeno",
            quantity=Decimal("1.00"),
            unit_price=Decimal("9999.00"),
        )

        # Permisos: TECHNICIAN y RECEPTION -> 403 en cualquier canal
        for role_user in ("tech_reports", "reception_reports"):
            self.authenticate(role_user)
            for ch in ("ALL", "FIELD", "WORKSHOP"):
                resp = self.client.get(f"/api/v1/reports/executive/?channel={ch}")
                self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

        # ADMIN: canal inválido -> 400
        self.authenticate("admin_reports")
        r_bad = self.client.get("/api/v1/reports/executive/?channel=INVALID")
        self.assertEqual(r_bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("channel", r_bad.data)

        # 1) channel=ALL (por defecto)
        r_all = self.client.get("/api/v1/reports/executive/")
        self.assertEqual(r_all.status_code, status.HTTP_200_OK)
        self.assertEqual(r_all.data["filters"]["channel"], "ALL")

        summary = r_all.data["summary"]
        self.assertEqual(summary["total_services"], 4)
        self.assertEqual(summary["field_logs_count"], 1)
        self.assertEqual(summary["total_logs"], 1)
        self.assertEqual(summary["workshop_orders_count"], 3)
        self.assertEqual(summary["workshop_delivered_count"], 1)
        self.assertEqual(summary["workshop_urgent_count"], 1)
        self.assertEqual(summary["workshop_total_amount"], "1220.50")
        self.assertEqual(summary["workshop_delivered_amount"], "750.50")
        self.assertEqual(summary["clients_served_count"], 2)
        self.assertEqual(summary["technicians_active_count"], 2)

        # by_client unificado y ordenado por total_count desc
        by_client = r_all.data["by_client"]
        self.assertEqual(len(by_client), 2)
        self.assertEqual(by_client[0]["client_id"], str(self.client_obj.id))
        self.assertEqual(by_client[0]["field_count"], 1)
        self.assertEqual(by_client[0]["workshop_count"], 2)
        self.assertEqual(by_client[0]["total_count"], 3)
        self.assertEqual(by_client[0]["workshop_amount"], "1070.50")
        self.assertIsNotNone(by_client[0]["last_service_at"])

        self.assertEqual(by_client[1]["client_id"], str(workshop_only_client.id))
        self.assertEqual(by_client[1]["field_count"], 0)
        self.assertEqual(by_client[1]["workshop_count"], 1)
        self.assertEqual(by_client[1]["total_count"], 1)
        self.assertEqual(by_client[1]["workshop_amount"], "150.00")

        # by_technician unificado
        by_tech = r_all.data["by_technician"]
        self.assertEqual(len(by_tech), 2)
        self.assertEqual(by_tech[0]["technician_id"], str(self.tech.id))
        self.assertEqual(by_tech[0]["field_count"], 1)
        self.assertEqual(by_tech[0]["workshop_count"], 2)
        self.assertEqual(by_tech[0]["total_count"], 3)
        self.assertEqual(by_tech[0]["workshop_delivered_count"], 1)

        self.assertEqual(by_tech[1]["technician_id"], str(self.tech2.id))
        self.assertEqual(by_tech[1]["field_count"], 0)
        self.assertEqual(by_tech[1]["workshop_count"], 1)
        self.assertEqual(by_tech[1]["total_count"], 1)
        self.assertEqual(by_tech[1]["workshop_delivered_count"], 0)

        # by_workshop_status incluye los 6 estados
        ws_statuses = {row["status"]: row for row in r_all.data["by_workshop_status"]}
        self.assertEqual(
            set(ws_statuses.keys()),
            {"NEW", "IN_PROGRESS", "PENDING_APPROVAL", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"},
        )
        self.assertEqual(ws_statuses["DELIVERED"]["count"], 1)
        self.assertEqual(ws_statuses["IN_PROGRESS"]["count"], 1)
        self.assertEqual(ws_statuses["NEW"]["count"], 1)

        # 2) channel=FIELD
        r_field = self.client.get("/api/v1/reports/executive/?channel=FIELD")
        self.assertEqual(r_field.status_code, status.HTTP_200_OK)
        self.assertEqual(r_field.data["filters"]["channel"], "FIELD")
        self.assertEqual(r_field.data["summary"]["total_services"], 1)
        self.assertEqual(r_field.data["summary"]["field_logs_count"], 1)
        self.assertEqual(r_field.data["summary"]["workshop_orders_count"], 0)
        self.assertEqual(r_field.data["summary"]["workshop_total_amount"], "0.00")
        self.assertEqual(len(r_field.data["by_client"]), 1)
        self.assertEqual(r_field.data["by_client"][0]["client_id"], str(self.client_obj.id))

        # 3) channel=WORKSHOP
        r_ws = self.client.get("/api/v1/reports/executive/?channel=WORKSHOP")
        self.assertEqual(r_ws.status_code, status.HTTP_200_OK)
        self.assertEqual(r_ws.data["filters"]["channel"], "WORKSHOP")
        self.assertEqual(r_ws.data["summary"]["total_services"], 3)
        self.assertEqual(r_ws.data["summary"]["field_logs_count"], 0)
        self.assertEqual(r_ws.data["summary"]["total_logs"], 0)
        self.assertEqual(r_ws.data["summary"]["workshop_orders_count"], 3)
        self.assertEqual(r_ws.data["summary"]["workshop_total_amount"], "1220.50")
        self.assertEqual(r_ws.data["by_client"][0]["field_count"], 0)
        self.assertEqual(r_ws.data["by_client"][0]["workshop_count"], 2)

        # 4) Filtro por rango de fecha timezone-aware sobre WorkshopOrder.created_at
        WorkshopOrder.objects.filter(pk=order_new.pk).update(
            created_at=datetime(2026, 3, 15, 2, 30, tzinfo=dt_tz.utc)
        )
        r_tz_gt = self.client.get(
            "/api/v1/reports/executive/?channel=WORKSHOP&date_from=2026-03-14&date_to=2026-03-14&tz=America/Guatemala"
        )
        self.assertEqual(r_tz_gt.status_code, status.HTTP_200_OK)
        self.assertEqual(r_tz_gt.data["summary"]["workshop_orders_count"], 1)
        self.assertEqual(r_tz_gt.data["summary"]["workshop_total_amount"], "150.00")

        r_tz_utc = self.client.get(
            "/api/v1/reports/executive/?channel=WORKSHOP&date_from=2026-03-14&date_to=2026-03-14&tz=UTC"
        )
        self.assertEqual(r_tz_utc.status_code, status.HTTP_200_OK)
        self.assertEqual(r_tz_utc.data["summary"]["workshop_orders_count"], 0)

    def test_executive_report_phase10_pdf_and_csv_include_workshop_and_sanitize(self):
        """Fase 10: PDF y CSV incluyen columna Canal, montos Q, folios #A1001 y saneamiento CSV."""
        import weasyprint as _wp

        order = WorkshopOrder.objects.create(
            organization=self.org,
            client=self.client_obj,
            assigned_technician=self.tech,
            status=WorkshopOrder.Status.DELIVERED,
            is_urgent=True,
            device_model="=HYPERLINK(\"http://evil\",\"Laptop Pro\")",
            reported_fault="- Pantalla sin video",
            resolution_notes="+Cambio de flex",
            delivered_to_name="Ing. Elena Torres",
            delivered_at=timezone.now(),
        )
        WorkshopOrderItem.objects.create(
            order=order,
            description="Reparación de pantalla",
            quantity=Decimal("1.00"),
            unit_price=Decimal("640.00"),
        )

        self.authenticate("admin_reports")

        # CSV unificado (channel=ALL)
        r_csv = self.client.get("/api/v1/reports/executive/?export=csv&channel=ALL")
        self.assertEqual(r_csv.status_code, status.HTTP_200_OK)
        csv_text = r_csv.content.decode("utf-8-sig")
        self.assertIn("Canal", csv_text)
        self.assertIn("Monto Taller (Q)", csv_text)
        self.assertIn("En sitio", csv_text)
        self.assertIn("Taller", csv_text)
        self.assertIn(f"#{order.order_number}", csv_text)
        self.assertIn("640.00", csv_text)
        # Anti CSV injection en campos de taller
        self.assertIn("'=HYPERLINK(", csv_text)
        self.assertIn("'- Pantalla sin video", csv_text)
        self.assertIn("'+Cambio de flex", csv_text)

        # CSV solo taller
        r_csv_ws = self.client.get("/api/v1/reports/executive/?export=csv&channel=WORKSHOP")
        self.assertEqual(r_csv_ws.status_code, status.HTTP_200_OK)
        csv_ws_text = r_csv_ws.content.decode("utf-8-sig")
        self.assertIn(f"#{order.order_number}", csv_ws_text)
        self.assertNotIn("En sitio,", csv_ws_text)

        # PDF unificado y por canal
        captured_html = []
        real_html = _wp.HTML

        def _capture(*args, **kwargs):
            captured_html.append(kwargs.get("string", ""))
            return real_html(*args, **kwargs)

        with patch("reports.tasks.weasyprint.HTML", side_effect=_capture):
            r_pdf_all = self.client.get("/api/v1/reports/executive/?export=pdf&channel=ALL")
            r_pdf_field = self.client.get("/api/v1/reports/executive/?export=pdf&channel=FIELD")
            r_pdf_ws = self.client.get("/api/v1/reports/executive/?export=pdf&channel=WORKSHOP")

        self.assertEqual(r_pdf_all.status_code, status.HTTP_200_OK)
        self.assertTrue(r_pdf_all.content.startswith(b"%PDF-"))
        self.assertEqual(r_pdf_field.status_code, status.HTTP_200_OK)
        self.assertTrue(r_pdf_field.content.startswith(b"%PDF-"))
        self.assertEqual(r_pdf_ws.status_code, status.HTTP_200_OK)
        self.assertTrue(r_pdf_ws.content.startswith(b"%PDF-"))

        html_all, html_field, html_ws = captured_html
        self.assertIn("Todos (Sitio + Taller)", html_all)
        self.assertIn("Facturación Taller (Q)", html_all)
        self.assertIn("Q 640.00", html_all)
        self.assertIn(f"#{order.order_number}", html_all)
        self.assertIn("En sitio", html_all)
        self.assertIn("Taller", html_all)

        self.assertIn("Servicio en Sitio", html_field)
        self.assertNotIn(f"#{order.order_number}", html_field)

        self.assertIn("Taller Interno", html_ws)
        self.assertIn(f"#{order.order_number}", html_ws)
        self.assertNotIn("#0001", html_ws)
