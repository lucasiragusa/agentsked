import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

export default function AgentConsole() {
  return (
    <Box sx={{ p: 2, flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Box sx={{ flex: 1, bgcolor: 'grey.100', borderRadius: 1, p: 2, overflow: 'auto' }}>
        <Typography color="text.secondary">
          Agent chat will appear here. Type a message to start.
        </Typography>
      </Box>
    </Box>
  )
}
