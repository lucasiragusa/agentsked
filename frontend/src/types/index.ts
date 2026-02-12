export interface Flight {
  id: string
  schedule_id: string
  airline_designator: string
  flight_number: string
  service_type: string
  departure_date: string
  departure_time: string
  arrival_time: string
  departure_station: string
  arrival_station: string
  aircraft_type: string
  is_ground_event: boolean
  ground_event_type: string
  rotation_id: string | null
  tail_number: string | null
  modified_by: string
  unique_id: string
  departure_utc: string | null
  arrival_utc: string | null
  arrival_date: string | null
  block_minutes: number | null
}

export interface Schedule {
  id: string
  name: string
  parent_id: string | null
  created_by: string
  created_at: string
  status: string
  description: string
}

export interface ToolCall {
  id: string
  tool_name: string
  input: Record<string, unknown>
  output: Record<string, unknown> | null
  status: 'pending' | 'running' | 'completed' | 'failed'
}

export interface GanttGroup {
  [key: string]: unknown
  id: string
  title: string
  _aircraftType: string
  _tailNumber: string
  _isFleetHeader: boolean
  _fleetCount?: number
  _collapsed?: boolean
  _utilizationPct?: number
  _blockMinutes?: number
}

export interface GanttItem {
  [key: string]: unknown
  id: string
  group: string
  title: string
  start_time: number
  end_time: number
  canMove: boolean
  canResize: boolean
  canChangeGroup: boolean
  _flight?: Flight
  _type: 'flight' | 'ground' | 'maintenance'
  _station?: string
  _gapMinutes?: number
  _belowMinimum?: boolean
}
