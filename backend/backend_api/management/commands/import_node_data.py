import json
import secrets
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.dateparse import parse_datetime

from backend_api.models import (
    Account,
    ApiToken,
    BackendSettings,
    FinanceSnapshot,
    FrontendUser,
)


def parsed_date(value):
    if not value:
        return None
    try:
        return parse_datetime(str(value))
    except (TypeError, ValueError):
        return None


class Command(BaseCommand):
    help = "Import existing accounts and data from the legacy Node backend JSON file."

    def add_arguments(self, parser):
        parser.add_argument(
            "--source",
            default=str(settings.BASE_DIR / "data" / "grant-backend.json"),
        )

    def handle(self, *args, **options):
        source = Path(options["source"])
        if not source.exists():
            self.stdout.write("No legacy data file found; nothing to import.")
            return
        if Account.objects.exists() or FinanceSnapshot.objects.exists() or FrontendUser.objects.exists():
            self.stdout.write("Django database already has data; legacy import skipped.")
            return
        try:
            data = json.loads(source.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            raise CommandError("Could not read the legacy data file.") from error
        if not isinstance(data, dict):
            raise CommandError("Legacy data must be a JSON object.")

        user_ids = {}
        with transaction.atomic():
            for item in data.get("users", []):
                if not isinstance(item, dict):
                    continue
                phone = str(item.get("phone") or "").strip()
                old_id = str(item.get("id") or "")
                if not phone or not old_id or len(old_id) > 32:
                    continue
                created_at = parsed_date(item.get("createdAt"))
                account = Account(
                    id=old_id,
                    username=phone,
                    phone=phone,
                    created_at=created_at or datetime.now().astimezone(),
                    legacy_salt=str(item.get("salt") or ""),
                    legacy_password_hash=str(item.get("passwordHash") or ""),
                )
                account.set_unusable_password()
                account.save()
                user_ids[old_id] = account

            for token, old_id in (data.get("tokens") or {}).items():
                user = user_ids.get(str(old_id))
                if user and token and len(token) <= 128:
                    ApiToken.objects.get_or_create(key=str(token), defaults={"user": user})

            for old_id, snapshot in (data.get("snapshots") or {}).items():
                user = user_ids.get(str(old_id))
                if user:
                    FinanceSnapshot.objects.update_or_create(
                        user=user,
                        defaults={"data": snapshot if isinstance(snapshot, dict) else {}},
                    )

            for item in data.get("frontendUsers", []):
                if not isinstance(item, dict):
                    continue
                phone = str(item.get("phone") or item.get("username") or "").strip()
                old_id = str(item.get("id") or secrets.token_hex(16))[:64]
                if not phone:
                    continue
                created_at = parsed_date(item.get("createdAt"))
                FrontendUser.objects.get_or_create(
                    phone=phone,
                    defaults={
                        "id": old_id,
                        "auth_type": "wechat" if item.get("authType") == "wechat" else "password",
                        **({"created_at": created_at} if created_at else {}),
                    },
                )

            primary_id = str(data.get("primaryUserId") or "")
            primary_user = user_ids.get(primary_id)
            if primary_user:
                BackendSettings.objects.update_or_create(
                    pk=1,
                    defaults={"primary_user": primary_user},
                )

        self.stdout.write(
            "Imported legacy data: "
            f"{len(user_ids)} account(s), "
            f"{FinanceSnapshot.objects.count()} snapshot(s), "
            f"{FrontendUser.objects.count()} frontend user(s)."
        )
