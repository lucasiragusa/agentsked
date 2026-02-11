import os

from django.apps import AppConfig


class SchedulesConfig(AppConfig):
    name = "schedules"

    def ready(self):
        # With autoreload, Django spawns two processes. Only create tables
        # in the child (RUN_MAIN=true) to avoid DuckDB lock conflicts.
        # In production/tests (no RUN_MAIN set), always run.
        if os.environ.get("RUN_MAIN", "true") == "true":
            from schedules.models import _migrate_flights_table, create_tables

            create_tables()
            _migrate_flights_table()
