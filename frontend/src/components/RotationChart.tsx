import { useState, useEffect, useCallback, useMemo } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import useFlights from '../hooks/useFlights'
import CanvasGantt from './CanvasGantt'
import GanttToolbar, { ZOOM_PRESETS } from './GanttToolbar'
import UnassignedPool from './UnassignedPool'
import type { GanttGroup, GanttItem } from '../types'

const HOUR = 3600000
const DAY = 24 * HOUR

function fleetLabel(acType: string): string {
  const map: Record<string, string> = { '32A': 'A320', '32B': 'A321', '321': 'A321', '320': 'A320', '330': 'A330', '789': '787' }
  return map[acType] ?? acType
}

interface RotationChartProps {
  scheduleId: string | null
  onScheduleLoaded: (id: string) => void
}

export default function RotationChart({ scheduleId, onScheduleLoaded }: RotationChartProps) {
  const {
    groups, items, unrotatedFlights, dateRange,
    loading, error, scheduleId: loadedId,
  } = useFlights(scheduleId)

  const [visibleStart, setVisibleStart] = useState<number | null>(null)
  const [visibleEnd, setVisibleEnd] = useState<number | null>(null)
  const [activeZoom, setActiveZoom] = useState('3D')
  const [selectedItem, setSelectedItem] = useState<string | number | null>(null)
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [collapsedFleets, setCollapsedFleets] = useState<Set<string>>(new Set())

  const toggleFleet = useCallback((fleet: string) => {
    setCollapsedFleets(prev => {
      const next = new Set(prev)
      if (next.has(fleet)) next.delete(fleet)
      else next.add(fleet)
      return next
    })
  }, [])

  // Insert fleet headers, filter collapsed
  const { visibleGroups, visibleItems } = useMemo(() => {
    if (groups.length === 0) return { visibleGroups: [] as GanttGroup[], visibleItems: [] as GanttItem[] }

    const result: GanttGroup[] = []
    const visibleIds = new Set<string>()
    let currentFleet: string | null = null
    let fleetAcGroups: GanttGroup[] = []

    const flush = () => {
      if (currentFleet === null || fleetAcGroups.length === 0) return
      const collapsed = collapsedFleets.has(currentFleet)
      const avgUtil = Math.round(
        fleetAcGroups.reduce((s, g) => s + (g._utilizationPct ?? 0), 0) / fleetAcGroups.length
      )
      result.push({
        id: `fleet-${currentFleet}`,
        title: currentFleet,
        _aircraftType: fleetAcGroups[0]._aircraftType,
        _tailNumber: '',
        _isFleetHeader: true,
        _fleetCount: fleetAcGroups.length,
        _collapsed: collapsed,
        _utilizationPct: avgUtil,
      })
      if (!collapsed) {
        for (const g of fleetAcGroups) {
          result.push(g)
          visibleIds.add(g.id)
        }
      }
      fleetAcGroups = []
    }

    for (const g of groups) {
      const fleet = fleetLabel(g._aircraftType)
      if (fleet !== currentFleet) { flush(); currentFleet = fleet }
      fleetAcGroups.push(g)
    }
    flush()

    return { visibleGroups: result, visibleItems: items.filter(it => visibleIds.has(it.group)) }
  }, [groups, items, collapsedFleets])

  // Notify parent of schedule ID
  useEffect(() => { if (loadedId) onScheduleLoaded(loadedId) }, [loadedId, onScheduleLoaded])

  // Initialize time window
  useEffect(() => {
    if (dateRange && !visibleStart) {
      const span = ZOOM_PRESETS['3D']
      setVisibleStart(dateRange.start - HOUR)
      setVisibleEnd(dateRange.start - HOUR + span)
    }
  }, [dateRange, visibleStart])

  const handleZoom = useCallback((preset: '1D' | '3D' | '1W') => {
    if (!visibleStart) return
    const span = ZOOM_PRESETS[preset]
    setVisibleEnd(visibleStart + span)
    setActiveZoom(preset)
  }, [visibleStart])

  const handleFitAll = useCallback(() => {
    if (!dateRange) return
    setVisibleStart(dateRange.start - HOUR)
    setVisibleEnd(dateRange.end + HOUR)
    const totalSpan = dateRange.end - dateRange.start + HOUR * 2
    if (totalSpan <= DAY * 1.5) setActiveZoom('1D')
    else if (totalSpan <= DAY * 5) setActiveZoom('3D')
    else setActiveZoom('1W')
  }, [dateRange])

  const handleViewChange = useCallback((start: number, end: number, zoom: string) => {
    setVisibleStart(start)
    setVisibleEnd(end)
    setActiveZoom(zoom)
  }, [])

  const handleItemSelect = useCallback((id: string) => {
    setSelectedItem(id)
    setSelectedGroup(null)
  }, [])

  const handleItemDeselect = useCallback(() => {
    setSelectedItem(null)
    setSelectedGroup(null)
  }, [])

  const handleGroupSelect = useCallback((groupId: string) => {
    setSelectedGroup(groupId)
    setSelectedItem(null)
  }, [])

  // Selection: single puck, or all items in a group (row header click)
  const selectedItems = useMemo(() => {
    if (selectedGroup) {
      return items.filter(it => it.group === selectedGroup).map(it => it.id)
    }
    if (selectedItem) return [selectedItem]
    return [] as (string | number)[]
  }, [selectedItem, selectedGroup, items])

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', flexDirection: 'column', gap: 2 }}>
        <CircularProgress sx={{ color: '#00E5CC' }} />
        <Typography sx={{ color: '#8892A8', fontFamily: '"IBM Plex Mono", monospace', fontSize: '13px' }}>Loading flights...</Typography>
      </Box>
    )
  }

  if (error) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', flexDirection: 'column', gap: 2 }}>
        <Typography sx={{ color: '#FF6B4A', fontFamily: '"IBM Plex Mono", monospace', fontSize: '13px' }}>{error}</Typography>
        <Typography sx={{ color: '#5A6478', fontSize: '12px' }}>Ensure the backend is running on port 8042</Typography>
      </Box>
    )
  }

  if (!dateRange || groups.length === 0 || !visibleStart || !visibleEnd) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <Typography sx={{ color: '#8892A8', fontFamily: '"IBM Plex Mono", monospace', fontSize: '13px' }}>
          {groups.length === 0 && !loading ? 'No flight data to display' : 'Initializing timeline...'}
        </Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <GanttToolbar
        onZoom={handleZoom}
        onFitAll={handleFitAll}
        activeZoom={activeZoom}
        flightCount={items.filter(i => i._type === 'flight').length}
        groupCount={groups.length}
        unrotatedCount={unrotatedFlights.length}
      />

      <CanvasGantt
        groups={visibleGroups}
        items={visibleItems}
        initialStart={visibleStart}
        initialEnd={visibleEnd}
        selectedItems={selectedItems}
        onItemSelect={handleItemSelect}
        onItemDeselect={handleItemDeselect}
        onToggleFleet={toggleFleet}
        onGroupSelect={handleGroupSelect}
        onViewChange={handleViewChange}
      />

      <UnassignedPool flights={unrotatedFlights} />
    </Box>
  )
}
