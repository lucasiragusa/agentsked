import { useState, useEffect, useCallback, useMemo } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import Snackbar from '@mui/material/Snackbar'
import Alert from '@mui/material/Alert'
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
  highlightedFlights?: string[]
}

export default function RotationChart({ scheduleId, onScheduleLoaded, highlightedFlights = [] }: RotationChartProps) {
  const {
    groups, items, unrotatedFlights, dateRange,
    loading, error, scheduleId: loadedId, setItems, setGroups,
  } = useFlights(scheduleId)

  const [visibleStart, setVisibleStart] = useState<number | null>(null)
  const [visibleEnd, setVisibleEnd] = useState<number | null>(null)
  const [activeZoom, setActiveZoom] = useState('3D')
  const [selectedItem, setSelectedItem] = useState<string | number | null>(null)
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null)
  const [collapsedFleets, setCollapsedFleets] = useState<Set<string>>(new Set())
  const [marqueeIds, setMarqueeIds] = useState<string[]>([])
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string }>({ open: false, message: '' })

  // Auto-remove empty rows after moves
  useEffect(() => {
    if (items.length === 0) return
    const occupied = new Set(items.map(it => it.group))
    setGroups(prev => {
      const filtered = prev.filter(g => occupied.has(g.id))
      return filtered.length === prev.length ? prev : filtered
    })
  }, [items, setGroups])

  const handleItemMove = useCallback((sourceGroupId: string, targetGroupId: string, fromItemId?: string) => {
    const srcLabel = groups.find(g => g.id === sourceGroupId)?.title ?? sourceGroupId
    const tgtLabel = groups.find(g => g.id === targetGroupId)?.title ?? targetGroupId

    setItems(prev => {
      if (!fromItemId) {
        // Full row swap (sidebar row drag)
        return prev.map(it => {
          if (it.group === sourceGroupId) return { ...it, group: targetGroupId }
          if (it.group === targetGroupId) return { ...it, group: sourceGroupId }
          return it
        })
      }
      // Partial tail swap (puck drag)
      const dragItem = prev.find(it => it.id === fromItemId)
      if (!dragItem) return prev
      const cutTime = dragItem.start_time
      return prev.map(it => {
        if (it.group === sourceGroupId && it.start_time >= cutTime) return { ...it, group: targetGroupId }
        if (it.group === targetGroupId && it.start_time >= cutTime) return { ...it, group: sourceGroupId }
        return it
      })
    })

    setSnackbar({
      open: true,
      message: fromItemId
        ? `Swapped tail: ${srcLabel} ↔ ${tgtLabel}`
        : `Swapped lines: ${srcLabel} ↔ ${tgtLabel}`,
    })
  }, [groups, setItems])

  const handleLineBreak = useCallback((sourceGroupId: string, fromItemId: string) => {
    const srcGroup = groups.find(g => g.id === sourceGroupId)
    if (!srcGroup) return
    const acType = srcGroup._aircraftType
    const fleet = fleetLabel(acType)

    // Find next available index for this fleet
    const fleetGroups = groups.filter(g => fleetLabel(g._aircraftType) === fleet && !g._isFleetHeader)
    const nextIdx = fleetGroups.length + 1
    const newId = `${sourceGroupId}-break-${Date.now()}`
    const newTitle = `${fleet.replace('A', '')}-${nextIdx}`

    const newGroup: GanttGroup = {
      id: newId,
      title: newTitle,
      _aircraftType: acType,
      _tailNumber: newId,
      _isFleetHeader: false,
    }

    // Insert after last group of same fleet
    setGroups(prev => {
      const result = [...prev]
      let insertIdx = result.length
      for (let i = result.length - 1; i >= 0; i--) {
        if (fleetLabel(result[i]._aircraftType) === fleet) { insertIdx = i + 1; break }
      }
      result.splice(insertIdx, 0, newGroup)
      return result
    })

    // Move tail items to new group
    setItems(prev => {
      const dragItem = prev.find(it => it.id === fromItemId)
      if (!dragItem) return prev
      const cutTime = dragItem.start_time
      return prev.map(it => {
        if (it.group === sourceGroupId && it.start_time >= cutTime)
          return { ...it, group: newId }
        return it
      })
    })

    setSnackbar({ open: true, message: `Broke line: ${srcGroup.title} → new ${newTitle}` })
  }, [groups, setGroups, setItems])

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
    setMarqueeIds([])
  }, [])

  const handleItemDeselect = useCallback(() => {
    setSelectedItem(null)
    setSelectedGroup(null)
    setMarqueeIds([])
  }, [])

  const handleGroupSelect = useCallback((groupId: string) => {
    setSelectedGroup(groupId)
    setSelectedItem(null)
    setMarqueeIds([])
  }, [])

  const handleMultiSelect = useCallback((itemIds: string[]) => {
    setMarqueeIds(itemIds)
    setSelectedItem(null)
    setSelectedGroup(null)
  }, [])

  const handleMultiItemMove = useCallback((sourceGroupId: string, targetGroupId: string, itemIds: string[]) => {
    const selectedSet = new Set(itemIds)
    setItems(prev => {
      const selected = prev.filter(it => selectedSet.has(it.id))
      if (selected.length === 0) return prev
      const groupStart = Math.min(...selected.map(it => it.start_time))
      const groupEnd = Math.max(...selected.map(it => it.end_time))

      // Find overlapping items on target row (for swap)
      const overlapIds = new Set(
        prev.filter(it =>
          it.group === targetGroupId &&
          it.start_time < groupEnd &&
          it.end_time > groupStart
        ).map(it => it.id)
      )

      return prev.map(it => {
        if (selectedSet.has(it.id)) return { ...it, group: targetGroupId }
        if (overlapIds.has(it.id)) return { ...it, group: sourceGroupId }
        return it
      })
    })
    setMarqueeIds([])
    setSnackbar({ open: true, message: `Moved ${itemIds.length} flights` })
  }, [setItems])

  // Selection: marquee group, single puck, or all items in a group (row header click)
  const selectedItems = useMemo(() => {
    if (marqueeIds.length > 0) return marqueeIds
    if (selectedGroup) {
      return items.filter(it => it.group === selectedGroup).map(it => it.id)
    }
    if (selectedItem) return [selectedItem]
    return [] as (string | number)[]
  }, [selectedItem, selectedGroup, marqueeIds, items])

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
        highlightedItems={highlightedFlights}
        onItemSelect={handleItemSelect}
        onItemDeselect={handleItemDeselect}
        onToggleFleet={toggleFleet}
        onGroupSelect={handleGroupSelect}
        onItemMove={handleItemMove}
        onLineBreak={handleLineBreak}
        onMultiSelect={handleMultiSelect}
        onMultiItemMove={handleMultiItemMove}
        onViewChange={handleViewChange}
        marqueeIds={marqueeIds}
      />

      <UnassignedPool flights={unrotatedFlights} />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar(s => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setSnackbar(s => ({ ...s, open: false }))}
          severity="info"
          sx={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: '12px' }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  )
}
