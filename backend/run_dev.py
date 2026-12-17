import argparse
import os


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default=os.environ.get("HOST", "0.0.0.0"))
    parser.add_argument("--port", default=os.environ.get("PORT", "8000"))
    args = parser.parse_args()

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    import django

    django.setup()

    from django.core.management import call_command

    call_command("migrate", interactive=False)
    call_command("import_node_data")
    call_command("runserver", f"{args.host}:{args.port}", use_reloader=False)


if __name__ == "__main__":
    main()
