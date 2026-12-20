# Generated for account nickname field

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('backend_api', '0005_account_openid_account_unionid_alter_account_phone'),
    ]

    operations = [
        migrations.AddField(
            model_name='account',
            name='nickname',
            field=models.CharField(blank=True, default='', max_length=32, verbose_name='昵称'),
        ),
    ]
