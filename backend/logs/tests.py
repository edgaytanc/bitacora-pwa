import base64
import io
import uuid

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from logs.models import Client, Organization, ServiceLog, User


def make_test_image(name="test.png", fmt="PNG"):
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), color=(20, 120, 200))
    img.save(buf, format=fmt)
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type=f"image/{fmt.lower()}")


def make_base64_png():
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 32), color=(0, 0, 0))
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


@override_settings(MEDIA_ROOT="/tmp/bitacora_test_media")
class BitacoraAPITests(APITestCase):
    def setUp(self):
        self.org_a = Organization.objects.create(name="Org Alpha")
        self.org_b = Organization.objects.create(name="Org Beta")

        self.tech_a = User.objects.create_user(
            username="tech_a",
            password="password123",
            organization=self.org_a,
            role=User.Role.TECHNICIAN,
        )
        self.tech_b = User.objects.create_user(
            username="tech_b",
            password="password123",
            organization=self.org_b,
            role=User.Role.TECHNICIAN,
        )

        self.client_a = Client.objects.create(
            organization=self.org_a, name="Cliente Alpha"
        )
        self.client_b = Client.objects.create(
            organization=self.org_b, name="Cliente Beta"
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

    def test_auth_login_refresh_and_me(self):
        tokens = self.authenticate("tech_a")
        self.assertIn("access", tokens)
        self.assertIn("refresh", tokens)
        self.assertEqual(tokens["user"]["username"], "tech_a")

        me_resp = self.client.get("/api/v1/auth/me/")
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(me_resp.data["organization"]["name"], "Org Alpha")

        refresh_resp = self.client.post(
            "/api/v1/auth/refresh/",
            {"refresh": tokens["refresh"]},
            format="json",
        )
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", refresh_resp.data)

    def test_multitenant_isolation(self):
        self.authenticate("tech_a")
        resp = self.client.get("/api/v1/clients/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        names = [c["name"] for c in resp.data["results"]]
        self.assertEqual(names, ["Cliente Alpha"])

        # No puede crear bitácora con un cliente de otra organización
        resp = self.client.post(
            "/api/v1/service-logs/",
            {
                "client": str(self.client_b.id),
                "service_type": "CORRECTIVE",
                "findings": "Intento cross-tenant",
                "started_at": timezone.now().isoformat(),
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_idempotent_post_and_put_service_log(self):
        self.authenticate("tech_a")
        client_uuid = str(uuid.uuid4())
        payload = {
            "id": client_uuid,
            "client": str(self.client_a.id),
            "service_type": "PREVENTIVE",
            "equipment_info": {"brand": "Dell", "model": "OptiPlex", "serial": "SN-1"},
            "checklist": [{"label": "Limpieza interna", "checked": True}],
            "findings": "Polvo acumulado",
            "work_done": "Limpieza y cambio de pasta térmica",
            "started_at": timezone.now().isoformat(),
        }

        # Primer POST -> 201 Created, correlativo 1
        r1 = self.client.post("/api/v1/service-logs/", payload, format="json")
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(r1.data["id"], client_uuid)
        self.assertEqual(r1.data["correlative"], 1)

        # Segundo POST idempotente con el mismo UUID -> 200 OK, mismo correlativo
        payload["work_done"] = "Limpieza completada y verificado"
        r2 = self.client.post("/api/v1/service-logs/", payload, format="json")
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        self.assertEqual(r2.data["correlative"], 1)
        self.assertEqual(r2.data["work_done"], "Limpieza completada y verificado")

        # PUT upsert con nuevo UUID offline -> 201 Created, correlativo 2
        offline_uuid = str(uuid.uuid4())
        payload["id"] = offline_uuid
        r3 = self.client.put(
            f"/api/v1/service-logs/{offline_uuid}/", payload, format="json"
        )
        self.assertEqual(r3.status_code, status.HTTP_201_CREATED)
        self.assertEqual(r3.data["correlative"], 2)

        # Colisión cross-tenant con el mismo UUID -> 409 Conflict
        self.authenticate("tech_b")
        payload["id"] = client_uuid
        payload["client"] = str(self.client_b.id)
        r4 = self.client.post("/api/v1/service-logs/", payload, format="json")
        self.assertEqual(r4.status_code, status.HTTP_409_CONFLICT)

    def test_upload_photos_and_signature(self):
        self.authenticate("tech_a")
        log = ServiceLog.objects.create(
            organization=self.org_a,
            client=self.client_a,
            technician=self.tech_a,
            findings="Revisión de red",
            started_at=timezone.now(),
        )

        # Subir 3 fotos (incluyendo reintento idempotente de la primera)
        photo_1_id = str(uuid.uuid4())
        r1 = self.client.post(
            f"/api/v1/service-logs/{log.id}/upload-photo/",
            {"id": photo_1_id, "image": make_test_image("p1.png"), "tag": "BEFORE"},
            format="multipart",
        )
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)

        # Reintento idempotente con mismo UUID -> 200 OK
        r1_dup = self.client.post(
            f"/api/v1/service-logs/{log.id}/upload-photo/",
            {
                "id": photo_1_id,
                "image": make_test_image("p1.png"),
                "tag": "BEFORE",
                "caption": "Actualizada",
            },
            format="multipart",
        )
        self.assertEqual(r1_dup.status_code, status.HTTP_200_OK)
        self.assertEqual(r1_dup.data["caption"], "Actualizada")

        # Fotos 2 y 3
        for idx in range(2):
            r = self.client.post(
                f"/api/v1/service-logs/{log.id}/upload-photo/",
                {"image": make_test_image(f"p{idx + 2}.png"), "tag": "EVIDENCE"},
                format="multipart",
            )
            self.assertEqual(r.status_code, status.HTTP_201_CREATED)

        # Foto 4 excede el máximo de 3 -> 400
        r4 = self.client.post(
            f"/api/v1/service-logs/{log.id}/upload-photo/",
            {"image": make_test_image("p4.png"), "tag": "AFTER"},
            format="multipart",
        )
        self.assertEqual(r4.status_code, status.HTTP_400_BAD_REQUEST)

        # Subir firma en base64 -> estado SIGNED
        sig_resp = self.client.post(
            f"/api/v1/service-logs/{log.id}/upload-signature/",
            {
                "signature_image": make_base64_png(),
                "signed_by_name": "Juan Pérez",
            },
            format="json",
        )
        self.assertEqual(sig_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(sig_resp.data["status"], ServiceLog.Status.SIGNED)
        self.assertEqual(sig_resp.data["signed_by_name"], "Juan Pérez")
        self.assertIsNotNone(sig_resp.data["finished_at"])

    def test_seed_demo_command_is_idempotent(self):
        call_command("seed_demo")
        call_command("seed_demo")
        self.assertTrue(
            Organization.objects.filter(name="Soporte Técnico Integral S.A.").exists()
        )
        self.assertTrue(User.objects.filter(username="admin_demo").exists())
        self.assertTrue(User.objects.filter(username="tecnico_demo").exists())
        org = Organization.objects.get(name="Soporte Técnico Integral S.A.")
        self.assertEqual(org.clients.count(), 3)
