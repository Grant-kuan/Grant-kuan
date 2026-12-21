# Generated: 为快照表 updated_at 增加排序索引，避免后台列表 filesort 物化大 JSON 触发 1038。

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("backend_api", "0006_account_nickname"),
    ]

    operations = [
        migrations.AddIndex(
            model_name="financesnapshot",
            index=models.Index(fields=["updated_at"], name="idx_updated_at"),
        ),
    ]
