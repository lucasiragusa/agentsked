import pytest

from schedules.models import _local, create_tables, get_connection


@pytest.fixture(autouse=True)
def setup_duckdb(settings, tmp_path):
    """Use a temporary DuckDB for each test."""
    settings.DUCKDB_PATH = tmp_path / "test.duckdb"
    # Reset thread-local connection so get_connection() creates a fresh one
    _local.conn = None
    create_tables()
    yield
    conn = get_connection()
    conn.close()
    _local.conn = None
