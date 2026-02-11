"""Tests for the DuckDB-native SSIM import pipeline."""

import re
from datetime import date
from pathlib import Path

from schedules.models import get_connection
from schedules.ssim_parser import import_ssim, load_airport_reference

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
SAMPLE = str(_PROJECT_ROOT / "data" / "sample" / "test_ssim_sv.dat")
DATE_START = "2026-02-16"
DATE_END = "2026-02-23"


def _import_sv():
    """Helper: import sample file filtered to SV, Feb 16-23."""
    return import_ssim(SAMPLE, airline_filter="SV", date_start=DATE_START, date_end=DATE_END)


# --- airport reference ---


def test_airport_reference_loads():
    conn = get_connection()
    load_airport_reference(conn)
    row = conn.execute("SELECT timezone FROM airport_ref WHERE iata = 'JED'").fetchone()
    assert row is not None
    assert row[0] == "Asia/Riyadh"


# --- basic import ---


def test_basic_import():
    result = _import_sv()
    # SV flights in range:
    #   0123 daily (8) + 0124 daily (8) + 0456 MWF (4) + 0457 MWF (4)
    #   + 0789 single (1) + 0321 open-ended capped (8) + 0987 partial (4)
    #   0654 and 0655 are outside the date range → 0
    assert result["flight_count"] == 37


def test_airline_filter():
    result = _import_sv()
    conn = get_connection()
    airlines = conn.execute(
        "SELECT DISTINCT airline_designator FROM flights WHERE schedule_id = ?",
        [result["schedule_id"]],
    ).fetchall()
    assert airlines == [("SV",)]


def test_no_airline_filter_includes_all():
    result = import_ssim(SAMPLE, date_start=DATE_START, date_end=DATE_END)
    # 37 SV + 8 EK = 45
    assert result["flight_count"] == 45
    assert "EK" in result["airlines"]
    assert "SV" in result["airlines"]


# --- date filtering ---


def test_date_range_filter():
    result = _import_sv()
    conn = get_connection()
    rows = conn.execute(
        "SELECT DISTINCT departure_date FROM flights WHERE schedule_id = ? ORDER BY departure_date",
        [result["schedule_id"]],
    ).fetchall()
    for (d,) in rows:
        assert date(2026, 2, 16) <= d <= date(2026, 2, 23)


def test_day_of_week_expansion():
    """Mon/Wed/Fri series (SV 0456) should produce 4 flights in Feb 16-23."""
    result = _import_sv()
    conn = get_connection()
    count = conn.execute(
        "SELECT COUNT(*) FROM flights WHERE schedule_id = ? AND flight_number = 'SV 0456'",
        [result["schedule_id"]],
    ).fetchone()[0]
    # Feb 16 (Mon), 18 (Wed), 20 (Fri), 23 (Mon) = 4
    assert count == 4


def test_open_ended_series_capped():
    """Open-ended series (00XXX00) should not produce dates beyond date_end."""
    result = _import_sv()
    conn = get_connection()
    rows = conn.execute(
        "SELECT departure_date FROM flights WHERE schedule_id = ? AND flight_number = 'SV 0321'",
        [result["schedule_id"]],
    ).fetchall()
    assert len(rows) == 8  # daily Feb 16-23
    for (d,) in rows:
        assert d <= date(2026, 2, 23)


# --- enrichment ---


def test_timezone_enrichment():
    result = _import_sv()
    conn = get_connection()
    row = conn.execute(
        "SELECT departure_timezone, arrival_timezone FROM flights "
        "WHERE schedule_id = ? AND flight_number = 'SV 0123' LIMIT 1",
        [result["schedule_id"]],
    ).fetchone()
    assert row[0] == "Asia/Riyadh"  # JED
    assert row[1] == "Asia/Riyadh"  # RUH


def test_timezone_enrichment_cairo():
    result = _import_sv()
    conn = get_connection()
    row = conn.execute(
        "SELECT departure_timezone, arrival_timezone FROM flights "
        "WHERE schedule_id = ? AND flight_number = 'SV 0456' LIMIT 1",
        [result["schedule_id"]],
    ).fetchone()
    assert row[0] == "Asia/Riyadh"  # JED
    assert row[1] == "Africa/Cairo"  # CAI


# --- schedule record ---


def test_schedule_created():
    result = _import_sv()
    conn = get_connection()
    row = conn.execute(
        "SELECT status, created_by FROM schedules WHERE id = ?",
        [result["schedule_id"]],
    ).fetchone()
    assert row[0] == "draft"
    assert row[1] == "agent"


# --- unique_id ---


def test_unique_id_format():
    result = _import_sv()
    conn = get_connection()
    rows = conn.execute(
        "SELECT unique_id FROM flights WHERE schedule_id = ?",
        [result["schedule_id"]],
    ).fetchall()
    # Pattern: "SV 0123_16Feb26_JED_RUH"
    pattern = re.compile(r"^[A-Z0-9]{2,3} \d{4}_\d{2}[A-Z][a-z]{2}\d{2}_[A-Z]{3}_[A-Z]{3}$")
    for (uid,) in rows:
        assert pattern.match(uid), f"unique_id '{uid}' doesn't match expected pattern"


# --- return schema ---


def test_return_schema():
    result = _import_sv()
    assert "schedule_id" in result
    assert "flight_count" in result
    assert "airlines" in result
    assert "stations" in result
    assert "date_range" in result
    assert isinstance(result["flight_count"], int)
    assert isinstance(result["airlines"], list)
    assert isinstance(result["stations"], list)
    assert isinstance(result["date_range"], str)


# --- input validation ---


def test_invalid_airline_filter_raises():
    import pytest

    with pytest.raises(ValueError):
        import_ssim(SAMPLE, airline_filter="SV; DROP TABLE")


def test_missing_file_raises():
    import pytest

    with pytest.raises(FileNotFoundError):
        import_ssim("nonexistent.dat", airline_filter="SV")
