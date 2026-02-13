import { useRef, useEffect, useCallback, useMemo, useState } from 'react'
import type { GanttGroup, GanttItem } from '../types'
import FleetSidebar from './FleetSidebar'

const ROW_H = 44
const ITEM_H = 35
const ITEM_PAD = Math.floor((ROW_H - ITEM_H) / 2)
const SIDEBAR_W = 140
const HEADER_DATE_H = 22
const HEADER_TIME_H = 22
const HEADER_H = HEADER_DATE_H + HEADER_TIME_H
const DAY = 86400000
const HOUR = 3600000
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const SCROLLBAR_H = 8
const SCROLLBAR_PAD = 4

interface Props {
  groups: GanttGroup[]
  items: GanttItem[]
  initialStart: number
  initialEnd: number
  selectedItems: (string | number)[]
  highlightedItems?: string[]
  onItemSelect: (id: string) => void
  onItemDeselect: () => void
  onToggleFleet: (fleet: string) => void
  onGroupSelect: (groupId: string) => void
  onItemMove: (sourceGroupId: string, targetGroupId: string, fromItemId?: string) => void
  onLineBreak: (sourceGroupId: string, fromItemId: string) => void
  onMultiSelect: (itemIds: string[]) => void
  onMultiItemMove: (sourceGroupId: string, targetGroupId: string, itemIds: string[]) => void
  onViewChange?: (start: number, end: number, zoom: string) => void
  marqueeIds: string[]
}

function zoomLabel(span: number): string {
  if (span <= DAY * 1.5) return '1D'
  if (span <= DAY * 5) return '3D'
  return '1W'
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (w < 2 * r) r = w / 2
  if (h < 2 * r) r = h / 2
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function formatTime(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

function formatDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

function formatGroundTime(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}` : `${m}m`
}

/** For puck drag: find rows where station continuity holds */
function findValidDropRows(
  dragItem: GanttItem,
  groups: GanttGroup[],
  itemsByGroup: Map<string, GanttItem[]>,
): Set<number> {
  const valid = new Set<number>()
  const depStation = dragItem._flight?.departure_station
  if (!depStation) return valid // no station info → no valid rows
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i]
    if (g._isFleetHeader) continue
    const gItems = itemsByGroup.get(g.id)
    if (!gItems || gItems.length === 0) { valid.add(i); continue }
    // Find last puck on this row that starts before dragItem
    let prev: GanttItem | null = null
    for (const it of gItems) {
      if (it.start_time < dragItem.start_time) prev = it
      else break
    }
    if (!prev) { valid.add(i); continue }
    if (prev.end_time <= dragItem.start_time && prev._flight?.arrival_station === depStation) valid.add(i)
  }
  return valid
}

/** For multi-puck drag: find rows where station continuity holds at both ends */
function findValidDropRowsForGroup(
  selectedIds: Set<string>,
  sourceGroupId: string,
  groups: GanttGroup[],
  itemsByGroup: Map<string, GanttItem[]>,
): Set<number> {
  const sourceItems = itemsByGroup.get(sourceGroupId) ?? []
  const selected = sourceItems
    .filter(it => selectedIds.has(it.id))
    .sort((a, b) => a.start_time - b.start_time)
  if (selected.length === 0) return new Set()

  const groupDep = selected[0]._flight?.departure_station
  const groupArr = selected[selected.length - 1]._flight?.arrival_station
  const groupStart = selected[0].start_time
  const groupEnd = selected[selected.length - 1].end_time
  if (!groupDep || !groupArr) return new Set()

  const valid = new Set<number>()
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i]
    if (g._isFleetHeader || g.id === sourceGroupId) continue
    const rowItems = itemsByGroup.get(g.id) ?? []

    const overlapping = rowItems.filter(it => it.start_time < groupEnd && it.end_time > groupStart)
    let prev: GanttItem | null = null
    let next: GanttItem | null = null
    for (const it of rowItems) {
      if (!overlapping.includes(it) && it.end_time <= groupStart) prev = it
      if (!next && !overlapping.includes(it) && it.start_time >= groupEnd) next = it
    }

    if (overlapping.length === 0) {
      // Case 1: empty target region
      const depOk = !prev || prev._flight?.arrival_station === groupDep
      const arrOk = !next || groupArr === next._flight?.departure_station
      if (depOk && arrOk) valid.add(i)
    } else {
      // Case 2: check interface match
      const sorted = [...overlapping].sort((a, b) => a.start_time - b.start_time)
      const targetDep = sorted[0]._flight?.departure_station
      const targetArr = sorted[sorted.length - 1]._flight?.arrival_station
      if (targetDep === groupDep && targetArr === groupArr) {
        // Case 2A: compatible — verify swapped pucks fit on source row
        let srcPrev: GanttItem | null = null
        let srcNext: GanttItem | null = null
        for (const it of sourceItems) {
          if (!selectedIds.has(it.id) && it.end_time <= groupStart) srcPrev = it
          if (!srcNext && !selectedIds.has(it.id) && it.start_time >= groupEnd) srcNext = it
        }
        const swapStart = sorted[0].start_time
        const swapEnd = sorted[sorted.length - 1].end_time
        const srcTimeOk = (!srcPrev || srcPrev.end_time <= swapStart) && (!srcNext || swapEnd <= srcNext.start_time)
        const tgtTimeOk = (!prev || prev.end_time <= groupStart) && (!next || groupEnd <= next.start_time)
        if (srcTimeOk && tgtTimeOk) valid.add(i)
      }
      // Case 2B: incompatible → skip
    }
  }
  return valid
}

/** Compute item IDs from dragItem onward in its group */
function computeTailIds(
  dragItem: GanttItem,
  itemsByGroup: Map<string, GanttItem[]>,
): Set<string> {
  const ids = new Set<string>()
  const gItems = itemsByGroup.get(dragItem.group)
  if (!gItems) return ids
  let found = false
  for (const it of gItems) {
    if (it.id === dragItem.id) found = true
    if (found) ids.add(it.id)
  }
  return ids
}

export default function CanvasGantt({
  groups, items, initialStart, initialEnd,
  selectedItems, highlightedItems = [], onItemSelect, onItemDeselect,
  onToggleFleet, onGroupSelect, onItemMove, onLineBreak, onMultiSelect, onMultiItemMove, onViewChange,
  marqueeIds,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sidebarRef = useRef<HTMLDivElement>(null)

  // All view state in refs — no React re-renders during gestures
  const viewRef = useRef({ start: initialStart, end: initialEnd })
  const scrollYRef = useRef(0)
  const rafId = useRef(0)
  const panAnchor = useRef({ x: 0, startMs: 0, endMs: 0 })
  const dragRef = useRef<{
    mode: 'puck' | 'row' | 'multi'
    item: GanttItem | null
    sourceGroupId: string
    originRow: number
    targetRow: number
    validRows: Set<number>
    tailItemIds: Set<string> | null
  } | null>(null)
  const gestureRef = useRef({
    state: 'idle' as 'idle' | 'pending' | 'panning' | 'selecting' | 'dragging-puck' | 'dragging-row' | 'dragging-multi',
    startX: 0, startY: 0,
    selectEndX: 0, selectEndY: 0,
    hitItem: null as GanttItem | null,
    hitGroupId: '', hitRow: -1,
    hitType: 'canvas' as 'canvas' | 'sidebar',
  })
  const scrollbarRef = useRef({ hover: false, dragging: false, anchorX: 0, anchorStart: 0, anchorEnd: 0 })
  const autoScrollRef = useRef<{ rafId: number; mouseY: number }>({ rafId: 0, mouseY: 0 })
  const zoomCommitTimer = useRef(0)
  const fpsRef = useRef<HTMLSpanElement>(null)

  // Tooltip state (React — only updates on hover change)
  const [tooltip, setTooltip] = useState<{ item: GanttItem; x: number; y: number } | null>(null)

  // Sync initial time range from parent (toolbar zoom/fit changes)
  useEffect(() => {
    viewRef.current = { start: initialStart, end: initialEnd }
    scheduleDraw()
  }, [initialStart, initialEnd])

  // Index items by group
  const itemsByGroup = useMemo(() => {
    const map = new Map<string, GanttItem[]>()
    for (const it of items) {
      const arr = map.get(it.group)
      if (arr) arr.push(it)
      else map.set(it.group, [it])
    }
    for (const arr of map.values()) arr.sort((a, b) => a.start_time - b.start_time)
    return map
  }, [items])

  const selectedSet = useMemo(() => new Set(selectedItems), [selectedItems])
  const marqueeSet = useMemo(() => new Set(marqueeIds), [marqueeIds])
  const highlightedSet = useMemo(() => new Set(highlightedItems), [highlightedItems])

  const { dataStart, dataEnd } = useMemo(() => {
    if (items.length === 0) return { dataStart: initialStart, dataEnd: initialEnd }
    let min = Infinity, max = -Infinity
    for (const it of items) {
      if (it.start_time < min) min = it.start_time
      if (it.end_time > max) max = it.end_time
    }
    // Snap to day boundaries: midnight of first departure → end of day of last arrival
    const dayStart = Math.floor(min / DAY) * DAY
    const dayEnd = (Math.floor(max / DAY) + 1) * DAY
    return { dataStart: dayStart, dataEnd: dayEnd }
  }, [items, initialStart, initialEnd])

  /** Clamp a proposed viewport to stay within data bounds */
  const clampView = useCallback((start: number, end: number) => {
    const span = end - start
    const range = dataEnd - dataStart
    if (span >= range) return { start: dataStart, end: dataEnd }
    if (start < dataStart) return { start: dataStart, end: dataStart + span }
    if (end > dataEnd) return { start: dataEnd - span, end: dataEnd }
    return { start, end }
  }, [dataStart, dataEnd])

  // --- Drawing ---
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const W = rect.width
    const H = rect.height

    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    ctx.clearRect(0, 0, W, H)

    const { start: vStart, end: vEnd } = viewRef.current
    const msPerPx = (vEnd - vStart) / W
    const sY = scrollYRef.current
    const hasSelection = selectedSet.size > 0
    const hasHighlight = highlightedSet.size > 0

    // --- Time grid interval ---
    const span = vEnd - vStart
    let gridInterval = HOUR
    if (span > 7 * DAY) gridInterval = DAY
    else if (span > 3 * DAY) gridInterval = 12 * HOUR
    else if (span > DAY) gridInterval = 6 * HOUR
    else if (span > 12 * HOUR) gridInterval = 3 * HOUR

    const firstGrid = Math.ceil(vStart / gridInterval) * gridInterval

    const drawHeader = () => {
      // Background
      ctx.fillStyle = '#131B2E'
      ctx.fillRect(0, 0, W, HEADER_H)

      // --- Top row: date labels (one per day, centered in day span) ---
      const firstDay = Math.floor(vStart / DAY) * DAY
      ctx.font = '500 11px "IBM Plex Mono", monospace'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      for (let d = firstDay; d <= vEnd; d += DAY) {
        const dayLeft = Math.max(0, (d - vStart) / msPerPx)
        const dayRight = Math.min(W, (d + DAY - vStart) / msPerPx)
        if (dayRight <= 0 || dayLeft >= W) continue
        const cx = (dayLeft + dayRight) / 2
        ctx.fillStyle = '#E8ECF4'
        ctx.fillText(formatDate(d), cx, HEADER_DATE_H / 2)
        // Day boundary line
        if (d > vStart) {
          ctx.strokeStyle = 'rgba(255,255,255,0.12)'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(dayLeft, 0)
          ctx.lineTo(dayLeft, H)
          ctx.stroke()
        }
      }

      // Separator between date and time rows
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, HEADER_DATE_H)
      ctx.lineTo(W, HEADER_DATE_H)
      ctx.stroke()

      // --- Bottom row: time labels ---
      ctx.font = '11px "IBM Plex Mono", monospace'
      ctx.fillStyle = '#8892A8'
      for (let t = firstGrid; t <= vEnd; t += gridInterval) {
        const gx = (t - vStart) / msPerPx
        ctx.fillText(formatTime(t), gx, HEADER_DATE_H + HEADER_TIME_H / 2)
      }

      // Bottom border
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.moveTo(0, HEADER_H)
      ctx.lineTo(W, HEADER_H)
      ctx.stroke()
    }

    // --- Grid lines + initial header ---
    drawHeader()
    for (let t = firstGrid; t <= vEnd; t += gridInterval) {
      const gx = (t - vStart) / msPerPx
      ctx.strokeStyle = 'rgba(255,255,255,0.04)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(gx, HEADER_H)
      ctx.lineTo(gx, H)
      ctx.stroke()
    }

    // --- Rows + Items ---
    const firstRow = Math.max(0, Math.floor(sY / ROW_H) - 2)
    const lastRow = Math.min(groups.length - 1, Math.ceil((sY + H - HEADER_H) / ROW_H) + 2)

    for (let i = firstRow; i <= lastRow; i++) {
      const y = i * ROW_H - sY + HEADER_H
      if (y + ROW_H < HEADER_H || y > H) continue

      const group = groups[i]

      // Row background
      if (group._isFleetHeader) {
        ctx.fillStyle = 'rgba(255,255,255,0.04)'
      } else {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.01)' : 'rgba(255,255,255,0.035)'
      }
      ctx.fillRect(0, y, W, ROW_H)

      // Row border
      ctx.strokeStyle = 'rgba(255,255,255,0.04)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, y + ROW_H - 0.5)
      ctx.lineTo(W, y + ROW_H - 0.5)
      ctx.stroke()

      // Skip fleet headers for items
      if (group._isFleetHeader) continue

      const groupItems = itemsByGroup.get(group.id)
      if (!groupItems) continue

      const iy = y + ITEM_PAD

      for (const item of groupItems) {
        if (item.end_time < vStart || item.start_time > vEnd) continue

        const x = (item.start_time - vStart) / msPerPx
        const w = Math.max(2, (item.end_time - item.start_time) / msPerPx)
        const isMaint = item._type === 'maintenance'
        const selected = selectedSet.has(item.id)
        const highlighted = highlightedSet.has(item.id)
        const dimmed = !selected && !highlighted && (hasSelection || hasHighlight)

        const drag = dragRef.current
        let alpha = 1
        if (drag?.mode === 'puck' && drag.tailItemIds?.has(item.id)) alpha = 0.25
        else if (drag?.mode === 'multi' && drag.tailItemIds?.has(item.id)) alpha = 0.25
        else if (drag?.mode === 'row' && drag.sourceGroupId === item.group) alpha = 0.25
        else if (dimmed) alpha = 0.3
        ctx.globalAlpha = alpha

        // Puck body
        roundRect(ctx, x, iy, w, ITEM_H, 4)
        ctx.fillStyle = isMaint ? '#5a3a1a' : '#2a4060'
        ctx.fill()

        // Border
        if (selected) {
          ctx.strokeStyle = '#00E5CC'
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.shadowColor = 'rgba(0,229,204,0.4)'
          ctx.shadowBlur = 8
          ctx.stroke()
          ctx.shadowBlur = 0
        } else if (highlighted) {
          const t = (Date.now() % 2000) / 2000
          const pulse = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2))
          ctx.strokeStyle = '#00E5CC'
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.shadowColor = `rgba(0, 229, 204, ${pulse})`
          ctx.shadowBlur = 12
          ctx.stroke()
          ctx.shadowBlur = 0
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.12)'
          ctx.lineWidth = 1
          ctx.stroke()
        }

        // Bottom stripe
        let stripeColor = '#2D7FF9'
        if (isMaint) stripeColor = '#FF8C42'
        else if (item._flight?.modified_by === 'human') stripeColor = '#00CC88'
        ctx.fillStyle = stripeColor
        // Clip stripe to rounded bottom
        ctx.save()
        roundRect(ctx, x, iy, w, ITEM_H, 4)
        ctx.clip()
        ctx.fillRect(x, iy + ITEM_H - 3, w, 3)
        ctx.restore()

        // Text label — adaptive layout by puck width
        const fl = item._flight
        const dep = fl?.departure_station ?? ''
        const arr = fl?.arrival_station ?? ''

        if (w > 80) {
          // Horizontal: "SV 0123 RUH-FCO" or "RUH-FCO"
          const label = w > 140
            ? `${fl?.flight_number ?? ''} ${dep}-${arr}`
            : `${dep}-${arr}`
          ctx.fillStyle = '#E8ECF4'
          ctx.font = `500 ${w > 120 ? 11 : 10}px "IBM Plex Mono", monospace`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.save()
          ctx.beginPath()
          ctx.rect(x + 3, iy, w - 6, ITEM_H - 3)
          ctx.clip()
          ctx.fillText(label, x + w / 2, iy + (ITEM_H - 3) / 2)
          ctx.restore()
        } else if (w > 28 && dep && arr) {
          // Vertical stacked: departure letters on left, arrival on right
          const fontSize = Math.min(10, Math.max(7, Math.floor(w / 4)))
          const lineH = fontSize + 1
          ctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`
          ctx.fillStyle = '#E8ECF4'
          ctx.textBaseline = 'middle'
          const bodyH = ITEM_H - 3
          const textBlockH = Math.max(dep.length, arr.length) * lineH
          const startY = iy + (bodyH - textBlockH) / 2 + lineH / 2

          // Departure on left
          ctx.textAlign = 'left'
          for (let ci = 0; ci < dep.length; ci++) {
            ctx.fillText(dep[ci], x + 4, startY + ci * lineH)
          }
          // Arrival on right
          ctx.textAlign = 'right'
          for (let ci = 0; ci < arr.length; ci++) {
            ctx.fillText(arr[ci], x + w - 4, startY + ci * lineH)
          }
        }

        ctx.globalAlpha = 1
      }

      // --- Ground time indicators between consecutive pucks ---
      ctx.globalAlpha = 1
      for (let j = 0; j < groupItems.length - 1; j++) {
        const prev = groupItems[j]
        const next = groupItems[j + 1]
        if (prev.end_time >= next.start_time) continue // overlapping
        if (next.start_time < vStart && prev.end_time < vStart) continue // both off left
        if (prev.end_time > vEnd && next.start_time > vEnd) continue // both off right

        // True center in px (stable — doesn't move relative to pucks)
        const trueCenterPx = ((prev.end_time + next.start_time) / 2 - vStart) / msPerPx

        // Visible gap bounds (for width check and clamping)
        const gapStartPx = (Math.max(prev.end_time, vStart) - vStart) / msPerPx
        const gapEndPx = (Math.min(next.start_time, vEnd) - vStart) / msPerPx
        const gapW = gapEndPx - gapStartPx
        if (gapW < 16) continue // too narrow

        const gapMinutes = (next.start_time - prev.end_time) / 60000
        const station = prev._flight?.arrival_station ?? ''

        // Clamp label to visible gap with padding so it doesn't touch puck edges
        const PAD = 20
        const cx = Math.max(gapStartPx + PAD, Math.min(gapEndPx - PAD, trueCenterPx))
        const cy = iy + ITEM_H / 2

        // Warning color for short ground times (< 45 min)
        let labelColor = '#5A6478'
        if (gapMinutes < 30) labelColor = '#FF6B4A'
        else if (gapMinutes < 45) labelColor = '#FFB800'

        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'

        if (gapW > 50 && station) {
          // Two lines: station + duration
          ctx.font = '500 9px "IBM Plex Mono", monospace'
          ctx.fillStyle = '#8892A8'
          ctx.fillText(station, cx, cy - 6)
          ctx.font = '9px "IBM Plex Mono", monospace'
          ctx.fillStyle = labelColor
          ctx.fillText(formatGroundTime(gapMinutes), cx, cy + 6)
        } else if (gapW > 28 && station) {
          // Two lines, smaller: station + duration
          ctx.font = '500 7px "IBM Plex Mono", monospace'
          ctx.fillStyle = '#8892A8'
          ctx.fillText(station, cx, cy - 5)
          ctx.font = '7px "IBM Plex Mono", monospace'
          ctx.fillStyle = labelColor
          ctx.fillText(formatGroundTime(gapMinutes), cx, cy + 5)
        } else if (gapW > 28) {
          // Single line: duration only (no station info)
          ctx.font = '8px "IBM Plex Mono", monospace'
          ctx.fillStyle = labelColor
          ctx.fillText(formatGroundTime(gapMinutes), cx, cy)
        }
      }

      // --- Station indicator before first puck / after last puck on row ---
      if (groupItems.length > 0) {
        const first = groupItems[0]
        if (first.start_time > vStart) {
          const gapEndPx = (first.start_time - vStart) / msPerPx
          if (gapEndPx > 20) {
            const station = first._flight?.departure_station ?? ''
            if (station) {
              const cy = iy + ITEM_H / 2
              ctx.textAlign = 'right'
              ctx.textBaseline = 'middle'
              ctx.font = gapEndPx > 50 ? '500 9px "IBM Plex Mono", monospace' : '500 7px "IBM Plex Mono", monospace'
              ctx.fillStyle = '#5A6478'
              ctx.fillText(station, gapEndPx - 4, cy)
            }
          }
        }
        const last = groupItems[groupItems.length - 1]
        if (last.end_time < vEnd) {
          const gapStartPx = (last.end_time - vStart) / msPerPx
          const gapW = W - gapStartPx
          if (gapW > 20) {
            const station = last._flight?.arrival_station ?? ''
            if (station) {
              const cy = iy + ITEM_H / 2
              ctx.textAlign = 'left'
              ctx.textBaseline = 'middle'
              ctx.font = gapW > 50 ? '500 9px "IBM Plex Mono", monospace' : '500 7px "IBM Plex Mono", monospace'
              ctx.fillStyle = '#5A6478'
              ctx.fillText(station, gapStartPx + 4, cy)
            }
          }
        }
      }
    }

    // --- Drag overlay ---
    const dragOv = dragRef.current
    if (dragOv) {
      // Dim source row
      const srcY = dragOv.originRow * ROW_H - sY + HEADER_H
      if (srcY + ROW_H > HEADER_H && srcY < H) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
        ctx.fillRect(0, srcY, W, ROW_H)
      }

      if (dragOv.mode === 'puck' || dragOv.mode === 'multi') {
        // Ambient hint on all valid rows (except origin and current target)
        for (const vi of dragOv.validRows) {
          if (vi === dragOv.originRow || vi === dragOv.targetRow) continue
          const vy = vi * ROW_H - sY + HEADER_H
          if (vy + ROW_H < HEADER_H || vy > H) continue
          ctx.fillStyle = 'rgba(0, 229, 204, 0.07)'
          ctx.fillRect(0, vy, W, ROW_H)
          // Left accent bar
          ctx.fillStyle = 'rgba(0, 229, 204, 0.25)'
          ctx.fillRect(0, vy, 3, ROW_H)
        }

        // Target row highlight
        if (dragOv.targetRow >= 0 && dragOv.targetRow !== dragOv.originRow) {
          const ty = dragOv.targetRow * ROW_H - sY + HEADER_H
          const isValid = dragOv.validRows.has(dragOv.targetRow)
          if (isValid) {
            ctx.fillStyle = 'rgba(0, 229, 204, 0.10)'
            ctx.fillRect(0, ty, W, ROW_H)
            ctx.strokeStyle = 'rgba(0, 229, 204, 0.35)'
          } else {
            ctx.fillStyle = 'rgba(255, 80, 60, 0.10)'
            ctx.fillRect(0, ty, W, ROW_H)
            ctx.strokeStyle = 'rgba(255, 80, 60, 0.35)'
          }
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(0, ty + 0.5)
          ctx.lineTo(W, ty + 0.5)
          ctx.moveTo(0, ty + ROW_H - 0.5)
          ctx.lineTo(W, ty + ROW_H - 0.5)
          ctx.stroke()

          // Ghost pucks: only tail items for puck mode
          if (isValid && dragOv.tailItemIds) {
            const sourceItems = itemsByGroup.get(dragOv.sourceGroupId)
            if (sourceItems) {
              const ghostY = ty + ITEM_PAD
              ctx.globalAlpha = 0.45
              for (const si of sourceItems) {
                if (!dragOv.tailItemIds.has(si.id)) continue
                if (si.end_time < vStart || si.start_time > vEnd) continue
                const gx = (si.start_time - vStart) / msPerPx
                const gw = Math.max(2, (si.end_time - si.start_time) / msPerPx)
                roundRect(ctx, gx, ghostY, gw, ITEM_H, 4)
                ctx.fillStyle = '#2a4060'
                ctx.fill()
                ctx.strokeStyle = '#00E5CC'
                ctx.lineWidth = 1.5
                ctx.stroke()
              }
              ctx.globalAlpha = 1
            }
          }
        }
      } else {
        // Row mode: same as old behavior — green highlight + ghost all source items
        if (dragOv.targetRow >= 0 && dragOv.targetRow !== dragOv.originRow) {
          const targetGroup = groups[dragOv.targetRow]
          if (targetGroup && !targetGroup._isFleetHeader) {
            const ty = dragOv.targetRow * ROW_H - sY + HEADER_H
            ctx.fillStyle = 'rgba(0, 229, 204, 0.10)'
            ctx.fillRect(0, ty, W, ROW_H)
            ctx.strokeStyle = 'rgba(0, 229, 204, 0.35)'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(0, ty + 0.5)
            ctx.lineTo(W, ty + 0.5)
            ctx.moveTo(0, ty + ROW_H - 0.5)
            ctx.lineTo(W, ty + ROW_H - 0.5)
            ctx.stroke()

            const sourceItems = itemsByGroup.get(dragOv.sourceGroupId)
            if (sourceItems) {
              const ghostY = ty + ITEM_PAD
              ctx.globalAlpha = 0.45
              for (const si of sourceItems) {
                if (si.end_time < vStart || si.start_time > vEnd) continue
                const gx = (si.start_time - vStart) / msPerPx
                const gw = Math.max(2, (si.end_time - si.start_time) / msPerPx)
                roundRect(ctx, gx, ghostY, gw, ITEM_H, 4)
                ctx.fillStyle = '#2a4060'
                ctx.fill()
                ctx.strokeStyle = '#00E5CC'
                ctx.lineWidth = 1.5
                ctx.stroke()
              }
              ctx.globalAlpha = 1
            }
          }
        }
      }
    }

    // --- Marquee selection rectangle ---
    const mg = gestureRef.current
    if (mg.state === 'selecting') {
      const mRect = canvasRef.current!.getBoundingClientRect()
      const mx1 = mg.startX - mRect.left, my1 = mg.startY - mRect.top
      const mx2 = mg.selectEndX - mRect.left, my2 = mg.selectEndY - mRect.top
      ctx.fillStyle = 'rgba(59, 130, 246, 0.08)'
      ctx.fillRect(Math.min(mx1, mx2), Math.min(my1, my2), Math.abs(mx2 - mx1), Math.abs(my2 - my1))
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.5)'
      ctx.lineWidth = 1
      ctx.strokeRect(Math.min(mx1, mx2), Math.min(my1, my2), Math.abs(mx2 - mx1), Math.abs(my2 - my1))
    }

    // Re-draw header on top to cover items that scroll behind it
    drawHeader()

    // --- Horizontal scrollbar ---
    const rangeStart = Math.min(dataStart, vStart)
    const rangeEnd = Math.max(dataEnd, vEnd)
    const totalRange = rangeEnd - rangeStart
    if (totalRange > 0) {
      const trackY = H - SCROLLBAR_H - SCROLLBAR_PAD
      const viewSpan = vEnd - vStart
      const thumbW = Math.max(30, (viewSpan / totalRange) * W)
      const scrollableW = W - thumbW
      const scrollFraction = totalRange > viewSpan ? (vStart - rangeStart) / (totalRange - viewSpan) : 0
      const thumbX = scrollableW > 0 ? Math.max(0, Math.min(scrollableW, scrollFraction * scrollableW)) : 0

      // Track
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      roundRect(ctx, 0, trackY, W, SCROLLBAR_H, 4)
      ctx.fill()

      // Thumb
      const sb = scrollbarRef.current
      ctx.fillStyle = sb.hover || sb.dragging ? 'rgba(0, 229, 204, 0.5)' : 'rgba(0, 229, 204, 0.3)'
      roundRect(ctx, thumbX, trackY, thumbW, SCROLLBAR_H, 4)
      ctx.fill()
    }
  }, [groups, itemsByGroup, selectedSet, highlightedSet, dataStart, dataEnd])

  const scheduleDraw = useCallback(() => {
    if (rafId.current) return
    rafId.current = requestAnimationFrame(() => {
      rafId.current = 0
      draw()
    })
  }, [draw])

  // --- FPS counter ---
  useEffect(() => {
    let count = 0
    let lastTime = performance.now()
    let id: number
    const tick = () => {
      count++
      const now = performance.now()
      if (now - lastTime >= 400) {
        const fps = Math.round((count / (now - lastTime)) * 1000)
        if (fpsRef.current) {
          fpsRef.current.textContent = `${fps} fps`
          let fpsColor = '#FF6B4A'
          if (fps >= 50) fpsColor = '#00E5CC'
          else if (fps >= 30) fpsColor = '#FFB800'
          fpsRef.current.style.color = fpsColor
        }
        count = 0
        lastTime = now
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [])

  // --- Resize observer ---
  useEffect(() => {
    draw()
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(() => draw())
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [draw])

  // --- Pulse animation for highlighted items ---
  useEffect(() => {
    if (highlightedSet.size === 0) return
    let running = true
    const tick = () => {
      if (!running) return
      draw()
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return () => { running = false }
  }, [highlightedSet.size > 0, draw]) // eslint-disable-line react-hooks/exhaustive-deps

  // --- Wheel: vertical scroll, horizontal pan, zoom ---
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const maxScrollY = () => Math.max(0, groups.length * ROW_H - (canvas.getBoundingClientRect().height - HEADER_H))

    const commitViewChange = () => {
      clearTimeout(zoomCommitTimer.current)
      zoomCommitTimer.current = window.setTimeout(() => {
        const v = viewRef.current
        onViewChange?.(v.start, v.end, zoomLabel(v.end - v.start))
      }, 200)
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()

      if (e.ctrlKey || e.metaKey) {
        // Zoom
        const rect = canvas.getBoundingClientRect()
        const mouseX = (e.clientX - rect.left) / rect.width
        const { start, end } = viewRef.current
        const span = end - start
        const factor = e.deltaY > 0 ? 1.25 : 0.8
        const maxSpan = dataEnd - dataStart
        const newSpan = Math.max(4 * HOUR, Math.min(maxSpan, span * factor))
        const mouseTime = start + span * mouseX
        viewRef.current = clampView(
          mouseTime - newSpan * mouseX,
          mouseTime + newSpan * (1 - mouseX),
        )
        scheduleDraw()
        commitViewChange()
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5 || (Math.abs(e.deltaX) > 2 && Math.abs(e.deltaY) < 10)) {
        // Horizontal pan (trackpad swipe)
        const rect = canvas.getBoundingClientRect()
        const msPerPx = (viewRef.current.end - viewRef.current.start) / rect.width
        const deltaMs = e.deltaX * msPerPx
        viewRef.current = clampView(viewRef.current.start + deltaMs, viewRef.current.end + deltaMs)
        scheduleDraw()
        commitViewChange()
      } else {
        // Vertical scroll
        scrollYRef.current = Math.max(0, Math.min(maxScrollY(), scrollYRef.current + e.deltaY))
        if (sidebarRef.current) sidebarRef.current.scrollTop = scrollYRef.current
        scheduleDraw()
      }
    }

    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [groups.length, scheduleDraw, onViewChange, dataStart, dataEnd, clampView])

  // --- Sidebar scroll sync → canvas ---
  const handleSidebarScroll = useCallback(() => {
    if (sidebarRef.current) {
      scrollYRef.current = sidebarRef.current.scrollTop
      scheduleDraw()
    }
  }, [scheduleDraw])

  // --- Hit testing ---
  const hitTest = useCallback((clientX: number, clientY: number): GanttItem | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top

    if (my < HEADER_H) return null

    const row = Math.floor((my - HEADER_H + scrollYRef.current) / ROW_H)
    if (row < 0 || row >= groups.length) return null
    const group = groups[row]
    if (group._isFleetHeader) return null

    const groupItems = itemsByGroup.get(group.id)
    if (!groupItems) return null

    const { start: vStart, end: vEnd } = viewRef.current
    const msPerPx = (vEnd - vStart) / rect.width
    const mouseTime = vStart + mx * msPerPx

    for (const item of groupItems) {
      if (mouseTime >= item.start_time && mouseTime <= item.end_time) return item
    }
    return null
  }, [groups, itemsByGroup])

  // --- Row index from clientY ---
  const getRowAtY = useCallback((clientY: number): number => {
    const canvas = canvasRef.current
    if (!canvas) return -1
    const rect = canvas.getBoundingClientRect()
    const my = clientY - rect.top
    if (my < HEADER_H) return -1
    const row = Math.floor((my - HEADER_H + scrollYRef.current) / ROW_H)
    if (row < 0 || row >= groups.length) return -1
    return row
  }, [groups.length])

  // --- Sidebar mousedown: initiates row drag gesture ---
  const handleSidebarMouseDown = useCallback((e: React.MouseEvent, groupId: string, rowIndex: number) => {
    e.preventDefault()
    const g = gestureRef.current
    g.state = 'pending'
    g.startX = e.clientX
    g.startY = e.clientY
    g.hitItem = null
    g.hitGroupId = groupId
    g.hitRow = rowIndex
    g.hitType = 'sidebar'
  }, [])

  // --- Unified gesture: click / pan / vertical drag ---
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const g = gestureRef.current

    const EDGE_ZONE = 60 // px from top/bottom edge that triggers auto-scroll
    const MAX_SCROLL_SPEED = 12 // px per frame at maximum intensity

    const stopAutoScroll = () => {
      if (autoScrollRef.current.rafId) {
        cancelAnimationFrame(autoScrollRef.current.rafId)
        autoScrollRef.current.rafId = 0
      }
    }

    const startAutoScroll = () => {
      if (autoScrollRef.current.rafId) return // already running
      const tick = () => {
        const rect = canvas.getBoundingClientRect()
        const my = autoScrollRef.current.mouseY - rect.top
        const canvasH = rect.height
        const maxSY = Math.max(0, groups.length * ROW_H - (canvasH - HEADER_H))

        let speed = 0
        if (my < HEADER_H + EDGE_ZONE) {
          // Near top — scroll up, intensity grows closer to header
          const depth = Math.max(0, HEADER_H + EDGE_ZONE - my)
          speed = -(depth / EDGE_ZONE) * MAX_SCROLL_SPEED
        } else if (my > canvasH - EDGE_ZONE) {
          // Near bottom — scroll down
          const depth = Math.max(0, my - (canvasH - EDGE_ZONE))
          speed = (depth / EDGE_ZONE) * MAX_SCROLL_SPEED
        }

        if (speed !== 0 && (g.state === 'dragging-puck' || g.state === 'dragging-row' || g.state === 'dragging-multi')) {
          scrollYRef.current = Math.max(0, Math.min(maxSY, scrollYRef.current + speed))
          if (sidebarRef.current) sidebarRef.current.scrollTop = scrollYRef.current
          // Recompute target row at current mouse position
          if (dragRef.current) {
            const row = Math.floor((my - HEADER_H + scrollYRef.current) / ROW_H)
            dragRef.current.targetRow = row >= 0 && row < groups.length ? row : -1
          }
          scheduleDraw()
          autoScrollRef.current.rafId = requestAnimationFrame(tick)
        } else {
          autoScrollRef.current.rafId = 0
        }
      }
      autoScrollRef.current.rafId = requestAnimationFrame(tick)
    }

    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return

      // Scrollbar hit test
      const sbRect = canvas.getBoundingClientRect()
      const sbMy = e.clientY - sbRect.top
      const sbTrackY = sbRect.height - SCROLLBAR_H - SCROLLBAR_PAD
      if (sbMy >= sbTrackY - SCROLLBAR_PAD) {
        const mx = e.clientX - sbRect.left
        const W = sbRect.width
        const { start: vStart, end: vEnd } = viewRef.current
        const viewSpan = vEnd - vStart
        const rangeStart = Math.min(dataStart, vStart)
        const rangeEnd = Math.max(dataEnd, vEnd)
        const totalRange = rangeEnd - rangeStart
        if (totalRange > 0) {
          const thumbW = Math.max(30, (viewSpan / totalRange) * W)
          const scrollableW = W - thumbW
          const scrollFraction = totalRange > viewSpan ? (vStart - rangeStart) / (totalRange - viewSpan) : 0
          const thumbX = scrollableW > 0 ? Math.max(0, Math.min(scrollableW, scrollFraction * scrollableW)) : 0

          if (mx >= thumbX && mx <= thumbX + thumbW) {
            // Start thumb drag
            scrollbarRef.current = { hover: true, dragging: true, anchorX: e.clientX, anchorStart: vStart, anchorEnd: vEnd }
          } else {
            // Click on track → jump viewport center to click position
            const clickFraction = mx / W
            const clickTime = rangeStart + clickFraction * totalRange
            const jumped = clampView(clickTime - viewSpan / 2, clickTime - viewSpan / 2 + viewSpan)
            viewRef.current = jumped
            scrollbarRef.current = { hover: true, dragging: true, anchorX: e.clientX, anchorStart: jumped.start, anchorEnd: jumped.end }
            scheduleDraw()
          }
          e.preventDefault()
          canvas.style.cursor = 'grabbing'
          return
        }
      }

      // Skip if sidebar already initiated a gesture
      if (g.state !== 'idle') return
      const item = hitTest(e.clientX, e.clientY)
      const row = getRowAtY(e.clientY)
      g.state = 'pending'
      g.startX = e.clientX
      g.startY = e.clientY
      g.hitItem = item
      g.hitGroupId = item ? item.group : ''
      g.hitRow = row
      g.hitType = 'canvas'
    }

    const onMove = (e: MouseEvent) => {
      if (scrollbarRef.current.dragging) {
        const sbRect = canvas.getBoundingClientRect()
        const W = sbRect.width
        const { anchorX, anchorStart, anchorEnd } = scrollbarRef.current
        const viewSpan = anchorEnd - anchorStart
        const rangeStart = Math.min(dataStart, anchorStart)
        const rangeEnd = Math.max(dataEnd, anchorEnd)
        const totalRange = rangeEnd - rangeStart
        const thumbW = Math.max(30, (viewSpan / totalRange) * W)
        const scrollableW = W - thumbW
        if (scrollableW > 0) {
          const pxDelta = e.clientX - anchorX
          const timeDelta = (pxDelta / scrollableW) * (totalRange - viewSpan)
          const newStart = anchorStart + timeDelta
          viewRef.current = clampView(newStart, newStart + viewSpan)
        }
        scheduleDraw()
        return
      }
      if (g.state === 'idle') return
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (g.state === 'pending' && dist > 4) {
        if (g.hitType === 'sidebar') {
          // Sidebar row drag → row mode
          g.state = 'dragging-row'
          const allNonFleetRows = new Set<number>()
          for (let i = 0; i < groups.length; i++) {
            if (!groups[i]._isFleetHeader) allNonFleetRows.add(i)
          }
          dragRef.current = {
            mode: 'row',
            item: null,
            sourceGroupId: g.hitGroupId,
            originRow: g.hitRow,
            targetRow: -1,
            validRows: allNonFleetRows,
            tailItemIds: null,
          }
          canvas.style.cursor = 'grabbing'
        } else if (g.hitItem && marqueeSet.has(g.hitItem.id) && Math.abs(dy) > Math.abs(dx)) {
          // Multi-puck drag (marquee-selected group)
          g.state = 'dragging-multi'
          const validRows = findValidDropRowsForGroup(marqueeSet, g.hitGroupId, groups, itemsByGroup)
          dragRef.current = {
            mode: 'multi',
            item: g.hitItem,
            sourceGroupId: g.hitGroupId,
            originRow: g.hitRow,
            targetRow: -1,
            validRows,
            tailItemIds: marqueeSet,
          }
          canvas.style.cursor = 'grabbing'
        } else if (g.hitItem && Math.abs(dy) > Math.abs(dx)) {
          // Canvas puck drag → puck mode
          g.state = 'dragging-puck'
          const validRows = findValidDropRows(g.hitItem, groups, itemsByGroup)
          const tailIds = computeTailIds(g.hitItem, itemsByGroup)
          dragRef.current = {
            mode: 'puck',
            item: g.hitItem,
            sourceGroupId: g.hitGroupId,
            originRow: g.hitRow,
            targetRow: -1,
            validRows,
            tailItemIds: tailIds,
          }
          canvas.style.cursor = 'grabbing'
        } else if (g.hitItem) {
          // Horizontal drag on a puck → panning
          g.state = 'panning'
          panAnchor.current = { x: g.startX, startMs: viewRef.current.start, endMs: viewRef.current.end }
          canvas.style.cursor = 'grabbing'
        } else if (e.metaKey || e.ctrlKey) {
          // Modifier + empty space drag → pan
          g.state = 'panning'
          panAnchor.current = { x: g.startX, startMs: viewRef.current.start, endMs: viewRef.current.end }
          canvas.style.cursor = 'grabbing'
        } else {
          // Empty space drag → marquee selection
          g.state = 'selecting'
          g.selectEndX = e.clientX
          g.selectEndY = e.clientY
          canvas.style.cursor = 'crosshair'
        }
      }

      if (g.state === 'dragging-puck' || g.state === 'dragging-row' || g.state === 'dragging-multi') {
        if (dragRef.current) dragRef.current.targetRow = getRowAtY(e.clientY)
        autoScrollRef.current.mouseY = e.clientY
        startAutoScroll()
        scheduleDraw()
      }

      if (g.state === 'selecting') {
        g.selectEndX = e.clientX
        g.selectEndY = e.clientY
        scheduleDraw()
      }

      if (g.state === 'panning') {
        const pdx = e.clientX - panAnchor.current.x
        const W = canvas.getBoundingClientRect().width
        const msPx = (panAnchor.current.endMs - panAnchor.current.startMs) / W
        viewRef.current = clampView(
          panAnchor.current.startMs - pdx * msPx,
          panAnchor.current.endMs - pdx * msPx,
        )
        scheduleDraw()
      }
    }

    const onUp = () => {
      stopAutoScroll()
      if (scrollbarRef.current.dragging) {
        scrollbarRef.current.dragging = false
        canvas.style.cursor = scrollbarRef.current.hover ? 'pointer' : ''
        const v = viewRef.current
        onViewChange?.(v.start, v.end, zoomLabel(v.end - v.start))
        scheduleDraw()
        return
      }
      if (g.state === 'dragging-puck') {
        const dr = dragRef.current
        if (dr && dr.targetRow >= 0 && dr.targetRow !== dr.originRow && dr.validRows.has(dr.targetRow)) {
          const tg = groups[dr.targetRow]
          if (tg && !tg._isFleetHeader) onItemMove(dr.sourceGroupId, tg.id, dr.item?.id)
        } else if (dr && dr.targetRow >= 0 && dr.targetRow !== dr.originRow && !dr.validRows.has(dr.targetRow)) {
          const tg = groups[dr.targetRow]
          if (tg && !tg._isFleetHeader && dr.item) onLineBreak(dr.sourceGroupId, dr.item.id)
        }
        dragRef.current = null
        scheduleDraw()
      } else if (g.state === 'dragging-multi') {
        const dr = dragRef.current
        if (dr && dr.targetRow >= 0 && dr.targetRow !== dr.originRow && dr.validRows.has(dr.targetRow)) {
          const tg = groups[dr.targetRow]
          if (tg && !tg._isFleetHeader) {
            onMultiItemMove(dr.sourceGroupId, tg.id, Array.from(dr.tailItemIds ?? []))
          }
        }
        dragRef.current = null
        scheduleDraw()
      } else if (g.state === 'selecting') {
        // Convert marquee to time range and find overlapping pucks on the hit row
        const rect = canvas.getBoundingClientRect()
        const { start: vStart, end: vEnd } = viewRef.current
        const msPerPx = (vEnd - vStart) / rect.width
        const x1 = Math.min(g.startX, g.selectEndX) - rect.left
        const x2 = Math.max(g.startX, g.selectEndX) - rect.left
        const t1 = vStart + x1 * msPerPx
        const t2 = vStart + x2 * msPerPx
        const rowGroup = g.hitRow >= 0 && g.hitRow < groups.length ? groups[g.hitRow] : null
        if (rowGroup && !rowGroup._isFleetHeader) {
          const gItems = itemsByGroup.get(rowGroup.id) ?? []
          const hit = gItems.filter(it => it.start_time < t2 && it.end_time > t1)
          if (hit.length > 1) {
            onMultiSelect(hit.map(it => it.id))
          } else if (hit.length === 1) {
            onItemSelect(hit[0].id)
          } else {
            onItemDeselect()
          }
        } else {
          onItemDeselect()
        }
      } else if (g.state === 'dragging-row') {
        const dr = dragRef.current
        if (dr && dr.targetRow >= 0 && dr.targetRow !== dr.originRow) {
          const tg = groups[dr.targetRow]
          if (tg && !tg._isFleetHeader) onItemMove(dr.sourceGroupId, tg.id)
        }
        dragRef.current = null
        scheduleDraw()
      } else if (g.state === 'panning') {
        const v = viewRef.current
        onViewChange?.(v.start, v.end, zoomLabel(v.end - v.start))
      } else if (g.state === 'pending') {
        if (g.hitType === 'sidebar') {
          // Sidebar click → select row
          if (g.hitGroupId) onGroupSelect(g.hitGroupId)
        } else if (g.hitItem) {
          onItemSelect(g.hitItem.id)
        } else {
          onItemDeselect()
        }
      }
      g.state = 'idle'
      g.hitType = 'canvas'
      canvas.style.cursor = ''
    }

    canvas.addEventListener('mousedown', onDown)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      stopAutoScroll()
      canvas.removeEventListener('mousedown', onDown)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [groups, itemsByGroup, hitTest, getRowAtY, scheduleDraw, onViewChange, onItemSelect, onItemDeselect, onItemMove, onLineBreak, onMultiSelect, onMultiItemMove, onGroupSelect, marqueeSet, dataStart, dataEnd, clampView])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (gestureRef.current.state !== 'idle') { setTooltip(null); return }
    const canvas = canvasRef.current

    // Scrollbar hover detection
    if (canvas && !scrollbarRef.current.dragging) {
      const rect = canvas.getBoundingClientRect()
      const my = e.clientY - rect.top
      const trackY = rect.height - SCROLLBAR_H - SCROLLBAR_PAD
      const wasHover = scrollbarRef.current.hover
      if (my >= trackY - SCROLLBAR_PAD) {
        scrollbarRef.current.hover = true
        canvas.style.cursor = 'pointer'
        setTooltip(null)
        if (!wasHover) scheduleDraw()
        return
      } else if (wasHover) {
        scrollbarRef.current.hover = false
        scheduleDraw()
      }
    }

    const item = hitTest(e.clientX, e.clientY)
    if (item) {
      setTooltip({ item, x: e.clientX, y: e.clientY })
      if (canvas) canvas.style.cursor = 'grab'
    } else {
      setTooltip(null)
      if (canvas) canvas.style.cursor = ''
    }
  }, [hitTest, scheduleDraw])

  const totalH = groups.length * ROW_H

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>
      {/* Sidebar */}
      <div
        ref={sidebarRef}
        className="gantt-sidebar"
        onScroll={handleSidebarScroll}
        style={{
          width: SIDEBAR_W, minWidth: SIDEBAR_W,
          overflowY: 'auto', overflowX: 'hidden',
          background: '#131B2E',
          borderRight: '1px solid rgba(255,255,255,0.1)',
          paddingTop: HEADER_H,
        }}
      >
        <div style={{ height: totalH }}>
          {groups.map((g, i) => (
            <div
              key={g.id}
              style={{ height: ROW_H, borderBottom: '1px solid rgba(255,255,255,0.04)', cursor: !g._isFleetHeader ? 'grab' : undefined }}
              onMouseDown={!g._isFleetHeader ? (e) => handleSidebarMouseDown(e, g.id, i) : undefined}
            >
              <FleetSidebar
                group={g}
                onToggleFleet={g._isFleetHeader ? () => onToggleFleet(g.title as string) : undefined}
                onSelectRow={undefined}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Canvas */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setTooltip(null)}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
        {/* FPS */}
        <span ref={fpsRef} style={{
          position: 'absolute', bottom: 20, right: 8, zIndex: 20,
          fontFamily: '"IBM Plex Mono", monospace', fontSize: '11px',
          color: '#5A6478', pointerEvents: 'none',
          background: 'rgba(11,16,33,0.85)', padding: '2px 6px',
          borderRadius: '4px', border: '1px solid rgba(255,255,255,0.06)',
        }}>-- fps</span>
      </div>

      {/* Tooltip */}
      {tooltip?.item._flight && (
        <div style={{
          position: 'fixed', left: tooltip.x + 12, top: tooltip.y - 44,
          background: '#1a2340', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '4px', padding: '6px 10px', zIndex: 100,
          fontFamily: '"IBM Plex Mono", monospace', fontSize: '11px',
          color: '#E8ECF4', pointerEvents: 'none', whiteSpace: 'nowrap',
        }}>
          {tooltip.item._flight.flight_number} · {tooltip.item._flight.departure_station} → {tooltip.item._flight.arrival_station}
          {tooltip.item._flight.block_minutes
            ? ` · ${Math.floor(tooltip.item._flight.block_minutes / 60)}h${String(tooltip.item._flight.block_minutes % 60).padStart(2, '0')}m`
            : ''}
        </div>
      )}
    </div>
  )
}
