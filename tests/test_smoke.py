import django
from django.test import RequestFactory

from schedules.models import create_tables, get_connection


def test_django_boots():
    """Django app loads without errors."""
    django.setup()


def test_duckdb_creates_tables():
    """DuckDB creates schedules and flights tables."""
    conn = get_connection()
    tables = conn.execute("SHOW TABLES").fetchall()
    table_names = [t[0] for t in tables]
    assert "schedules" in table_names
    assert "flights" in table_names


def test_schedules_api_returns_200():
    """Schedules API returns 200."""
    from schedules.views import ScheduleViewSet

    factory = RequestFactory()
    request = factory.get("/api/schedules/")
    view = ScheduleViewSet.as_view({"get": "list"})
    response = view(request)
    assert response.status_code == 200


def test_flights_api_returns_200():
    """Flights API returns 200."""
    from schedules.views import FlightViewSet

    factory = RequestFactory()
    request = factory.get("/api/flights/")
    view = FlightViewSet.as_view({"get": "list"})
    response = view(request)
    assert response.status_code == 200
