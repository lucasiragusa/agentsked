declare module 'react-calendar-timeline' {
  import type { Component, ReactNode, CSSProperties } from 'react'

  export interface TimelineGroup<T = Record<string, unknown>> {
    id: string | number
    title: ReactNode
    rightTitle?: ReactNode
    stackItems?: boolean
    height?: number
    [key: string]: unknown
  }

  export interface TimelineItem<T = Record<string, unknown>> {
    id: string | number
    group: string | number
    title?: ReactNode
    start_time: number
    end_time: number
    canMove?: boolean
    canResize?: boolean | 'left' | 'right' | 'both'
    canChangeGroup?: boolean
    style?: CSSProperties
    className?: string
    itemProps?: Record<string, unknown>
    [key: string]: unknown
  }

  export interface ItemContext {
    dimensions: {
      left: number
      top: number
      width: number
      height: number
      collisionLeft: number
      collisionWidth: number
    }
    useResizeHandle: boolean
    title: string
    canMove: boolean
    canResizeLeft: boolean
    canResizeRight: boolean
    selected: boolean
    dragging: boolean | null
    dragStart: { x: number; y: number } | null
    dragTime: number | null
    dragGroupDelta: number | null
    resizing: boolean | null
    resizeEdge: 'left' | 'right' | null
    resizeStart: number | null
    resizeTime: number | null
    width: number
  }

  export interface TimelineProps<G extends TimelineGroup = TimelineGroup, I extends TimelineItem = TimelineItem> {
    groups: G[]
    items: I[]
    defaultTimeStart?: Date
    defaultTimeEnd?: Date
    visibleTimeStart?: number
    visibleTimeEnd?: number
    onTimeChange?: (
      visibleTimeStart: number,
      visibleTimeEnd: number,
      updateScrollCanvas: (start: number, end: number) => void
    ) => void
    onItemMove?: (itemId: string | number, dragTime: number, newGroupOrder: number) => void
    onItemResize?: (itemId: string | number, time: number, edge: 'left' | 'right') => void
    onItemSelect?: (itemId: string | number, e: unknown, time: number) => void
    onItemDeselect?: (e: unknown) => void
    onCanvasClick?: (groupId: string | number, time: number, e: unknown) => void
    itemRenderer?: (props: {
      item: I
      itemContext: ItemContext
      getItemProps: (overrideProps?: Record<string, unknown>) => Record<string, unknown>
      getResizeProps: (side?: 'left' | 'right') => Record<string, unknown>
    }) => ReactNode
    groupRenderer?: (props: { group: G }) => ReactNode
    sidebarWidth?: number
    sidebarContent?: ReactNode
    lineHeight?: number
    itemHeightRatio?: number
    stackItems?: boolean
    canMove?: boolean
    canResize?: boolean | 'left' | 'right' | 'both'
    canChangeGroup?: boolean
    minZoom?: number
    maxZoom?: number
    className?: string
    style?: CSSProperties
    keys?: {
      groupIdKey?: string
      groupTitleKey?: string
      groupRightTitleKey?: string
      itemIdKey?: string
      itemTitleKey?: string
      itemDivTitleKey?: string
      itemGroupKey?: string
      itemTimeStartKey?: string
      itemTimeEndKey?: string
    }
    headerRef?: (el: HTMLElement) => void
    scrollRef?: (el: HTMLElement) => void
    selected?: (string | number)[]
    children?: ReactNode
    buffer?: number
  }

  export default class Timeline<
    G extends TimelineGroup = TimelineGroup,
    I extends TimelineItem = TimelineItem
  > extends Component<TimelineProps<G, I>> {}

  export interface DateHeaderProps {
    unit?: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year'
    labelFormat?: string | ((interval: [Date, Date], unit: string, labelWidth: number) => string)
    style?: CSSProperties
    className?: string
    intervalRenderer?: (props: {
      getIntervalProps: (overrideProps?: Record<string, unknown>) => Record<string, unknown>
      intervalContext: {
        interval: { startTime: Date; endTime: Date; labelWidth: number; left: number }
        intervalText: string
      }
    }) => ReactNode
    headerData?: unknown
  }

  export class DateHeader extends Component<DateHeaderProps> {}

  export interface SidebarHeaderProps {
    children?: (props: { getRootProps: (overrideProps?: Record<string, unknown>) => Record<string, unknown> }) => ReactNode
    variant?: 'left' | 'right'
    headerData?: unknown
  }

  export class SidebarHeader extends Component<SidebarHeaderProps> {}

  export interface TimelineHeadersProps {
    children?: ReactNode
    style?: CSSProperties
    className?: string
    calendarHeaderStyle?: CSSProperties
    calendarHeaderClassName?: string
  }

  export class TimelineHeaders extends Component<TimelineHeadersProps> {}
}

declare module 'react-calendar-timeline/dist/style.css' {}
