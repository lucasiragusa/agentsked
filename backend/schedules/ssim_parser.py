"""DuckDB-native SSIM import pipeline.

Reads SSIM Type 3 records, expands date series into individual flights,
enriches with timezone data from airportsdata, and persists to DuckDB.
Everything stays in SQL — no pandas, no Python Flight objects during import.
"""

import os
import re
from datetime import date

import airportsdata
import duckdb

from schedules.models import get_connection, new_id


def load_airport_reference(conn: duckdb.DuckDBPyConnection) -> None:
    """Load airportsdata IATA reference into a DuckDB temp table."""
    airports = airportsdata.load("IATA")
    rows = [
        (
            code,
            data.get("tz", ""),
            data.get("city", ""),
            data.get("country", ""),
            data.get("icao", ""),
            data.get("name", ""),
            float(data.get("lat", 0.0)),
            float(data.get("lon", 0.0)),
        )
        for code, data in airports.items()
    ]
    conn.execute("DROP TABLE IF EXISTS airport_ref")
    conn.execute("""
        CREATE TEMP TABLE airport_ref (
            iata VARCHAR PRIMARY KEY,
            timezone VARCHAR,
            city VARCHAR,
            country VARCHAR,
            icao VARCHAR,
            name VARCHAR,
            lat DOUBLE,
            lon DOUBLE
        )
    """)
    conn.executemany("INSERT INTO airport_ref VALUES (?, ?, ?, ?, ?, ?, ?, ?)", rows)


def _parse_date_sql(col: str) -> str:
    """SQL expression to parse SSIM date (e.g. '16FEB26') into DATE.

    DuckDB strptime is case-insensitive for %b month abbreviations.
    """
    return f"strptime({col}, '%d%b%y')::DATE"


def import_ssim(
    file_path: str,
    airline_filter: str | None = None,
    date_start: str | None = None,
    date_end: str | None = None,
    schedule_name: str | None = None,
    conn: duckdb.DuckDBPyConnection | None = None,
) -> dict:
    """Import SSIM file into DuckDB flights table.

    Args:
        file_path: Path to SSIM .dat file.
        airline_filter: 2-3 char airline code (e.g. "SV").
        date_start: Start date ISO format (YYYY-MM-DD).
        date_end: End date ISO format (YYYY-MM-DD).
        schedule_name: Name for the created schedule.
        conn: Optional DuckDB connection (uses default if None).

    Returns:
        Dict with schedule_id, flight_count, airlines, stations, date_range.
    """
    # --- Input validation ---
    if airline_filter and not re.match(r"^[A-Za-z0-9]{2,3}$", airline_filter):
        raise ValueError(f"Invalid airline_filter: {airline_filter}")
    if date_start:
        date.fromisoformat(date_start)
    if date_end:
        date.fromisoformat(date_end)

    file_path = os.path.abspath(file_path)
    if not os.path.isfile(file_path):
        raise FileNotFoundError(f"SSIM file not found: {file_path}")

    if conn is None:
        conn = get_connection()

    ds = date_start or "1900-01-01"
    de = date_end or "2099-12-31"

    # --- Create schedule record ---
    schedule_id = new_id()
    sname = schedule_name or f"SSIM Import {airline_filter or 'ALL'}"
    conn.execute(
        "INSERT INTO schedules (id, name, created_by, status, description) "
        "VALUES (?, ?, 'agent', 'draft', ?)",
        [schedule_id, sname, f"Imported from {os.path.basename(file_path)}"],
    )

    # --- Load airport reference for timezone enrichment ---
    load_airport_reference(conn)

    # --- Build SQL pipeline ---
    safe_path = file_path.replace("'", "''")

    # Conditional airline filter clause + params
    if airline_filter:
        airline_clause = "AND UPPER(TRIM(airline_designator)) = ?"
        airline_params = [airline_filter.upper()]
    else:
        airline_clause = ""
        airline_params = []

    eff_expr = _parse_date_sql("eff_date_raw")
    dis_expr = _parse_date_sql("dis_date_raw")

    sql = f"""
    WITH raw_lines AS (
        SELECT column0 AS line
        FROM read_csv('{safe_path}',
            delim = E'\\x1f',
            header = false,
            auto_detect = false,
            columns = {{'column0': 'VARCHAR'}})
        WHERE length(column0) >= 75
          AND substr(column0, 1, 1) = '3'
    ),
    ssim_fields AS (
        SELECT
            TRIM(substr(line, 2, 1))  AS operational_suffix,
            TRIM(substr(line, 3, 3))  AS airline_designator,
            TRIM(substr(line, 6, 4))  AS flight_number_raw,
            TRIM(substr(line, 10, 2)) AS itinerary_variation_id,
            TRIM(substr(line, 12, 2)) AS leg_sequence_number,
            COALESCE(NULLIF(TRIM(substr(line, 14, 1)), ''), 'J') AS service_type,
            TRIM(substr(line, 15, 7)) AS eff_date_raw,
            TRIM(substr(line, 22, 7)) AS dis_date_raw,
            substr(line, 29, 7)       AS days_of_operation,
            TRIM(substr(line, 37, 3)) AS departure_station,
            TRIM(substr(line, 44, 4)) AS departure_time_ac,
            TRIM(substr(line, 48, 5)) AS departure_utc_variation,
            TRIM(substr(line, 53, 2)) AS departure_terminal,
            TRIM(substr(line, 55, 3)) AS arrival_station,
            TRIM(substr(line, 58, 4)) AS arrival_time_ac,
            TRIM(substr(line, 66, 5)) AS arrival_utc_variation,
            TRIM(substr(line, 71, 2)) AS arrival_terminal,
            TRIM(substr(line, 73, 3)) AS aircraft_type,
            TRIM(substr(line, 138, 2)) AS onward_airline,
            TRIM(substr(line, 140, 5)) AS onward_flight_number,
            TRIM(substr(line, 145, 4)) AS onward_rotation_layover,
            TRIM(substr(line, 149, 1)) AS onward_operational_suffix,
            TRIM(substr(line, 173, 20)) AS aircraft_configuration
        FROM raw_lines
    ),
    filtered AS (
        SELECT *,
            {eff_expr} AS eff_date,
            CASE
                WHEN dis_date_raw LIKE '00___00' OR TRIM(dis_date_raw) = ''
                    THEN ?::DATE
                ELSE {dis_expr}
            END AS dis_date
        FROM ssim_fields
        WHERE length(eff_date_raw) = 7
            AND service_type = 'J'
            AND aircraft_type != 'RFS'
            AND onward_operational_suffix = ''
            {airline_clause}
    ),
    date_overlap AS (
        SELECT * FROM filtered
        WHERE eff_date <= ?::DATE AND dis_date >= ?::DATE
    ),
    date_range AS (
        SELECT unnest(generate_series(?::DATE, ?::DATE, INTERVAL 1 DAY)) AS d
    ),
    expanded AS (
        SELECT
            s.*,
            dr.d AS departure_date
        FROM date_overlap s
        JOIN date_range dr
            ON dr.d >= s.eff_date
            AND dr.d <= s.dis_date
            AND substr(s.days_of_operation, isodow(dr.d), 1) NOT IN ('.', ' ')
    ),
    enriched AS (
        SELECT
            e.*,
            -- IANA timezone (DST-safe), fallback to SSIM offset via Etc/GMT
            COALESCE(
                NULLIF(dep_apt.timezone, ''),
                'Etc/GMT' || CASE WHEN e.departure_utc_variation[1] = '+' THEN '-' ELSE '+' END
                    || CAST(CAST(substr(e.departure_utc_variation, 2, 2) AS INT) AS VARCHAR)
            ) AS departure_timezone,
            COALESCE(
                NULLIF(arr_apt.timezone, ''),
                'Etc/GMT' || CASE WHEN e.arrival_utc_variation[1] = '+' THEN '-' ELSE '+' END
                    || CAST(CAST(substr(e.arrival_utc_variation, 2, 2) AS INT) AS VARCHAR)
            ) AS arrival_timezone
        FROM expanded e
        LEFT JOIN airport_ref dep_apt ON dep_apt.iata = e.departure_station
        LEFT JOIN airport_ref arr_apt ON arr_apt.iata = e.arrival_station
    ),
    with_utc AS (
        SELECT
            enriched.*,
            make_timestamp(
                EXTRACT(year FROM departure_date)::INT,
                EXTRACT(month FROM departure_date)::INT,
                EXTRACT(day FROM departure_date)::INT,
                CAST(substr(departure_time_ac, 1, 2) AS INT),
                CAST(substr(departure_time_ac, 3, 2) AS INT),
                0.0
            ) AT TIME ZONE departure_timezone AS dep_utc,
            make_timestamp(
                EXTRACT(year FROM departure_date)::INT,
                EXTRACT(month FROM departure_date)::INT,
                EXTRACT(day FROM departure_date)::INT,
                CAST(substr(arrival_time_ac, 1, 2) AS INT),
                CAST(substr(arrival_time_ac, 3, 2) AS INT),
                0.0
            ) AT TIME ZONE arrival_timezone AS arr_utc_candidate
        FROM enriched
    ),
    with_block AS (
        SELECT
            with_utc.*,
            dep_utc AS departure_utc_ts,
            CASE WHEN arr_utc_candidate <= dep_utc
                 THEN arr_utc_candidate + INTERVAL 1 DAY
                 ELSE arr_utc_candidate
            END AS arrival_utc_ts,
            DATEDIFF('minute', dep_utc,
                CASE WHEN arr_utc_candidate <= dep_utc
                     THEN arr_utc_candidate + INTERVAL 1 DAY
                     ELSE arr_utc_candidate
                END) AS block_min,
            -- arrival date in local time at arrival station
            CAST((CASE WHEN arr_utc_candidate <= dep_utc
                       THEN arr_utc_candidate + INTERVAL 1 DAY
                       ELSE arr_utc_candidate
                  END) AT TIME ZONE arrival_timezone AS DATE) AS arr_date
        FROM with_utc
    )
    INSERT INTO flights (
        id, schedule_id, airline_designator, flight_number, service_type,
        departure_date, departure_time, arrival_time,
        departure_station, arrival_station, aircraft_type,
        is_ground_event, ground_event_type, rotation_id, tail_number,
        modified_by, unique_id,
        departure_terminal, arrival_terminal,
        departure_utc_variation, arrival_utc_variation,
        departure_timezone, arrival_timezone,
        aircraft_configuration, itinerary_variation_id, leg_sequence_number,
        operational_suffix, onward_airline, onward_flight_number,
        onward_rotation_layover, onward_operational_suffix,
        departure_utc, arrival_utc, arrival_date, block_minutes
    )
    SELECT
        uuid()::VARCHAR,
        ?,
        airline_designator,
        airline_designator || ' ' || flight_number_raw,
        service_type,
        departure_date,
        departure_time_ac,
        arrival_time_ac,
        departure_station,
        arrival_station,
        aircraft_type,
        FALSE,
        '',
        NULL,
        NULL,
        'agent',
        airline_designator || ' ' || flight_number_raw || '_'
            || strftime(departure_date, '%d%b%y') || '_'
            || departure_station || '_' || arrival_station,
        departure_terminal,
        arrival_terminal,
        departure_utc_variation,
        arrival_utc_variation,
        departure_timezone,
        arrival_timezone,
        aircraft_configuration,
        itinerary_variation_id,
        leg_sequence_number,
        operational_suffix,
        onward_airline,
        onward_flight_number,
        onward_rotation_layover,
        onward_operational_suffix,
        departure_utc_ts,
        arrival_utc_ts,
        arr_date,
        block_min
    FROM with_block
    """

    # Parameter order matches ? placeholders in the SQL:
    # 1: de  (default dis_date for open-ended series)
    # 2: airline_filter.upper()  (if airline_filter provided)
    # 3: de  (date_overlap: eff_date <= date_end)
    # 4: ds  (date_overlap: dis_date >= date_start)
    # 5: ds  (generate_series start)
    # 6: de  (generate_series end)
    # 7: schedule_id  (INSERT target)
    params = [de] + airline_params + [de, ds, ds, de, schedule_id]
    conn.execute(sql, params)

    # --- Query summary stats ---
    stats = conn.execute(
        """
        SELECT COUNT(*),
               list(DISTINCT airline_designator ORDER BY airline_designator),
               MIN(departure_date)::VARCHAR,
               MAX(departure_date)::VARCHAR
        FROM flights WHERE schedule_id = ?
        """,
        [schedule_id],
    ).fetchone()

    stations_row = conn.execute(
        """
        SELECT list(DISTINCT station ORDER BY station)
        FROM (
            SELECT departure_station AS station FROM flights WHERE schedule_id = ?
            UNION
            SELECT arrival_station AS station FROM flights WHERE schedule_id = ?
        ) t
        """,
        [schedule_id, schedule_id],
    ).fetchone()

    return {
        "schedule_id": schedule_id,
        "flight_count": stats[0],
        "airlines": stats[1] or [],
        "stations": stations_row[0] or [],
        "date_range": f"{stats[2] or ds} to {stats[3] or de}",
    }
