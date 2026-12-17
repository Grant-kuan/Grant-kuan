from django.db import migrations, models
import django.contrib.auth.validators


def populate_username_from_phone(apps, schema_editor):
    Account = apps.get_model("backend_api", "Account")
    database = schema_editor.connection.alias
    for account in Account.objects.using(database).filter(username__isnull=True).iterator():
        account.username = account.phone
        account.save(update_fields=["username"])


class Migration(migrations.Migration):

    dependencies = [
        ("backend_api", "0003_alter_financesnapshot_options_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="account",
            name="username",
            field=models.CharField(
                blank=True,
                max_length=150,
                null=True,
                verbose_name="用户名",
            ),
        ),
        migrations.RunPython(
            populate_username_from_phone,
            migrations.RunPython.noop,
        ),
        migrations.AlterField(
            model_name="account",
            name="username",
            field=models.CharField(
                max_length=150,
                unique=True,
                validators=[django.contrib.auth.validators.UnicodeUsernameValidator()],
                verbose_name="用户名",
            ),
        ),
    ]
