interface GanttToolbarProps {
  onZoom: (preset: '1D' | '3D' | '1W') => void
  onFitAll: () => void
  activeZoom: string
  flightCount: number
  groupCount: number
  unrotatedCount: number
}

const HOUR = 3600000
const DAY = 24 * HOUR

export const ZOOM_PRESETS = {
  '1D': DAY,
  '3D': 3 * DAY,
  '1W': 7 * DAY,
} as const

export default function GanttToolbar({
  onZoom,
  onFitAll,
  activeZoom,
  flightCount,
  groupCount,
  unrotatedCount,
}: GanttToolbarProps) {
  return (
    <div className="flex items-center justify-between px-3 py-1.5" style={{ background: '#131B2E', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
      {/* Left: zoom controls */}
      <div className="flex items-center gap-1">
        {(['1D', '3D', '1W'] as const).map((preset) => (
          <button
            key={preset}
            onClick={() => onZoom(preset)}
            className="px-2.5 py-1 rounded text-xs font-medium transition-colors"
            style={{
              fontFamily: '"IBM Plex Mono", monospace',
              background: activeZoom === preset ? 'rgba(0,229,204,0.15)' : 'transparent',
              color: activeZoom === preset ? '#00E5CC' : '#8892A8',
              border: activeZoom === preset ? '1px solid rgba(0,229,204,0.3)' : '1px solid transparent',
              cursor: 'pointer',
            }}
          >
            {preset}
          </button>
        ))}
        <div style={{ width: '1px', height: '16px', background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
        <button
          onClick={onFitAll}
          className="px-2.5 py-1 rounded text-xs font-medium transition-colors"
          style={{
            fontFamily: '"IBM Plex Mono", monospace',
            background: 'transparent',
            color: '#8892A8',
            border: '1px solid transparent',
            cursor: 'pointer',
          }}
        >
          Fit
        </button>
      </div>

      {/* Center: stats */}
      <div className="flex items-center gap-4 text-xs" style={{ fontFamily: '"IBM Plex Mono", monospace', color: '#8892A8' }}>
        <span>{groupCount} aircraft</span>
        <span>{flightCount} flights</span>
        {unrotatedCount > 0 && (
          <span style={{ color: '#FFB800' }}>{unrotatedCount} unassigned</span>
        )}
      </div>

      {/* Right: zoom hint */}
      <div className="flex items-center gap-2">
        <span className="text-xs" style={{ fontFamily: '"IBM Plex Mono", monospace', color: '#5A6478' }}>
          Ctrl+scroll to zoom
        </span>
      </div>
    </div>
  )
}
