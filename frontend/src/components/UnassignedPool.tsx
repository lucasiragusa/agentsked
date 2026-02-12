import { useState } from 'react'
import type { Flight } from '../types'

interface UnassignedPoolProps {
  flights: Flight[]
}

function fleetLabel(aircraftType: string): string {
  const map: Record<string, string> = { '32A': '320', '32B': '321', '321': '321', '320': '320', '330': '330', '789': '787' }
  return map[aircraftType] ?? aircraftType
}

export default function UnassignedPool({ flights }: UnassignedPoolProps) {
  const [expanded, setExpanded] = useState(false)

  if (flights.length === 0) return null

  // Group by aircraft type
  const byType = new Map<string, number>()
  for (const f of flights) {
    const key = fleetLabel(f.aircraft_type || 'UNK')
    byType.set(key, (byType.get(key) ?? 0) + 1)
  }

  return (
    <div style={{
      background: '#131B2E',
      borderTop: '1px solid rgba(255,255,255,0.1)',
      padding: '6px 12px',
    }}>
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          background: 'none',
          border: 'none',
          color: '#FFB800',
          cursor: 'pointer',
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '12px',
          padding: 0,
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          width: '100%',
        }}
      >
        <span style={{ transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s', display: 'inline-block' }}>
          ▶
        </span>
        {flights.length.toLocaleString()} unassigned flights
        {!expanded && (
          <span style={{ color: '#5A6478', marginLeft: '8px' }}>
            {[...byType.entries()].map(([t, c]) => `${t}:${c}`).join('  ')}
          </span>
        )}
      </button>
      {expanded && (
        <div style={{ display: 'flex', gap: '16px', marginTop: '6px', flexWrap: 'wrap' }}>
          {[...byType.entries()].sort().map(([type, count]) => (
            <div key={type} style={{
              background: 'rgba(255,255,255,0.04)',
              borderRadius: '4px',
              padding: '4px 10px',
              fontFamily: '"IBM Plex Mono", monospace',
              fontSize: '12px',
            }}>
              <span style={{ color: '#E8ECF4', fontWeight: 500 }}>{type}</span>
              <span style={{ color: '#8892A8', marginLeft: '6px' }}>{count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
