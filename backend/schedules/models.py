import threading
import uuid

import duckdb
from django.conf import settings


_local = threading.local()
_tables_ensured = False


def get_connection() -> duckdb.DuckDBPyConnection:
    """Get a thread-local DuckDB connection (singleton per thread)."""
    global _tables_ensured
    if not hasattr(_local, "conn") or _local.conn is None:
        settings.DUCKDB_PATH.parent.mkdir(parents=True, exist_ok=True)
        _local.conn = duckdb.connect(str(settings.DUCKDB_PATH))
        if not _tables_ensured:
            _ensure_tables(_local.conn)
            _tables_ensured = True
    return _local.conn


def _ensure_tables(conn: duckdb.DuckDBPyConnection) -> None:
    """Lazily create tables + migrate on first connection."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS schedules (
            id VARCHAR PRIMARY KEY,
            name VARCHAR NOT NULL,
            parent_id VARCHAR,
            created_by VARCHAR NOT NULL DEFAULT 'human',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            status VARCHAR NOT NULL DEFAULT 'draft',
            description VARCHAR DEFAULT ''
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS flights (
            id VARCHAR PRIMARY KEY,
            schedule_id VARCHAR NOT NULL,
            airline_designator VARCHAR NOT NULL,
            flight_number VARCHAR NOT NULL,
            service_type VARCHAR DEFAULT 'J',
            departure_date DATE NOT NULL,
            departure_time VARCHAR NOT NULL,
            arrival_time VARCHAR NOT NULL,
            departure_station VARCHAR NOT NULL,
            arrival_station VARCHAR NOT NULL,
            aircraft_type VARCHAR DEFAULT '',
            is_ground_event BOOLEAN DEFAULT FALSE,
            ground_event_type VARCHAR DEFAULT '',
            rotation_id VARCHAR,
            tail_number VARCHAR,
            modified_by VARCHAR NOT NULL DEFAULT 'agent',
            unique_id VARCHAR NOT NULL
        )
    """)
    new_columns = [
        ("departure_terminal", "VARCHAR DEFAULT ''"),
        ("arrival_terminal", "VARCHAR DEFAULT ''"),
        ("departure_utc_variation", "VARCHAR DEFAULT ''"),
        ("arrival_utc_variation", "VARCHAR DEFAULT ''"),
        ("departure_timezone", "VARCHAR DEFAULT ''"),
        ("arrival_timezone", "VARCHAR DEFAULT ''"),
        ("aircraft_configuration", "VARCHAR DEFAULT ''"),
        ("itinerary_variation_id", "VARCHAR DEFAULT ''"),
        ("leg_sequence_number", "VARCHAR DEFAULT ''"),
        ("operational_suffix", "VARCHAR DEFAULT ''"),
        ("onward_airline", "VARCHAR DEFAULT ''"),
        ("onward_flight_number", "VARCHAR DEFAULT ''"),
        ("onward_rotation_layover", "VARCHAR DEFAULT ''"),
        ("onward_operational_suffix", "VARCHAR DEFAULT ''"),
        ("departure_utc", "TIMESTAMPTZ"),
        ("arrival_utc", "TIMESTAMPTZ"),
        ("arrival_date", "DATE"),
        ("block_minutes", "INTEGER"),
    ]
    for col_name, col_def in new_columns:
        conn.execute(f"ALTER TABLE flights ADD COLUMN IF NOT EXISTS {col_name} {col_def}")


def create_tables():
    """Create tables via get_connection() which handles it lazily."""
    get_connection()


def new_id() -> str:
    return str(uuid.uuid4())
