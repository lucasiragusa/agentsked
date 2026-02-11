# Handoff: Backend → Frontend (Gantt Chart)

**Date**: 2026-02-11
**From**: Channel 1 (backend)
**To**: Channel 2 (frontend)

---

## Current State

DuckDB has **4,185 Saudia (SV) flights** loaded for Feb 16–23, 2026. Each flight has full UTC timestamps and block times computed. The data is ready to be visualized.

### API Endpoints

Base URL: `http://localhost:8000/api/`

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/schedules/` | GET | List all schedules |
| `/api/schedules/{id}/` | GET | Get one schedule |
| `/api/flights/?schedule_id={id}` | GET | Flights for a schedule |

### Flight Fields Available

Every flight row includes:

| Field | Example | Use for Gantt |
|-------|---------|---------------|
| `flight_number` | `"SV 0123"` | Block label |
| `departure_station` | `"JED"` | Block label |
| `arrival_station` | `"RUH"` | Block label |
| `departure_utc` | `"2026-02-16T13:40:00Z"` | **Block start** |
| `arrival_utc` | `"2026-02-16T15:10:00Z"` | **Block end** |
| `departure_date` | `"2026-02-16"` | |
| `arrival_date` | `"2026-02-16"` | |
| `block_minutes` | `90` | Duration label |
| `aircraft_type` | `"320"` | Group subtitle |
| `tail_number` | `"HZ-AS01"` or `null` | **Gantt row (group)** |
| `rotation_id` | `"rot-001"` or `null` | Groups flights into aircraft sequences |
| `modified_by` | `"agent"` or `"human"` | Color coding |
| `is_ground_event` | `false` | Maintenance = orange |

### Important: `rotation_id` and `tail_number` are currently NULL

The rotation builder (channel 1) will populate these shortly. Until then, you can:
- Build the Gantt with mock/placeholder groupings (e.g., group by aircraft_type)
- Or wait for the rotation data — it's coming tonight

Once rotations are built, the Gantt query is:
```sql
SELECT * FROM flights
WHERE schedule_id = ? AND rotation_id IS NOT NULL
ORDER BY tail_number, departure_utc
```

### Gantt Mapping (react-calendar-timeline)

- **Groups** = distinct `tail_number` values (one row per aircraft)
- **Items** = flights, positioned by `departure_utc` (start) → `arrival_utc` (end)
- **Block label** = `flight_number` + `departure_station`→`arrival_station`
- **Color by `modified_by`**: agent edits = blue, human edits = green, maintenance = orange
- **Continuity rule**: a block can only follow another if previous `arrival_station` = next `departure_station`

### How to Run the Backend

```bash
cd channel1/backend
uv run python manage.py runserver
```

DuckDB file: `data/agentsked.duckdb` (auto-created on first run, already populated with flights).

---

## What's NOT Your Problem

- Rotation algorithm (channel 1 builds this)
- Agent runtime / tool execution (later)
- Schedule branching/merging (later)
- Data import (already done)
