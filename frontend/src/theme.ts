import { createTheme } from '@mui/material/styles'

const theme = createTheme({
  palette: {
    mode: 'dark',
    background: {
      default: '#0B1021',
      paper: '#131B2E',
    },
    primary: {
      main: '#00E5CC',
    },
    secondary: {
      main: '#2D7FF9',
    },
    text: {
      primary: '#E8ECF4',
      secondary: '#8892A8',
    },
    divider: 'rgba(255,255,255,0.1)',
  },
  typography: {
    fontFamily: '"Barlow", "Roboto", "Helvetica", "Arial", sans-serif',
    h6: {
      fontFamily: '"Sora", "Barlow", sans-serif',
      fontWeight: 600,
    },
  },
  components: {
    MuiTabs: {
      styleOverrides: {
        root: {
          backgroundColor: '#131B2E',
        },
        indicator: {
          backgroundColor: '#00E5CC',
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 500,
          '&.Mui-selected': {
            color: '#00E5CC',
          },
        },
      },
    },
  },
})

export default theme
