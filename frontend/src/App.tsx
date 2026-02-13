import { useState, useCallback, useRef } from 'react'
import Box from '@mui/material/Box'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import IconButton from '@mui/material/IconButton'
import ScheduleTable from './components/ScheduleTable'
import RotationChart from './components/RotationChart'
import DiffView from './components/DiffView'
import AgentConsole from './components/AgentConsole'

const MIN_CONSOLE = 320
const MAX_CONSOLE = 700

export default function App() {
  const [tab, setTab] = useState(1) // Default to Rotation Chart for demo
  const [scheduleId, setScheduleId] = useState<string | null>(null)
  const [consoleOpen, setConsoleOpen] = useState(true)
  const [consoleWidth, setConsoleWidth] = useState(420)
  const [dragging, setDragging] = useState(false)
  const [highlightedFlights, setHighlightedFlights] = useState<string[]>([])
  const dragRef = useRef(false)

  const toggleConsole = useCallback(() => setConsoleOpen(p => !p), [])

  const onDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragRef.current = true
    setDragging(true)

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return
      const newWidth = window.innerWidth - ev.clientX
      setConsoleWidth(Math.max(MIN_CONSOLE, Math.min(MAX_CONSOLE, newWidth)))
    }
    const onUp = () => {
      dragRef.current = false
      setDragging(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }, [])

  const panelWidth = consoleOpen ? consoleWidth : 36

  return (
    <Box sx={{ position: 'relative', height: '100vh', overflow: 'hidden', bgcolor: '#0B1021' }}>
      {/* Main workspace — always full width */}
      <Box sx={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab label="Schedule Table" />
            <Tab label="Rotation Chart" />
            <Tab label="Diff View" />
          </Tabs>
        </Box>
        <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {tab === 0 && <ScheduleTable />}
          {tab === 1 && <RotationChart scheduleId={scheduleId} onScheduleLoaded={setScheduleId} highlightedFlights={highlightedFlights} />}
          {tab === 2 && <DiffView />}
        </Box>
      </Box>

      {/* Agent console — overlay drawer from right */}
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          width: panelWidth,
          display: 'flex',
          flexDirection: 'row',
          transition: dragging ? 'none' : 'width 0.2s',
          zIndex: 20,
        }}
      >
        {/* Drag handle */}
        {consoleOpen && (
          <Box
            onMouseDown={onDragStart}
            sx={{
              width: 4,
              cursor: 'col-resize',
              bgcolor: 'transparent',
              transition: dragging ? 'none' : 'background-color 0.15s',
              '&:hover': { bgcolor: 'rgba(0,229,204,0.3)' },
              ...(dragging && { bgcolor: 'rgba(0,229,204,0.3)' }),
              flexShrink: 0,
            }}
          />
        )}

        {/* Panel body */}
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            bgcolor: '#0E1325',
            borderLeft: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Box sx={{
            display: 'flex', alignItems: 'center', justifyContent: consoleOpen ? 'space-between' : 'center',
            px: consoleOpen ? 1.5 : 0, py: 0.5, borderBottom: 1, borderColor: 'divider', minHeight: 40,
          }}>
            {consoleOpen && (
              <Box component="span" sx={{ color: '#E8ECF4', fontFamily: '"IBM Plex Mono", monospace', fontSize: '13px', fontWeight: 600 }}>
                Agent Console
              </Box>
            )}
            <IconButton onClick={toggleConsole} size="small" sx={{ color: '#5A6478', '&:hover': { color: '#E8ECF4' } }}>
              <span style={{ fontSize: '14px', fontFamily: 'monospace' }}>{consoleOpen ? '\u00BB' : '\u00AB'}</span>
            </IconButton>
          </Box>
          {consoleOpen && <AgentConsole scheduleId={scheduleId} highlightedFlights={highlightedFlights} onHighlightFlights={setHighlightedFlights} />}
        </Box>
      </Box>
    </Box>
  )
}
