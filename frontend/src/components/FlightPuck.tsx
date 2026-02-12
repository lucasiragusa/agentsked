import React from 'react'
import Tooltip from '@mui/material/Tooltip'
import type { GanttItem } from '../types'

const CHANGE_COLORS: Record<string, string> = {
  agent: '#2D7FF9',
  human: '#00CC88',
  maintenance: '#FF8C42',
}

// react-calendar-timeline beta puts `key` in getItemProps() return value.
// React 19 forbids spreading `key` into JSX. Strip it out.
function stripKey(props: Record<string, unknown>): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { key, title, ...rest } = props
  return rest
}

interface FlightPuckProps {
  item: GanttItem
  itemContext: {
    dimensions: { left: number; top: number; width: number; height: number }
    selected: boolean
    dragging: boolean | null
    width: number
  }
  getItemProps: (overrideProps?: Record<string, unknown>) => Record<string, unknown>
}

function FlightPuckInner({ item, itemContext, getItemProps }: FlightPuckProps) {
  const { dimensions, selected } = itemContext
  const width = dimensions.width

  const flight = item._flight
  const isMaintenance = item._type === 'maintenance'
  const modifiedBy = flight?.modified_by ?? 'agent'
  const stripeColor = isMaintenance ? CHANGE_COLORS.maintenance : (CHANGE_COLORS[modifiedBy] ?? CHANGE_COLORS.agent)

  const bg = isMaintenance
    ? 'linear-gradient(135deg, #5a3a1a, #6b4423)'
    : 'linear-gradient(135deg, #2a3f5f, #2a4a6f)'

  // Adaptive text — hide when narrow to reduce clutter at wide zoom
  let label = ''
  if (width > 140) {
    label = `${flight?.flight_number ?? ''} ${flight?.departure_station ?? ''}-${flight?.arrival_station ?? ''}`
  } else if (width > 80) {
    label = `${flight?.departure_station ?? ''}-${flight?.arrival_station ?? ''}`
  }
  // width <= 80: no text, clean colored puck

  // Tooltip content
  const tooltipLines: string[] = []
  if (flight) {
    if (flight.flight_number) tooltipLines.push(flight.flight_number)
    tooltipLines.push(`${flight.departure_station} → ${flight.arrival_station}`)
    if (flight.departure_time && flight.arrival_time) {
      tooltipLines.push(`${flight.departure_time.slice(0, 2)}:${flight.departure_time.slice(2)} – ${flight.arrival_time.slice(0, 2)}:${flight.arrival_time.slice(2)}`)
    }
    if (flight.block_minutes) {
      const h = Math.floor(flight.block_minutes / 60)
      const m = flight.block_minutes % 60
      tooltipLines.push(`${h}h${String(m).padStart(2, '0')}m`)
    }
    if (flight.aircraft_type) tooltipLines.push(flight.aircraft_type)
  }

  const puck = (
    <div
      {...stripKey(getItemProps({
        style: {
          background: bg,
          border: selected ? '1px solid #00E5CC' : '1px solid rgba(255,255,255,0.12)',
          borderRadius: '4px',
          overflow: 'hidden',
          height: dimensions.height,
          display: 'flex',
          flexDirection: 'column' as const,
          cursor: 'grab',
          boxShadow: selected ? '0 0 10px rgba(0,229,204,0.4), 0 2px 8px rgba(0,229,204,0.2)' : undefined,
        },
      }))}
      className={`flight-puck${selected ? ' flight-puck-selected' : ''}`}
    >
      {label ? (
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '0 4px',
          overflow: 'hidden',
        }}>
          <span style={{
            fontSize: width > 120 ? '11px' : '10px',
            fontFamily: '"IBM Plex Mono", monospace',
            color: '#E8ECF4',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            fontWeight: 500,
            letterSpacing: '0.02em',
          }}>
            {label}
          </span>
        </div>
      ) : (
        <div style={{ flex: 1 }} />
      )}
      {/* Bottom stripe — change indicator */}
      <div style={{
        height: '3px',
        background: stripeColor,
        borderRadius: '0 0 3px 3px',
        flexShrink: 0,
      }} />
    </div>
  )

  if (tooltipLines.length === 0) return puck

  return (
    <Tooltip
      title={tooltipLines.join(' · ')}
      arrow
      placement="top"
      enterDelay={300}
      leaveDelay={0}
      slotProps={{
        tooltip: {
          sx: {
            fontFamily: '"IBM Plex Mono", monospace',
            fontSize: '11px',
            background: '#1a2340',
            border: '1px solid rgba(255,255,255,0.1)',
            maxWidth: 300,
          },
        },
        arrow: {
          sx: { color: '#1a2340' },
        },
      }}
    >
      {puck}
    </Tooltip>
  )
}

const FlightPuck = React.memo(FlightPuckInner)
export default FlightPuck
