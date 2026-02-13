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

// --- Agent SSE message types ---

export interface AgentTextBlock {
  type: 'text'
  text: string
}

export interface AgentThinkingBlock {
  type: 'thinking'
  thinking: string
}

export interface AgentToolUseBlock {
  type: 'tool_use'
  id: string
  name: string
  input: Record<string, unknown>
}

export interface AgentToolResultBlock {
  type: 'tool_result'
  tool_use_id: string
  content: string
  is_error: boolean
}

export type AgentContentBlock =
  | AgentTextBlock
  | AgentThinkingBlock
  | AgentToolUseBlock
  | AgentToolResultBlock

export interface AgentAssistantMessage {
  type: 'assistant'
  content: AgentContentBlock[]
  model: string
}

export interface AgentResultMessage {
  type: 'result'
  subtype: string
  is_error: boolean
  result: string | null
  duration_ms: number
  num_turns: number
  total_cost_usd: number | null
}

export interface AgentErrorMessage {
  type: 'error'
  message: string
}

export type AgentSSEMessage =
  | AgentAssistantMessage
  | AgentResultMessage
  | AgentErrorMessage

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  blocks: AgentContentBlock[]
  timestamp: number
}

// --- Gantt types ---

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
