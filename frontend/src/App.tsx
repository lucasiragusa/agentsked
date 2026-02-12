import { useState, useCallback } from 'react'
import Box from '@mui/material/Box'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import IconButton from '@mui/material/IconButton'
import ScheduleTable from './components/ScheduleTable'
import RotationChart from './components/RotationChart'
import DiffView from './components/DiffView'
import AgentConsole from './components/AgentConsole'

export default function App() {
  const [tab, setTab] = useState(1) // Default to Rotation Chart for demo
  const [scheduleId, setScheduleId] = useState<string | null>(null)
  const [consoleOpen, setConsoleOpen] = useState(true)

  const toggleConsole = useCallback(() => setConsoleOpen(p => !p), [])

  return (
    <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden', bgcolor: '#0B1021' }}>
      {/* Main workspace */}
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab label="Schedule Table" />
            <Tab label="Rotation Chart" />
            <Tab label="Diff View" />
          </Tabs>
        </Box>
        <Box sx={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {tab === 0 && <ScheduleTable />}
          {tab === 1 && <RotationChart scheduleId={scheduleId} onScheduleLoaded={setScheduleId} />}
          {tab === 2 && <DiffView />}
        </Box>
      </Box>

      {/* Agent console — collapsible sidebar */}
      <Box
        sx={{
          width: consoleOpen ? 400 : 36,
          minWidth: consoleOpen ? 400 : 36,
          borderLeft: 1,
          borderColor: 'divider',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          transition: 'width 0.2s, min-width 0.2s',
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
            <span style={{ fontSize: '14px', fontFamily: 'monospace' }}>{consoleOpen ? '»' : '«'}</span>
          </IconButton>
        </Box>
        {consoleOpen && <AgentConsole />}
      </Box>
    </Box>
  )
}
