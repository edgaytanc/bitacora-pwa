from django.core.management.base import BaseCommand
from django.db import transaction

from logs.models import Client, Organization, User


class Command(BaseCommand):
    help = (
        "Crea una organización de prueba, un usuario administrador, "
        "un usuario técnico y 3 clientes de ejemplo (idempotente)."
    )

    @transaction.atomic
    def handle(self, *args, **options):
        org, org_created = Organization.objects.get_or_create(
            name="Soporte Técnico Integral S.A.",
            defaults={
                "tax_id": "STI240101ABC",
                "phone": "+52 55 5555 0100",
                "email": "soporte@soportetecnico.demo",
                "address": "Av. Reforma 222, Piso 8, CDMX",
            },
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"{'Creada' if org_created else 'Existente'} organización: {org.name} ({org.id})"
            )
        )

        # Administrador
        admin_user, admin_created = User.objects.get_or_create(
            username="admin_demo",
            defaults={
                "email": "admin@soportetecnico.demo",
                "first_name": "Laura",
                "last_name": "Mendoza",
                "organization": org,
                "role": User.Role.ADMIN,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if admin_created:
            admin_user.set_password("admin1234")
            admin_user.save()
        self.stdout.write(
            self.style.SUCCESS(
                f"{'Creado' if admin_created else 'Existente'} admin: {admin_user.username} / admin1234"
            )
        )

        # Técnico
        tech_user, tech_created = User.objects.get_or_create(
            username="tecnico_demo",
            defaults={
                "email": "tecnico@soportetecnico.demo",
                "first_name": "Carlos",
                "last_name": "Ramírez",
                "organization": org,
                "role": User.Role.TECHNICIAN,
                "is_staff": False,
                "is_superuser": False,
            },
        )
        if tech_created:
            tech_user.set_password("tecnico1234")
            tech_user.save()
        self.stdout.write(
            self.style.SUCCESS(
                f"{'Creado' if tech_created else 'Existente'} técnico: {tech_user.username} / tecnico1234"
            )
        )

        # 3 Clientes de ejemplo
        demo_clients = [
            {
                "name": "Clínica Médica del Norte",
                "contact_name": "Dra. Sofía Herrera",
                "contact_email": "ti@clinicanorte.demo",
                "phone": "+52 55 4100 2001",
                "address": "Calz. Vallejo 1020, Gustavo A. Madero, CDMX",
            },
            {
                "name": "Logística Express del Pacífico",
                "contact_name": "Ing. Roberto Garza",
                "contact_email": "operaciones@logisticaexpress.demo",
                "phone": "+52 33 3800 4510",
                "address": "Parque Industrial El Salto, Nave 14, Jalisco",
            },
            {
                "name": "Despacho Contable Vega & Asociados",
                "contact_name": "C.P. Mariana Vega",
                "contact_email": "mvega@vegaasociados.demo",
                "phone": "+52 81 8200 7790",
                "address": "Av. Constitución 405, Centro, Monterrey, NL",
            },
        ]

        for client_data in demo_clients:
            client, created = Client.objects.get_or_create(
                organization=org,
                name=client_data["name"],
                defaults={
                    "contact_name": client_data["contact_name"],
                    "contact_email": client_data["contact_email"],
                    "phone": client_data["phone"],
                    "address": client_data["address"],
                },
            )
            self.stdout.write(
                f"  - Cliente {'creado' if created else 'existente'}: {client.name} ({client.id})"
            )

        self.stdout.write(self.style.SUCCESS("\nSeed de datos demo completado correctamente."))
