import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoxSize } from '@/components/dashboard/trend'
import { gutter, quiet, shortRp, sign, slotOf, WORDS, type Pick } from './chartParts'

/* What the charts over time are drawn with (MoneyChart, CashChart and the
 * running profit): the plot and its picking, and the picked month's figures
 * over it. */

/** Where a chart is drawn: `height` pixels, or with 'fill' whatever its card
 *  has left (at least `min`), so on a phone the whole page fits the screen,
 *  small or large. */
export function PlotBox({ height, min = 132, children }: { height: number | 'fill'; min?: number; children: (height: number) => React.ReactNode }) {
  const [box, , room] = useBoxSize<HTMLDivElement>()
  if (height !== 'fill') return <>{children(height)}</>
  return (
    <div ref={box} className="relative max-h-[34rem] flex-1" style={{ minHeight: min }}>
      <div className="absolute inset-0">{room > 0 && children(room)}</div>
    </div>
  )
}

/** One scale with its bars or line; a chart can have two, one over the other. */
export interface Panel {
  ticks: number[]
  /** How much of the height it gets. */
  share: number
  /** Room past its ends, for bars that are cut. */
  over?: number
  under?: number
}
interface Plotted {
  /** Each panel's scale. */
  y: ((v: number) => number)[]
  x: (i: number) => number
  slot: number
  left: number
}
const PANEL_GAP = 22
/** What's under a column's name: its text, or on a narrow one a small sign,
 *  pointing up or down in the same colour. */
interface Foot { text: string; className: string; up: boolean | null }

/** The plot the charts over time share: hairlines with their amounts, the picked column's band
 *  and its name in a pill, and the picking itself. `foot` is a second line
 *  under the names. */
export function Plot({ width, height, labels, panels, pick, onSelect, label, foot, children }: {
  width: number
  height: number
  labels: string[]
  panels: Panel[]
  pick: Pick
  onSelect?: (i: number) => void
  /** What the chart shows, for a screen reader; the figures are in its table. */
  label: string
  foot?: (i: number) => Foot
  children: (p: Plotted) => React.ReactNode
}) {
  const pressed = useRef(false)
  const n = labels.length
  const { active, setOver, setKept } = pick
  const left = gutter(panels.flatMap(p => p.ticks))
  const slot = slotOf(width, left, n)
  const words = slot >= WORDS
  const bottom = foot ? (words ? 46 : 42) : 28
  const over = panels.map(p => p.over ?? 8), under = panels.map(p => p.under ?? 0)
  const room = height - bottom - PANEL_GAP * (panels.length - 1) - [...over, ...under].reduce((a, b) => a + b, 0)
  let from = 0
  const y = panels.map((p, k) => {
    const top = from + over[k], h = room * p.share, lo = p.ticks[0], hi = p.ticks[p.ticks.length - 1]
    from = top + h + under[k] + PANEL_GAP
    return (v: number) => top + h - ((v - lo) / (hi - lo || 1)) * h
  })
  const x = (i: number) => left + slot * i + slot / 2
  // A month's initial where its short name doesn't fit; a week's date is
  // thinned out instead.
  const names = labels.map(l => (slot < 34 && /^\p{L}+$/u.test(l) ? l.slice(0, 1) : l))
  const pill = (i: number) => Math.max(22, names[i].length * 7 + 14)
  const every = Math.max(1, Math.ceil(Math.max(...names.map(l => l.length * 7 + 6)) / Math.max(1, slot)))
  const labelled = (i: number) => i === active || (i % every === 0 && Math.abs(i - active) * slot >= (pill(i) + pill(active)) / 2 - 6)
  const at = (e: React.MouseEvent<Element>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - left) / Math.max(1, slot))))
  }
  const step = (e: React.KeyboardEvent) => {
    const to = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: n - 1 }[e.key]
    if (to != null) { e.preventDefault(); setKept(Math.max(0, Math.min(n - 1, to))) }
    else if (e.key === 'Escape') setKept(null)
    else if (onSelect && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setKept(null); onSelect(active) }
  }
  return (
    <svg width={width} height={height} role="img" aria-label={label} tabIndex={0} onKeyDown={step}
      onPointerDown={e => { if (e.pointerType !== 'mouse' && !onSelect) { pressed.current = true; setKept(at(e)) } }}
      onPointerMove={e => { if (e.pointerType === 'mouse') setOver(at(e)); else if (pressed.current) setKept(at(e)) }}
      onPointerUp={() => { pressed.current = false }}
      onPointerCancel={() => { pressed.current = false }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setOver(null) }}
      onClick={e => { if (onSelect) { setKept(null); onSelect(at(e)) } }}
      style={{ touchAction: 'pan-y' }}
      className="block cursor-pointer select-none overflow-visible rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-navy-400">
      <rect x={left + 1} y={0} width={Math.max(0, slot - 2)} height={height} rx={Math.min(14, slot / 3)} fill="var(--chart-band)"
        className="motion-safe:transition-transform motion-safe:duration-200" style={{ transform: `translateX(${slot * active}px)` }} />
      {panels.map((p, k) => p.ticks.map(v => (
        <g key={`${k}:${v}`}>
          <line x1={left} x2={width} y1={y[k](v)} y2={y[k](v)} stroke={v === 0 ? 'var(--chart-zero)' : 'var(--chart-grid)'} />
          <text x={left - 9} y={y[k](v) + 4} textAnchor="end" fontSize="11" fill="var(--chart-text)">{shortRp(v)}</text>
        </g>
      )))}
      {children({ y, x, slot, left })}
      {names.map((name, i) => {
        const on = i === active
        const below = foot?.(i)
        const mid = height - bottom + 17
        return (
          <g key={i}>
            {on && <rect x={x(i) - pill(i) / 2} y={mid - 11} width={pill(i)} height={22} rx={11} className="fill-navy-900 dark:fill-gold-500" />}
            {labelled(i) && <text x={x(i)} y={mid + 4} textAnchor="middle" fontSize="12" fontWeight={on ? 700 : 500} className={on ? 'fill-white dark:fill-navy-950' : 'fill-slate-500 dark:fill-slate-400'}>{name}</text>}
            {below && words && <text x={x(i)} y={height - 6} textAnchor="middle" fontSize={slot < 54 ? 10.5 : 11.5} fontWeight={600} style={{ fontFamily: 'var(--font-num)' }} className={below.className}>{slot < 54 ? below.text.replace(/\s/g, '') : below.text}</text>}
            {below && !words && below.up != null && <path d={sign(x(i), height - 6, below.up)} className={below.className} />}
          </g>
        )
      })}
    </svg>
  )
}

/** The amounts on the bars that are cut, grey on last year's. The biggest first: one that would run
 *  into another's isn't written, and is over the chart once it's picked. */
export function CutAmounts({ items, left, width }: { items: { x: number; y: number; v: number; before?: boolean }[]; left: number; width: number }) {
  const placed: { x: number; y: number; w: number; text: string; before?: boolean }[] = []
  for (const { x, y, v, before } of [...items].sort((a, b) => b.v - a.v)) {
    const text = shortRp(v), w = text.length * 6.4 + 4
    const at = Math.max(left + w / 2, Math.min(width - w / 2, x))
    if (!placed.some(p => p.y === y && Math.abs(p.x - at) < (p.w + w) / 2)) placed.push({ x: at, y, w, text, before })
  }
  return <>{placed.map(p => <text key={`${p.x}:${p.y}`} data-cut x={p.x} y={p.y} textAnchor="middle" fontSize="12" fontWeight={700} style={{ fontFamily: 'var(--font-num)' }} className={p.before ? 'fill-slate-500 dark:fill-slate-400' : 'fill-navy-900 dark:fill-white'}>{p.text}</text>)}</>
}

/** Says which bars are cut, and why. */
export function CutNote({ names }: { names: string[] }) {
  const { t } = useTranslation()
  return names.length > 0 && <p className={`mt-2 text-xs ${quiet}`}>{t('financeCharts.cut', { months: names.join(', ') })}</p>
}

export function Nothing() {
  const { t } = useTranslation()
  return <p className={`px-2 py-10 text-center text-sm ${quiet}`}>{t('financeCharts.nothingInPeriod')}</p>
}

export function Swatch({ color, line = false }: { color: string; line?: boolean }) {
  return <span aria-hidden className={`shrink-0 ${line ? 'h-[3px] w-3 rounded-full' : 'h-2.5 w-2.5 rounded-[3px]'}`} style={{ background: color }} />
}

/** The picked month over the bars: its name, what it came to, and `children`
 *  for what that's made of. */
export function Readout({ roomy, name, amount, bad, word, signed = false, note, children }: {
  roomy: boolean
  name: string
  amount: string
  bad: boolean
  /** None for a month with nothing in it. */
  word: string | null
  /** With the sign that's under each month's name on a narrow chart. */
  signed?: boolean
  note?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className={roomy ? 'mb-5 flex items-start justify-between gap-6' : 'mb-4'}>
      <div className="min-w-0">
        <p className={`text-sm ${quiet}`}>{name}</p>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <span className="whitespace-nowrap font-mono text-2xl font-bold leading-8 tracking-[-0.015em] tabular-nums text-navy-900 dark:text-white">{amount}</span>
          {word && (
            <span className={`text-sm font-semibold ${bad ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>
              {signed && <svg aria-hidden width="9" height="8" className="mr-1 inline-block align-[1px]"><path d={sign(4.5, bad ? 4 : 5, !bad)} fill="currentColor" /></svg>}
              {word}
            </span>
          )}
        </p>
        {/* Kept for a month without one, so the bars don't jump as they're
            pointed at. */}
        {note !== undefined && <p className="min-h-[1.125rem] text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      </div>
      {children}
    </div>
  )
}
