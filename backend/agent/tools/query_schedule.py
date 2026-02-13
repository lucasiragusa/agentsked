import json
import re

from claude_agent_sdk import tool

SCHEMA_DOC = """
Tables available:

1. flights
   - id (VARCHAR, PK)
   - schedule_id (VARCHAR, FK to schedules)
   - airline_designator (VARCHAR, e.g. 'SV')
   - flight_number (VARCHAR, e.g. 'SV 0123')
   - service_type (VARCHAR, e.g. 'J')
   - departure_date (DATE)
   - departure_time (VARCHAR, HHMM local, e.g. '1640')
   - arrival_time (VARCHAR, HHMM local, e.g. '1535')
   - departure_station (VARCHAR, 3-letter IATA, e.g. 'JED')
   - arrival_station (VARCHAR, 3-letter IATA, e.g. 'RUH')
   - aircraft_type (VARCHAR, e.g. '32A', '321')
   - is_ground_event (BOOLEAN)
   - ground_event_type (VARCHAR)
   - rotation_id (VARCHAR, nullable)
   - tail_number (VARCHAR, nullable, e.g. 'V-321-001')
   - modified_by (VARCHAR, 'agent' or 'human')
   - unique_id (VARCHAR, e.g. 'SV0123_01Jan26_JED_RUH')
   - departure_utc (TIMESTAMPTZ, nullable)
   - arrival_utc (TIMESTAMPTZ, nullable)
   - arrival_date (DATE, nullable)
   - block_minutes (INTEGER, nullable)

2. schedules
   - id (VARCHAR, PK)
   - name (VARCHAR)
   - parent_id (VARCHAR, nullable)
   - created_by (VARCHAR)
   - created_at (TIMESTAMP)
   - status (VARCHAR: 'draft', 'committed', 'merged')
   - description (VARCHAR)

DuckDB SQL dialect. Use single quotes for strings. No initcap() — use upper()/lower().
""".strip()


@tool(
    name="query_schedule",
    description=(
        "Run a read-only SQL query against the schedule database (DuckDB). "
        "Use this to answer any analytical question about flights, schedules, "
        "aircraft, routes, rotations, etc. Only SELECT/WITH statements allowed. "
        "Results auto-limited to 200 rows.\n\n" + SCHEMA_DOC
    ),
    input_schema={
        "type": "object",
        "properties": {
            "sql": {
                "type": "string",
                "description": "SQL query (SELECT or WITH only)",
            },
        },
        "required": ["sql"],
    },
)
async def query_schedule(args):
    sql = args["sql"].strip()

    # SELECT-only guard
    first_keyword = sql.split()[0].upper() if sql else ""
    if first_keyword not in ("SELECT", "WITH"):
        return {
            "content": [
                {
                    "type": "text",
                    "text": "Error: Only SELECT or WITH queries are allowed.",
                }
            ],
            "isError": True,
        }

    # Auto-LIMIT if not present
    if not re.search(r"\bLIMIT\b", sql, re.IGNORECASE):
        sql = sql.rstrip("; \n") + " LIMIT 200"

    try:
        from schedules.models import get_connection

        conn = get_connection()
        result = conn.execute(sql)
        columns = [desc[0] for desc in result.description]
        rows = result.fetchall()

        # Format as markdown table
        if not rows:
            text = "Query returned 0 rows."
        else:
            header = "| " + " | ".join(columns) + " |"
            separator = "| " + " | ".join("---" for _ in columns) + " |"
            body_lines = []
            for row in rows:
                cells = [str(v) if v is not None else "NULL" for v in row]
                body_lines.append("| " + " | ".join(cells) + " |")
            text = "\n".join([header, separator] + body_lines)
            text += f"\n\n({len(rows)} row{'s' if len(rows) != 1 else ''}, {len(columns)} column{'s' if len(columns) != 1 else ''})"

        return {"content": [{"type": "text", "text": text}]}

    except Exception as e:
        return {
            "content": [{"type": "text", "text": f"SQL Error: {e}"}],
            "isError": True,
        }
