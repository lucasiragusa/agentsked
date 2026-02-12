# AgentSked

Agent-first airline scheduling and network planning workspace.

## What This Is

Airlines leave millions on the table because schedule analysis is too slow and too manual. AgentSked flips the model: agents handle the heavy lifting — rotations, fleet optimization, constraint validation — in minutes instead of hours. Humans stay in control through a clean review-and-approve interface, steering the work instead of doing the busywork. Not a copilot. A full analyst that reports to you.

**Hackathon**: Built with Opus 4.6 (Cerebral Valley + Anthropic, Feb 10-16 2026)
**Solo build** by Luca Siragusa.

---

## Code Guidelines

### Think Before Coding
- State assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### Simplicity First
- Minimum code that solves the problem. Nothing speculative.
- No features beyond what was asked. No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- If you write 200 lines and it could be 50, rewrite it.

### Surgical Changes
- Touch only what you must. Don't "improve" adjacent code.
- Match existing style, even if you'd do it differently.
- Every changed line should trace directly to the request.
- Remove imports/variables/functions that YOUR changes made unused, not pre-existing dead code.

### Goal-Driven Execution
- Transform tasks into verifiable goals with clear success criteria.
- For multi-step tasks, state a brief plan with verification checks.
- Loop until verified. Weak criteria ("make it work") require clarification — ask.

### Test Everything Verifiable
- Every tool output, schedule edit, constraint check, and data transformation must have tests.
- Write the test first when fixing bugs (reproduce, then fix).
- Agent tools especially: test that inputs produce deterministic, expected outputs.
- Run tests before declaring any task complete.

### Self-Correcting Knowledge
- When something goes wrong due to a missing clarification, wrong assumption, or domain misunderstanding: **write the learning back to this CLAUDE.md** file so the mistake doesn't happen again.
- Keep learnings in the "Learnings" section at the bottom of this file.
- This applies to all agents working in any channel.

---

## Architecture

```
React + TypeScript (frontend)
    ↕ REST + WebSocket (SSE for agent streaming)
Django + DRF (backend API)
    ↕ ClaudeSDKClient + custom @tool MCP tools
    ↕ Django ORM → DuckDB
Schedule Data (DuckDB)
```

### Tech Stack
- **Backend**: Python 3.12+, Django 5.x, Django REST Framework, DuckDB
- **Frontend**: React 18+, TypeScript, Vite
- **UI**: MUI (layout, panels, buttons, agent console), AG Grid (schedule table)
- **Rotation Chart**: react-calendar-timeline (groups=aircraft, items=flights, custom itemRenderer for flight blocks)
- **Styling**: Tailwind CSS as default; complement with plain CSS only when Tailwind can't express it (e.g., library overrides, complex animations). Never mix CSS-in-JS with Tailwind.
- **Agent Runtime**: `claude-agent-sdk` (Python), custom MCP tools via `@tool` decorator
- **Database**: DuckDB for schedule data (large SSIM files, fast analytics)

---

## Data Model

### Flight (core entity)
One instance = one flight on one specific date. Also used for ground events (maintenance).

```python
class Flight:
    id: str                    # UUID
    schedule_id: str           # FK to Schedule/Scenario
    airline_designator: str    # "SV"
    flight_number: str         # "SV 0123"
    service_type: str          # "J"
    departure_date: date       # specific date (expanded from series)
    departure_time: str        # "1640" (HHMM local)
    arrival_time: str          # "1535" (HHMM local)
    departure_station: str     # "JED" (3-letter IATA)
    arrival_station: str       # "RUH"
    aircraft_type: str         # "32A"
    is_ground_event: bool      # False for flights, True for maintenance
    ground_event_type: str     # "maintenance", "ferry", etc.
    rotation_id: str | None    # FK to rotation/aircraft assignment
    tail_number: str | None    # Assigned aircraft tail
    modified_by: str           # "agent" | "human" — attribution tracking
    unique_id: str             # "SV0123_01Jan26_JED_RUH" (derived)
```

### Schedule / Scenario
A named snapshot of flights. Supports branching (like git).

```python
class Schedule:
    id: str                    # UUID
    name: str                  # "Base Schedule", "Fleet -1 Option A"
    parent_id: str | None      # FK to parent schedule (for branching)
    created_by: str            # "agent" | "human"
    created_at: datetime
    status: str                # "draft" | "committed" | "merged"
    description: str
```

### Constraint Config
JSON stored in DB, editable via natural language.

```json
{
  "min_ground_time": {"A320": 45, "A321": 50, "default": 60},
  "curfews": [
    {"station": "LHR", "no_departures_after": "23:00", "no_arrivals_before": "06:00"}
  ],
  "maintenance": {
    "A320": {"interval_days": 5, "duration_hours": 48, "stations": ["JED", "RUH"]}
  },
  "connections": {
    "min_connect_time_minutes": 60,
    "max_circuity_ratio": 1.4,
    "self_connect_only": true
  }
}
```

---

## Agent Tools (MCP, strict typed contracts)

All tools return artifact IDs, not raw data. Agent references IDs in subsequent calls.

### 1. `read_ssim`
Parse SSIM Type 3 records, expand series into individual flights, load into schedule.
- **Input**: `{file_path: str, airline_filter: str?, date_start: str?, date_end: str?}`
- **Output**: `{schedule_id: str, flight_count: int, airlines: list[str], stations: list[str], date_range: str}`

### 2. `build_rotations`
Assign flights to aircraft rotations using specified strategy.
- **Input**: `{schedule_id: str, strategy: "LIFO" | "FIFO", aircraft_type: str?}`
- **Output**: `{schedule_id: str, rotation_count: int, aircraft_count: int, unrotated_flights: list[str], utilization_pct: float}`

### 3. `edit_schedule`
Make atomic edits to a schedule (retime, cancel, add, swap aircraft).
- **Input**: `{schedule_id: str, edits: list[Edit]}` where Edit = `{flight_id: str, action: "retime"|"cancel"|"add"|"swap_aircraft"|"change_equipment", params: dict}`
- **Output**: `{schedule_id: str, applied_count: int, failed: list[{flight_id, reason}], constraint_violations: list[str]}`

### 4. `compare_schedules`
Diff two schedules, returns structured comparison.
- **Input**: `{base_schedule_id: str, new_schedule_id: str}`
- **Output**: `{changes: list[Change], summary: {new: int, cancelled: int, retimed: int, equipment_change: int, total: int}}`

### 5. `analyze_connections`
Find passenger connection opportunities/breaks in a schedule.
- **Input**: `{schedule_id: str, hub_stations: list[str]?, min_connect_minutes: int?, max_connect_minutes: int?, max_circuity: float?}`
- **Output**: `{connections: list[Connection], total: int, broken: list[Connection]}`

### 6. `validate_constraints`
Check a schedule against the constraint config.
- **Input**: `{schedule_id: str, constraint_config_id: str?}`
- **Output**: `{valid: bool, violations: list[{flight_id, rule, details}], warnings: list[str]}`

### 7. `branch_schedule`
Create a new scenario branch from an existing schedule.
- **Input**: `{source_schedule_id: str, name: str, description: str?}`
- **Output**: `{schedule_id: str, name: str, parent_id: str}`

### 8. `merge_schedule`
Merge a scenario into target schedule.
- **Input**: `{source_schedule_id: str, target_schedule_id: str}`
- **Output**: `{schedule_id: str, changes_applied: int, conflicts: list[str]}`

### 9. `update_constraints`
Update the constraint config (from natural language or direct JSON).
- **Input**: `{constraint_config_id: str?, updates: dict}`
- **Output**: `{constraint_config_id: str, updated_rules: list[str]}`

---

## UI Layout

Three-pane layout:
1. **Agent Console** (right dock, always visible, overlayable) — chat interface: prompts, agent reasoning, tool calls as collapsible cards, results
2. **Schedule Workspace** (main area) — toggle between:
   - **Table View**: flight data grid with sorting/filtering
   - **Gantt View**: rows = aircraft tails, blocks = flights with station labels. Color: agent edits (blue), human edits (green), maintenance (orange). Live updates as agent works.
3. **Diff/Compare View** (toggled) — side-by-side table: base left, new right, change type badges (NEW, CNL, TIM, EQT, MIX)

Gantt rules:
- A block can only follow another if previous arrival station = next departure station
- Maintenance blocks shown differently, same continuity rules

---

## Demo Flow (3 minutes)

1. **Hook** (0:00-0:20): "Today's tools are built for humans. AgentSked is built for agents."
2. **Import** (0:20-0:50): Load SSIM → filter Saudia + one week → table populates
3. **Rotate** (0:50-1:20): "Build rotations, LIFO" → Gantt populates live → fleet count + orphan report
4. **Optimize** (1:20-1:50): "Reduce fleet by 1, preserve connections" → 2-3 parallel scenarios → diff
5. **Maintenance** (1:50-2:15): "Build A320 maintenance program" → validates, proposes swaps → Gantt updates
6. **New Route** (2:15-2:40): "Add JED-LIS daily, 3 funding options" → trade-off comparison
7. **Review** (2:40-3:00): Human reviews diff → merge → "What took hours, done in minutes"

---

## Git & Worktree Strategy

- `_repo/` — bare git repo
- `channel1/` — primarily backend (Django, tools, agent runtime)
- `channel2/` — primarily frontend (React, components, UI)
- `channel3/` — primarily integration, demo scripts, data, video prep
- Branches: `main` (stable), `develop` (integration), feature branches per channel
- Merge discipline: feature → develop → main
- Channels prefer their own files but may touch others (resolve conflicts at merge)

---

## What We Do NOT Build

- No crew scheduling
- No revenue/demand modeling
- No real optimization solver (CP/MIP) — heuristics only
- No multi-airline support per session
- No authentication/login
- No mobile responsiveness

---

## Learnings

(Append learnings here when mistakes or clarifications arise. Each entry should be a single line with date prefix.)

<!-- Example: 2026-02-10: SSIM times are always local, not UTC. Don't convert. -->
2026-02-11: When user says "open <path>", run `open <path>` in bash to open in Finder — don't just list contents.
2026-02-11: DuckDB does NOT have `initcap()`. Use `upper()`/`lower()` for case conversion. DuckDB's `strptime('%b')` is case-insensitive for month abbreviations, so no conversion needed for SSIM dates.
2026-02-12: Always check `.worktree-info` at the repo root for correct ports. Each worktree/channel has its own FRONTEND_PORT and BACKEND_PORT. Do NOT hardcode ports — read them from `.worktree-info`. Channel2 uses frontend=3042, backend=8042.
2026-02-12: DuckDB allows only ONE writer process. Django autoreload spawns two processes that both call `apps.ready()`. Use `--noreload` when running the dev server, or catch `duckdb.IOException` in `apps.py:ready()`. Each worktree has its own `data/agentsked.duckdb` — copy from channel1 if empty.
2026-02-12: Flight data fields from API: `departure_utc`/`arrival_utc` are ISO 8601 strings ("2026-02-15T21:05:00Z"), `block_minutes` is int, `rotation_id` and `tail_number` are set after rotation building. Aircraft types: "321", "32A" (=A320). Tail format: "V-321-001".
