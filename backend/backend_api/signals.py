from django.contrib.admin.models import LogEntry
from django.contrib.contenttypes.models import ContentType
from django.contrib.sessions.models import Session
from django.db.models.signals import pre_delete
from django.dispatch import receiver

from .models import Account, FrontendUser


@receiver(pre_delete, sender=Account)
def remove_account_associated_data(sender, instance, using, **kwargs):
    FrontendUser.objects.using(using).filter(phone=instance.phone).delete()
    account_content_type = ContentType.objects.db_manager(using).get_for_model(Account)
    LogEntry.objects.using(using).filter(
        content_type_id=account_content_type.pk,
        object_id=str(instance.pk),
    ).delete()
    for session in Session.objects.using(using).iterator():
        session_user_id = session.get_decoded().get("_auth_user_id")
        if str(session_user_id or "") == str(instance.pk):
            session.delete(using=using)
