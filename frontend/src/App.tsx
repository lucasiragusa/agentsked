import { useState } from 'react'
import Box from '@mui/material/Box'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import ScheduleTable from './components/ScheduleTable'
import RotationChart from './components/RotationChart'
import DiffView from './components/DiffView'
import AgentConsole from './components/AgentConsole'

function App() {
  const [tab, setTab] = useState(0)

  return (
    <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* Main workspace */}
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab label="Schedule Table" />
            <Tab label="Rotation Chart" />
            <Tab label="Diff View" />
          </Tabs>
        </Box>
        <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
          {tab === 0 && <ScheduleTable />}
          {tab === 1 && <RotationChart />}
          {tab === 2 && <DiffView />}
        </Box>
      </Box>

      {/* Agent console sidebar */}
      <Box
        sx={{
          width: 400,
          borderLeft: 1,
          borderColor: 'divider',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <AgentConsole />
      </Box>
    </Box>
  )
}

export default App
