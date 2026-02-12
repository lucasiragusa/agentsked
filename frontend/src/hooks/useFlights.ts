import { useState, useEffect, useCallback } from 'react'
import type { Flight, Schedule, GanttGroup, GanttItem } from '../types'

function fleetLabel(aircraftType: string): string {
  const map: Record<string, string> = { '32A': '320', '32B': '321', '321': '321', '320': '320', '330': '330', '789': '787' }
  return map[aircraftType] ?? aircraftType
}

interface UseFlightsResult {
  groups: GanttGroup[]
  items: GanttItem[]
  unrotatedFlights: Flight[]
  dateRange: { start: number; end: number } | null
  loading: boolean
  error: string | null
  scheduleId: string | null
  setItems: React.Dispatch<React.SetStateAction<GanttItem[]>>
  setGroups: React.Dispatch<React.SetStateAction<GanttGroup[]>>
}

export default function useFlights(externalScheduleId: string | null): UseFlightsResult {
  const [groups, setGroups] = useState<GanttGroup[]>([])
  const [items, setItems] = useState<GanttItem[]>([])
  const [unrotatedFlights, setUnrotatedFlights] = useState<Flight[]>([])
  const [dateRange, setDateRange] = useState<{ start: number; end: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [scheduleId, setScheduleId] = useState<string | null>(externalScheduleId)

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // Get schedule ID
      let sid = externalScheduleId
      if (!sid) {
        const schedRes = await fetch('/api/schedules/')
        if (!schedRes.ok) throw new Error(`Schedules API: ${schedRes.status}`)
        const schedules: Schedule[] = await schedRes.json()
        if (schedules.length === 0) throw new Error('No schedules found')
        sid = schedules[0].id
        setScheduleId(sid)
      }

      // Fetch flights
      const flightRes = await fetch(`/api/flights/?schedule_id=${sid}`)
      if (!flightRes.ok) throw new Error(`Flights API: ${flightRes.status}`)
      const flights: Flight[] = await flightRes.json()
      if (flights.length === 0) throw new Error('No flights in schedule')

      // Split rotated vs unrotated
      const rotated = flights.filter(f => f.rotation_id && f.tail_number)
      const unrotated = flights.filter(f => !f.rotation_id || !f.tail_number)
      setUnrotatedFlights(unrotated)

      // Build groups from rotated flights (or fall back to aircraft_type pools)
      const builtGroups: GanttGroup[] = []
      const builtItems: GanttItem[] = []
      let minTime = Infinity
      let maxTime = -Infinity

      if (rotated.length > 0) {
        // Group by tail_number
        const byTail = new Map<string, Flight[]>()
        for (const f of rotated) {
          const key = f.tail_number!
          if (!byTail.has(key)) byTail.set(key, [])
          byTail.get(key)!.push(f)
        }

        // Sort tails by aircraft_type then tail
        const sortedTails = [...byTail.entries()].sort((a, b) => {
          const typeA = a[1][0].aircraft_type
          const typeB = b[1][0].aircraft_type
          if (typeA !== typeB) return typeA.localeCompare(typeB)
          return a[0].localeCompare(b[0])
        })

        // Enumerate per fleet
        const fleetCounters: Record<string, number> = {}
        for (const [tail, tailFlights] of sortedTails) {
          const acType = tailFlights[0].aircraft_type
          const fleet = fleetLabel(acType)
          fleetCounters[fleet] = (fleetCounters[fleet] ?? 0) + 1
          const label = `${fleet}-${fleetCounters[fleet]}`

          // Compute utilization
          const totalBlock = tailFlights.reduce((sum, f) => sum + (f.block_minutes ?? 0), 0)

          builtGroups.push({
            id: tail,
            title: label,
            _aircraftType: acType,
            _tailNumber: tail,
            _isFleetHeader: false,
            _blockMinutes: totalBlock,
          })

          // Sort flights by departure UTC
          const sorted = [...tailFlights].sort((a, b) => {
            const tA = a.departure_utc ? new Date(a.departure_utc).getTime() : 0
            const tB = b.departure_utc ? new Date(b.departure_utc).getTime() : 0
            return tA - tB
          })

          // Create flight items
          for (const f of sorted) {
            if (!f.departure_utc || !f.arrival_utc) continue
            const start = new Date(f.departure_utc).getTime()
            const end = new Date(f.arrival_utc).getTime()
            if (start < minTime) minTime = start
            if (end > maxTime) maxTime = end

            builtItems.push({
              id: f.id,
              group: tail,
              title: `${f.flight_number} ${f.departure_station}-${f.arrival_station}`,
              start_time: start,
              end_time: end,
              canMove: true,
              canResize: false,
              canChangeGroup: true,
              _flight: f,
              _type: f.is_ground_event ? 'maintenance' : 'flight',
            })
          }

        }
      } else {
        // Pre-rotation: group by aircraft_type
        const byType = new Map<string, Flight[]>()
        for (const f of flights) {
          const key = f.aircraft_type || 'UNK'
          if (!byType.has(key)) byType.set(key, [])
          byType.get(key)!.push(f)
        }

        let poolIdx = 0
        for (const [acType, typeFlights] of byType) {
          const fleet = fleetLabel(acType)
          const poolId = `pool-${acType}`
          poolIdx++
          builtGroups.push({
            id: poolId,
            title: `${fleet} (${typeFlights.length})`,
            _aircraftType: acType,
            _tailNumber: poolId,
            _isFleetHeader: false,
          })

          for (const f of typeFlights) {
            if (!f.departure_utc || !f.arrival_utc) continue
            const start = new Date(f.departure_utc).getTime()
            const end = new Date(f.arrival_utc).getTime()
            if (start < minTime) minTime = start
            if (end > maxTime) maxTime = end

            builtItems.push({
              id: f.id,
              group: poolId,
              title: `${f.flight_number} ${f.departure_station}-${f.arrival_station}`,
              start_time: start,
              end_time: end,
              canMove: true,
              canResize: false,
              canChangeGroup: true,
              _flight: f,
              _type: f.is_ground_event ? 'maintenance' : 'flight',
            })
          }
        }
        setUnrotatedFlights(flights)
      }

      // Compute utilization % for groups (block minutes / total span)
      if (minTime < Infinity && maxTime > -Infinity) {
        const spanMinutes = (maxTime - minTime) / 60000
        for (const g of builtGroups) {
          if (g._blockMinutes && spanMinutes > 0) {
            g._utilizationPct = Math.round((g._blockMinutes / spanMinutes) * 100)
          }
        }
      }

      setGroups(builtGroups)
      setItems(builtItems)
      if (minTime < Infinity && maxTime > -Infinity) {
        setDateRange({ start: minTime, end: maxTime })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [externalScheduleId])

  useEffect(() => { fetchData() }, [fetchData])

  return { groups, items, unrotatedFlights, dateRange, loading, error, scheduleId, setItems, setGroups }
}
