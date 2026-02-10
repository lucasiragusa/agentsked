import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

export default function RotationChart() {
  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Rotation Chart
      </Typography>
      <Typography color="text.secondary">
        Timeline Gantt chart (aircraft rows, flight blocks) will be rendered here.
      </Typography>
    </Box>
  )
}
