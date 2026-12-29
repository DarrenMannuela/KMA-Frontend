import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoxWidth } from '@/components/dashboard/trend'
import { formatRp } from '@/utils/money'
import { barTo, COLORS, niceTicks, shortRp } from './chartParts'

/* The two charts over time, on the dashboard and in Finance, on a computer and
 * a phone: MoneyChart (invoiced beside spent, month by month) and CashChart
 * (cash in and out). Both are read the same way: one month is always picked
 * (the one pointed at, else the page's own, else the last with anything in
 * it), and its figures stand over the bars. They name the colours too, so
 * neither has a legend of its own, and nothing pops up under the finger. */

/** From here on a card has room for the figures in one row, to the rupiah. */
const ROOMY = 620

/** Which column is picked. A mouse picks by pointing; a finger by tapping or
 *  drawing across, and that stays; the arrow keys step. */
function usePick(n: number, selected: number | null | undefined, fallback: number) {
  const [over, setOver] = useState<number | null>(null)
  const [kept, setKept] = useState<number | null>(null)
  const wanted = over ?? kept ?? selected ?? fallback
  return { active: Math.max(0, Math.min(n - 1, wanted)), setOver, setKept }
}
type Pick = ReturnType<typeof usePick>

/** The last column with anything in it, or the last one there is. */
function lastFilled(n: number, filled: (i: number) => boolean) {
  for (let i = n - 1; i >= 0; i--) if (filled(i)) return i
  return n - 1
}

interface Plotted {
  y: (v: number) => number
  x: (i: number) => number
  slot: number
}

/** The plot both share: hairlines with their amounts, the picked column's band
 *  and its name in a pill, and the picking itself. `foot` is a second line
 *  under the names, where there's room for it. */
function Plot({ width, height, labels, ticks, pick, onSelect, label, foot, children }: {
  width: number
  height: number
  labels: string[]
  ticks: number[]
  pick: Pick
  onSelect?: (i: number) => void
  /** What the chart shows, for a screen reader; the figures are in its table. */
  label: string
  foot?: (i: number) => { text: string; className: string }
  children: (p: Plotted) => React.ReactNode
}) {
  const pressed = useRef(false)
  const n = labels.length
  const { active, setOver, setKept } = pick
  const lo = ticks[0], hi = ticks[ticks.length - 1]
  const left = Math.max(...ticks.map(v => shortRp(v).length)) * 5.8 + 12
  const slot = Math.max(0, width - left) / Math.max(1, n)
  const showFoot = !!foot && slot >= 40
  const bottom = showFoot ? 46 : 28
  const plotH = height - 8 - bottom
  const y = (v: number) => 8 + plotH - ((v - lo) / (hi - lo || 1)) * plotH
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
      {ticks.map(v => (
        <g key={v}>
          <line x1={left} x2={width} y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--chart-zero)' : 'var(--chart-grid)'} />
          <text x={left - 9} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--chart-text)">{shortRp(v)}</text>
        </g>
      ))}
      {children({ y, x, slot })}
      {names.map((name, i) => {
        const on = i === active
        const under = showFoot ? foot!(i) : null
        const mid = height - bottom + 17
        return (
          <g key={i}>
            {on && <rect x={x(i) - pill(i) / 2} y={mid - 11} width={pill(i)} height={22} rx={11} className="fill-navy-900 dark:fill-gold-500" />}
            {labelled(i) && <text x={x(i)} y={mid + 4} textAnchor="middle" fontSize="12" fontWeight={on ? 700 : 500} className={on ? 'fill-white dark:fill-navy-950' : 'fill-slate-500 dark:fill-slate-400'}>{name}</text>}
            {under && <text x={x(i)} y={height - 6} textAnchor="middle" fontSize={slot < 54 ? 10.5 : 11.5} fontWeight={600} style={{ fontFamily: 'var(--font-num)' }} className={under.className}>{slot < 54 ? under.text.replace(/\s/g, '') : under.text}</text>}
          </g>
        )
      })}
    </svg>
  )
}

const strong = 'font-mono font-semibold tabular-nums text-navy-900 dark:text-white'
const quiet = 'text-slate-600 dark:text-slate-300'

function Swatch({ color, line = false }: { color: string; line?: boolean }) {
  return <span aria-hidden className={`shrink-0 ${line ? 'h-[3px] w-3 rounded-full' : 'h-2.5 w-2.5 rounded-[3px]'}`} style={{ background: color }} />
}

/** The picked month over the bars: its name, what it came to, and `children`
 *  for what that's made of. */
function Readout({ roomy, name, amount, bad, word, note, children }: {
  roomy: boolean
  name: string
  amount: string
  bad: boolean
  word: string
  note?: string | null
  children: React.ReactNode
}) {
  return (
    <div className={roomy ? 'mb-5 flex items-start justify-between gap-6' : 'mb-4'}>
      <div className="min-w-0">
        <p className={`text-sm ${quiet}`}>{name}</p>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <span className="whitespace-nowrap font-mono text-2xl font-bold leading-8 tracking-[-0.015em] tabular-nums text-navy-900 dark:text-white">{amount}</span>
          <span className={`text-sm font-semibold ${bad ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>{word}</span>
        </p>
        {/* Kept for a month without one, so the bars don't jump as they're
            pointed at. */}
        {note !== undefined && <p className="min-h-[1.125rem] text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      </div>
      {children}
    </div>
  )
}

export interface MoneyMonth {
  /** Under its bars, "Okt"; and in full, "Oktober 2026". */
  label: string
  name: string
  invoiced: number
  /** The part of it that's still unpaid. */
  unpaid: number
  production: number
  operations: number
  /** The same month a year before, when there was anything in it. */
  lastYearProfit?: number
}

/** Month by month: what was invoiced (paid, with the unpaid part lighter on
 *  top) beside what was spent (production, operations on top). The picked
 *  month's profit and figures are over it, each month's profit under its
 *  bars. `onSelect`: a click on a month goes to it. */
export function MoneyChart({ data, selected, onSelect, height = 230 }: {
  data: MoneyMonth[]
  selected?: number | null
  onSelect?: (i: number) => void
  height?: number
}) {
  const { t } = useTranslation()
  const [box, width] = useBoxWidth<HTMLDivElement>()
  const spent = (m: MoneyMonth) => m.production + m.operations
  const profit = (m: MoneyMonth) => m.invoiced - spent(m)
  const pick = usePick(data.length, selected, lastFilled(data.length, i => !!(data[i].invoiced || spent(data[i]))))
  if (!data.length) return null
  const roomy = width >= ROOMY
  const m = data[pick.active]
  const word = (v: number) => t(v < 0 ? 'common.loss' : 'common.profit')
  const ticks = niceTicks(0, Math.max(1, ...data.map(d => Math.max(d.invoiced, spent(d)))), 3)

  const side = (title: string, total: number, parts: [string, number, string][]) => (
    <div className={roomy ? 'w-44' : 'min-w-0'}>
      <dt className={`text-xs ${quiet}`}>{title}</dt>
      <dd className={`text-base leading-6 ${strong}`}>{formatRp(total)}</dd>
      {parts.map(([label, v, color]) => (
        <dd key={label} className={`mt-0.5 flex items-center gap-1.5 text-xs ${quiet}`} title={formatRp(v)}>
          <Swatch color={color} /> <span className="truncate">{label}</span> <span className={`ml-auto whitespace-nowrap ${strong}`}>{shortRp(v)}</span>
        </dd>
      ))}
    </div>
  )
  return (
    <div ref={box} className="relative">
      {width > 0 && (
        <>
          <div aria-live="polite">
            <Readout roomy={roomy} name={m.name} amount={formatRp(Math.abs(profit(m)))} bad={profit(m) < 0} word={word(profit(m))}
              note={data.some(d => d.lastYearProfit != null)
                ? m.lastYearProfit != null ? t('financeCharts.lastYearWas', { word: word(m.lastYearProfit).toLowerCase(), amount: formatRp(Math.abs(m.lastYearProfit)) }) : null
                : undefined}>
              <dl className={roomy ? 'flex shrink-0 gap-8' : 'mt-3 grid grid-cols-2 gap-x-5'}>
                {side(t('financeCharts.invoiced'), m.invoiced, [[t('common.paid'), m.invoiced - m.unpaid, COLORS.invoiced], [t('common.unpaid'), m.unpaid, COLORS.unpaid]])}
                {side(t('financeCharts.spent'), spent(m), [[t('common.production'), m.production, COLORS.production], [t('common.operations'), m.operations, COLORS.operations]])}
              </dl>
            </Readout>
          </div>
          <Plot width={width} height={height} labels={data.map(d => d.label)} ticks={ticks} pick={pick} onSelect={onSelect} label={t('financeCharts.trendAria')}
            foot={i => {
              const p = profit(data[i])
              const any = data[i].invoiced || spent(data[i])
              return {
                text: any ? `${p > 0 ? '+' : ''}${shortRp(p)}` : '–',
                className: !any ? 'fill-slate-400 dark:fill-slate-500' : p < 0 ? 'fill-red-600 dark:fill-red-400' : 'fill-green-700 dark:fill-green-400',
              }
            }}>
            {({ x, y, slot }) => {
              const w = Math.max(3, Math.min(20, (slot - 8) / 2))
              // Two amounts in one bar, a hair apart; only the top is rounded.
              const stack = (left: number, lower: number, upper: number, fills: [string, string]) => (
                <>
                  <path d={barTo(left, w, y(0), y(lower), upper <= 0)} fill={fills[0]} />
                  {upper > 0 && <path d={barTo(left, w, y(lower) - (lower > 0 ? 2 : 0), Math.min(y(lower + upper), y(lower) - 3.5), true)} fill={fills[1]} />}
                </>
              )
              return data.map((d, i) => (
                <g key={i}>
                  {stack(x(i) - w - 1, d.invoiced - d.unpaid, d.unpaid, [COLORS.invoiced, COLORS.unpaid])}
                  {stack(x(i) + 1, d.production, d.operations, [COLORS.production, COLORS.operations])}
                </g>
              ))
            }}
          </Plot>
        </>
      )}
      {/* The same figures as a table, for a screen reader. In a box: a table
          itself can't be narrower than what's in it, and widened the page. */}
      <div className="sr-only"><table>
        <caption>{t('financeCharts.trendAria')}</caption>
        <thead><tr>{['common.date', 'common.paid', 'common.unpaid', 'common.production', 'common.operations', 'common.profit'].map(k => <th key={k}>{t(k)}</th>)}</tr></thead>
        <tbody>{data.map(d => <tr key={d.name}><td>{d.name}</td>{[d.invoiced - d.unpaid, d.unpaid, d.production, d.operations, profit(d)].map((v, i) => <td key={i}>{formatRp(v)}</td>)}</tr>)}</tbody>
      </table></div>
    </div>
  )
}

export interface CashBucket { label: string; name: string; cashIn: number; cashOut: number }

/** Cash in (up) and out (down) per week or month, with the balance those add
 *  up to as a line over them, as far as `upTo` (today's). */
export function CashChart({ data, upTo, height = 220 }: { data: CashBucket[]; upTo: number; height?: number }) {
  const { t } = useTranslation()
  const [box, width] = useBoxWidth<HTMLDivElement>()
  const pick = usePick(data.length, null, lastFilled(data.length, i => !!(data[i].cashIn || data[i].cashOut)))
  if (!data.length) return null
  const roomy = width >= ROOMY
  let running = 0
  const balance = data.map(d => (running += d.cashIn - d.cashOut))
  const b = data[pick.active]
  const net = b.cashIn - b.cashOut
  const drawn = balance.slice(0, Math.max(1, upTo + 1))
  const ticks = niceTicks(Math.min(0, ...data.map(d => -d.cashOut), ...balance), Math.max(1, ...data.map(d => d.cashIn), ...balance), 4)
  const figures: [string, number, string, boolean?][] = [
    [t('financeCharts.in'), b.cashIn, COLORS.cashIn],
    [t('financeCharts.out'), b.cashOut, COLORS.cashOut],
    [t(roomy ? 'financeCharts.runningBalance' : 'financeCharts.balance'), balance[pick.active], COLORS.balance, true],
  ]
  return (
    <div ref={box} className="relative">
      {width > 0 && (
        <>
          <div aria-live="polite">
            <Readout roomy={roomy} name={b.name} amount={formatRp(net).replace('-', '−')} bad={net < 0} word={t(net < 0 ? 'financeCharts.moreOut' : 'financeCharts.moreIn')}>
              <dl className={roomy ? 'flex shrink-0 gap-8' : 'mt-3 grid grid-cols-3 gap-x-3'}>
                {figures.map(([label, v, color, line]) => (
                  <div key={label} className="min-w-0" title={formatRp(v)}>
                    <dt className={`flex items-center gap-1.5 text-xs ${quiet}`}><Swatch color={color} line={line} /> <span className="truncate">{label}</span></dt>
                    <dd className={`text-base leading-6 ${strong}`}>{roomy ? formatRp(v) : shortRp(v)}</dd>
                  </div>
                ))}
              </dl>
            </Readout>
          </div>
          <Plot width={width} height={height} labels={data.map(d => d.label)} ticks={ticks} pick={pick} label={t('financeCharts.cashAria')}>
            {({ x, y, slot }) => {
              const w = Math.max(3, Math.min(22, slot * 0.5))
              const line = drawn.map((v, i) => (i ? `C${(x(i - 1) + x(i)) / 2},${y(drawn[i - 1])} ${(x(i - 1) + x(i)) / 2},${y(v)} ${x(i)},${y(v)}` : `M${x(0)},${y(v)}`)).join('')
              const dot = Math.min(pick.active, drawn.length - 1)
              return (
                <>
                  {data.map((d, i) => (
                    <g key={i}>
                      <path d={barTo(x(i) - w / 2, w, y(0), y(d.cashIn), true)} fill={COLORS.cashIn} />
                      <path d={barTo(x(i) - w / 2, w, y(0), y(-d.cashOut), true)} fill={COLORS.cashOut} />
                    </g>
                  ))}
                  <path d={line} fill="none" stroke="var(--chart-surface)" strokeWidth="5" strokeLinecap="round" />
                  <path d={line} fill="none" stroke={COLORS.balance} strokeWidth="2" strokeLinecap="round" />
                  <circle cx={x(dot)} cy={y(drawn[dot])} r="4.5" fill={COLORS.balance} stroke="var(--chart-surface)" strokeWidth="2" />
                </>
              )
            }}
          </Plot>
        </>
      )}
      <div className="sr-only"><table>
        <caption>{t('financeCharts.cashAria')}</caption>
        <thead><tr>{['common.date', 'financeCharts.in', 'financeCharts.out', 'financeCharts.runningBalance'].map(k => <th key={k}>{t(k)}</th>)}</tr></thead>
        <tbody>{data.map((d, i) => <tr key={i}><td>{d.name}</td>{[d.cashIn, d.cashOut, balance[i]].map((v, k) => <td key={k}>{formatRp(v)}</td>)}</tr>)}</tbody>
      </table></div>
    </div>
  )
}
