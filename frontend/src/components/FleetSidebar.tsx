import React from 'react'
import type { GanttGroup } from '../types'

interface FleetSidebarProps {
  group: GanttGroup
  onToggleFleet?: () => void
  onSelectRow?: () => void
}

function FleetSidebarInner({ group, onToggleFleet, onSelectRow }: FleetSidebarProps) {
  if (group._isFleetHeader) {
    const collapsed = group._collapsed
    const count = group._fleetCount ?? 0
    const avgUtil = group._utilizationPct ?? 0

    return (
      <div
        className="fleet-header-row"
        onClick={onToggleFleet}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          height: '100%',
          padding: '0 10px',
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '11px',
          cursor: 'pointer',
        }}
      >
        <span style={{ color: '#00E5CC', fontSize: '10px', width: '12px' }}>
          {collapsed ? '▶' : '▼'}
        </span>
        <span style={{ color: '#E8ECF4', fontWeight: 600, fontSize: '12px' }}>
          {group.title as string}
        </span>
        <span style={{ color: '#5A6478', fontSize: '10px' }}>
          {count} ac
        </span>
        {avgUtil > 0 && (
          <span style={{ color: '#5A6478', fontSize: '10px', marginLeft: 'auto' }}>
            avg {avgUtil}%
          </span>
        )}
      </div>
    )
  }

  const utilPct = group._utilizationPct ?? 0

  return (
    <div
      onClick={onSelectRow}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        height: '100%',
        padding: '0 10px',
        fontFamily: '"IBM Plex Mono", monospace',
        fontSize: '11px',
        cursor: onSelectRow ? 'pointer' : undefined,
      }}
    >
      <span style={{ color: '#E8ECF4', fontWeight: 500, minWidth: '50px', fontSize: '12px' }}>
        {group.title as string}
      </span>
      {utilPct > 0 && (
        <>
          <div style={{
            flex: 1,
            height: '4px',
            background: 'rgba(255,255,255,0.06)',
            borderRadius: '2px',
            overflow: 'hidden',
            maxWidth: '40px',
          }}>
            <div style={{
              width: `${Math.min(utilPct, 100)}%`,
              height: '100%',
              background: utilPct > 85 ? '#FF6B4A' : utilPct > 65 ? '#FFB800' : '#00E5CC',
              borderRadius: '2px',
              transition: 'width 0.3s',
            }} />
          </div>
          <span style={{
            color: utilPct > 85 ? '#FF6B4A' : utilPct > 65 ? '#FFB800' : '#5A6478',
            fontSize: '10px',
            minWidth: '28px',
          }}>
            {utilPct}%
          </span>
        </>
      )}
    </div>
  )
}

const FleetSidebar = React.memo(FleetSidebarInner)
export default FleetSidebar
