import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

export default function DiffView() {
  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Diff View
      </Typography>
      <Typography color="text.secondary">
        Side-by-side schedule comparison with change type badges will be rendered here.
      </Typography>
    </Box>
  )
}
