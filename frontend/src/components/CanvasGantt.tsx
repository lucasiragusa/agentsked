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

interface Props {
  groups: GanttGroup[]
  items: GanttItem[]
  initialStart: number
  initialEnd: number
  selectedItems: (string | number)[]
  onItemSelect: (id: string) => void
  onItemDeselect: () => void
  onToggleFleet: (fleet: string) => void
  onGroupSelect: (groupId: string) => void
  onViewChange?: (start: number, end: number, zoom: string) => void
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

export default function CanvasGantt({
  groups, items, initialStart, initialEnd,
  selectedItems, onItemSelect, onItemDeselect,
  onToggleFleet, onGroupSelect, onViewChange,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sidebarRef = useRef<HTMLDivElement>(null)

  // All view state in refs — no React re-renders during gestures
  const viewRef = useRef({ start: initialStart, end: initialEnd })
  const scrollYRef = useRef(0)
  const rafId = useRef(0)
  const isPanning = useRef(false)
  const panAnchor = useRef({ x: 0, startMs: 0, endMs: 0 })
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
        const dimmed = hasSelection && !selectedSet.has(item.id)
        const selected = selectedSet.has(item.id)

        ctx.globalAlpha = dimmed ? 0.3 : 1

        // Puck body
        roundRect(ctx, x, iy, w, ITEM_H, 4)
        ctx.fillStyle = isMaint ? '#5a3a1a' : '#2a4060'
        ctx.fill()

        // Border
        if (selected) {
          ctx.strokeStyle = '#00E5CC'
          ctx.lineWidth = 2
          ctx.stroke()
          // Glow
          ctx.shadowColor = 'rgba(0,229,204,0.4)'
          ctx.shadowBlur = 8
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
        if (next.start_time < vStart || prev.end_time > vEnd) continue // off-screen

        const gapStartPx = (prev.end_time - vStart) / msPerPx
        const gapEndPx = (next.start_time - vStart) / msPerPx
        const gapW = gapEndPx - gapStartPx
        if (gapW < 16) continue // too narrow

        const gapMinutes = (next.start_time - prev.end_time) / 60000
        const station = prev._flight?.arrival_station ?? ''
        const cx = (gapStartPx + gapEndPx) / 2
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
        } else if (gapW > 28) {
          // Single line: duration only
          ctx.font = '8px "IBM Plex Mono", monospace'
          ctx.fillStyle = labelColor
          ctx.fillText(formatGroundTime(gapMinutes), cx, cy)
        }
      }
    }

    // Re-draw header on top to cover items that scroll behind it
    drawHeader()
  }, [groups, itemsByGroup, selectedSet])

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
        const newSpan = Math.max(4 * HOUR, Math.min(14 * DAY, span * factor))
        const mouseTime = start + span * mouseX
        viewRef.current = {
          start: mouseTime - newSpan * mouseX,
          end: mouseTime + newSpan * (1 - mouseX),
        }
        scheduleDraw()
        commitViewChange()
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5 || (Math.abs(e.deltaX) > 2 && Math.abs(e.deltaY) < 10)) {
        // Horizontal pan (trackpad swipe)
        const rect = canvas.getBoundingClientRect()
        const msPerPx = (viewRef.current.end - viewRef.current.start) / rect.width
        const deltaMs = e.deltaX * msPerPx
        viewRef.current.start += deltaMs
        viewRef.current.end += deltaMs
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
  }, [groups.length, scheduleDraw, onViewChange])

  // --- Mouse drag pan ---
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return
      isPanning.current = true
      panAnchor.current = { x: e.clientX, startMs: viewRef.current.start, endMs: viewRef.current.end }
      canvas.style.cursor = 'grabbing'
    }
    const onMove = (e: MouseEvent) => {
      if (!isPanning.current) return
      const dx = e.clientX - panAnchor.current.x
      const W = canvas.getBoundingClientRect().width
      const msPerPx = (panAnchor.current.endMs - panAnchor.current.startMs) / W
      viewRef.current = {
        start: panAnchor.current.startMs - dx * msPerPx,
        end: panAnchor.current.endMs - dx * msPerPx,
      }
      scheduleDraw()
    }
    const onUp = () => {
      if (!isPanning.current) return
      isPanning.current = false
      canvas.style.cursor = ''
      const v = viewRef.current
      onViewChange?.(v.start, v.end, zoomLabel(v.end - v.start))
    }

    canvas.addEventListener('mousedown', onDown)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      canvas.removeEventListener('mousedown', onDown)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [scheduleDraw, onViewChange])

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

  const handleClick = useCallback((e: React.MouseEvent) => {
    if (isPanning.current) return
    const item = hitTest(e.clientX, e.clientY)
    if (item) onItemSelect(item.id)
    else onItemDeselect()
  }, [hitTest, onItemSelect, onItemDeselect])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isPanning.current) { setTooltip(null); return }
    const item = hitTest(e.clientX, e.clientY)
    if (item) setTooltip({ item, x: e.clientX, y: e.clientY })
    else setTooltip(null)
  }, [hitTest])

  const totalH = groups.length * ROW_H

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>
      {/* Sidebar */}
      <div
        ref={sidebarRef}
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
          {groups.map(g => (
            <div key={g.id} style={{ height: ROW_H, borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
              <FleetSidebar
                group={g}
                onToggleFleet={g._isFleetHeader ? () => onToggleFleet(g.title as string) : undefined}
                onSelectRow={!g._isFleetHeader ? () => onGroupSelect(g.id) : undefined}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Canvas */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <canvas
          ref={canvasRef}
          onClick={handleClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setTooltip(null)}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
        {/* FPS */}
        <span ref={fpsRef} style={{
          position: 'absolute', bottom: 8, right: 8, zIndex: 20,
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
