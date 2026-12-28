import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { useDateLocale } from '@/i18n/dateLocale'
import { monthAt, useBoxWidth } from './trend'

/** The last six months, small: bars for monthly totals (orders, spending),
 *  a filled line for a running balance (AR). Each month has its initial
 *  under it. Pointing at a month (hover; on a phone a tap, or a finger
 *  dragged across) picks it, and the card shows that month's figure where
 *  its comparison usually is (see MonthReadout), never under the finger.
 *  The last month is the current one, still running: its bar is striped and
 *  its point hollow, so an early-in-the-month dip doesn't read as a drop.
 *  `width="fill"` stretches it across its card (phones), so each month is a
 *  finger-sized target. */
export function MiniTrend({ values, months, kind, label, format: fmt, accent = false, width = 132, height = 44, active, onActive }: {
  values: number[]
  months: Date[]
  kind: 'bars' | 'line'
  /** What the figures are, for the screen-reader summary. */
  label: string
  format: (n: number) => string
  accent?: boolean
  width?: number | 'fill'
  height?: number
  active: number | null
  onActive: (i: number | null) => void
}) {
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const patternId = useId()
  const [boxRef, boxWidth] = useBoxWidth<HTMLDivElement>()
  const pressed = useRef(false)
  if (values.length < 2) return null
  const w = width === 'fill' ? boxWidth : width
  const n = values.length
  const labelH = 12
  const plotH = height - labelH - 2
  const slot = w / n
  const max = Math.max(...values, 0) || 1
  const min = kind === 'line' ? Math.min(...values, 0) : 0
  const span = max - min || 1
  const y = (v: number) => 3 + (plotH - 3) - ((v - min) / span) * (plotH - 3)
  const cx = (i: number) => slot * i + slot / 2
  const last = n - 1
  const monthFmt = slot >= 20 ? 'MMM' : 'MMMMM'
  const muted = accent ? 'text-navy-300' : 'text-slate-400 dark:text-slate-500'
  const summary = t('dashboardKpi.trendAria', { label, values: values.map((v, i) => `${format(months[i], 'MMM', { locale: dateLocale })} ${fmt(v)}`).join(', ') })

  const linePts = values.map((v, i) => [cx(i), y(v)] as const)
  const linePath = linePts.map(([x, py], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${py.toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L${cx(last).toFixed(1)},${plotH} L${cx(0).toFixed(1)},${plotH} Z`

  return (
    <div ref={boxRef} className={width === 'fill' ? 'w-full' : 'shrink-0'} style={{ height }}>
      {w > 0 && (
        <svg
          width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={summary}
          // Focusable: the arrow keys step through the months.
          tabIndex={0}
          onFocus={() => { if (active == null) onActive(last) }}
          onBlur={() => onActive(null)}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); onActive(Math.max(0, (active ?? last) - 1)) }
            else if (e.key === 'ArrowRight') { e.preventDefault(); onActive(Math.min(last, (active ?? last) + 1)) }
            else if (e.key === 'Escape') onActive(null)
          }}
          // A mouse picks by hovering; a finger by tapping (again to let go)
          // or dragging sideways. Up-and-down still scrolls the page.
          onPointerDown={e => {
            pressed.current = true
            const i = monthAt(e, n)
            onActive(e.pointerType !== 'mouse' && active === i ? null : i)
          }}
          onPointerMove={e => { if (e.pointerType === 'mouse' || pressed.current) onActive(monthAt(e, n)) }}
          onPointerUp={() => { pressed.current = false }}
          onPointerCancel={() => { pressed.current = false }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') onActive(null) }}
          style={{ touchAction: 'pan-y' }}
          className="overflow-visible block rounded outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current"
        >
          <defs>
            <linearGradient id={`${patternId}-fade`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity={0.3} />
              <stop offset="1" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
            <pattern id={patternId} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="4" height="4" fill="currentColor" opacity="0.25" />
              <rect width="1.6" height="4" fill="currentColor" />
            </pattern>
          </defs>
          {/* The picked month's column, faintly. */}
          {active != null && <rect x={slot * active + 1} y={0} width={Math.max(0, slot - 2)} height={plotH + 1} rx={4} fill="currentColor" opacity={0.08} />}
          {/* Baseline */}
          <line x1={0} x2={w} y1={plotH + 0.5} y2={plotH + 0.5} stroke="currentColor" strokeOpacity={0.18} />
          {kind === 'bars' ? values.map((v, i) => {
            const bw = Math.min(width === 'fill' ? 22 : 14, slot * 0.58)
            const top = y(v)
            const h = Math.max(v > 0 ? 2 : 0, plotH - top)
            const isActive = active === i
            return (
              <rect key={i} x={cx(i) - bw / 2} y={plotH - h} width={bw} height={h} rx={Math.min(2, bw / 2)}
                fill={i === last ? `url(#${patternId})` : 'currentColor'}
                opacity={isActive || active == null ? (i === last ? 1 : 0.85) : 0.35} />
            )
          }) : (
            <>
              <path d={areaPath} fill={`url(#${patternId}-fade)`} />
              <path d={linePath} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
              {linePts.map(([x, py], i) => (
                <circle key={i} cx={x} cy={py} r={active === i ? 3.5 : i === last ? 3 : 1.75}
                  fill={i === last ? (accent ? '#131a32' : 'var(--chart-surface)') : 'currentColor'}
                  stroke="currentColor" strokeWidth={i === last ? 1.75 : 0} />
              ))}
            </>
          )}
          {months.map((m, i) => (
            <text key={i} x={cx(i)} y={height - 1} textAnchor="middle" fontSize={width === 'fill' ? 10 : 9} fill="currentColor"
              className={i === last || active === i ? '' : muted} fontWeight={i === last || active === i ? 600 : 400}>
              {format(m, monthFmt, { locale: dateLocale })}
            </text>
          ))}
        </svg>
      )}
    </div>
  )
}
