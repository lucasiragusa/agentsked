import threading
import uuid

import duckdb
from django.conf import settings


_local = threading.local()


def get_connection() -> duckdb.DuckDBPyConnection:
    """Get a thread-local DuckDB connection (singleton per thread)."""
    if not hasattr(_local, "conn") or _local.conn is None:
        settings.DUCKDB_PATH.parent.mkdir(parents=True, exist_ok=True)
        _local.conn = duckdb.connect(str(settings.DUCKDB_PATH))
    return _local.conn


def create_tables():
    """Create schedules and flights tables if they don't exist."""
    conn = get_connection()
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


def new_id() -> str:
    return str(uuid.uuid4())
