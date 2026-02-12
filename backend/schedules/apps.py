import os

from django.apps import AppConfig


class SchedulesConfig(AppConfig):
    name = "schedules"

    def ready(self):
        # Django autoreload spawns TWO processes: parent (watcher) and child
        # (server). Both call ready(). DuckDB only allows one writer.
        # RUN_MAIN is only set to "true" in the child process.
        # Skip in parent so it never touches DuckDB — child handles it.
        # For non-autoreload (--noreload, tests, wsgi), get_connection()
        # lazily creates tables on first access.
        if os.environ.get("RUN_MAIN") == "true":
            from schedules.models import create_tables

            create_tables()
