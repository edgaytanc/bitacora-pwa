from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        (
            "logs",
            "0002_rename_logs_client_organiz_9a9c2a_idx_logs_client_organiz_48fb5c_idx_and_more",
        ),
    ]

    operations = [
        migrations.AddField(
            model_name="client",
            name="is_active",
            field=models.BooleanField(default=True, verbose_name="Activo"),
        ),
        migrations.AddIndex(
            model_name="client",
            index=models.Index(
                fields=["organization", "is_active"],
                name="logs_client_org_active_idx",
            ),
        ),
    ]
