import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoxWidth } from '@/components/dashboard/trend'
import { formatRp } from '@/utils/money'
import { barTo, barTop, COLORS, CUT_ROOM, cutBar, niceTicks, shortRp } from './chartParts'

/* The two charts over time, on the dashboard and in Finance, on a computer and
 * a phone: MoneyChart (invoiced beside spent, month by month) and CashChart
 * (cash in and out, under the balance they add up to). Both are read the same way: one month is always picked
 * (the one pointed at, else the page's own, else the last with anything in
 * it), and its figures stand over the bars. They name the colours too, so
 * neither has a legend of its own, and nothing pops up under the finger. A
 * month that towers over the others is cut, with its amount on top, so the
 * others can still be read. */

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

/** The last column with anything in it, or the first one there is. */
function lastFilled(n: number, filled: (i: number) => boolean) {
  for (let i = n - 1; i >= 0; i--) if (filled(i)) return i
  return 0
}

/** One scale with its bars or line; a chart can have two, one over the other. */
interface Panel {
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
/** The room the amounts take left of the plot, and whether a column of `n` has
 *  room for words under its name (a sign, otherwise). */
const gutter = (ticks: number[]) => Math.max(...ticks.map(v => shortRp(v).length)) * 5.8 + 12
const slotOf = (width: number, left: number, n: number) => Math.max(0, width - left) / Math.max(1, n)
const WORDS = 40

/** What's under a column's name: its text, or on a narrow one a small sign,
 *  pointing up or down in the same colour. */
interface Foot { text: string; className: string; up: boolean | null }

/** The plot both share: hairlines with their amounts, the picked column's band
 *  and its name in a pill, and the picking itself. `foot` is a second line
 *  under the names. */
function Plot({ width, height, labels, panels, pick, onSelect, label, foot, children }: {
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

/** A small triangle at (`x`, `y`), up for a profit and down for a loss. */
const sign = (x: number, y: number, up: boolean) => (up ? `M${x - 4.5},${y + 3}h9l-4.5,-7.5z` : `M${x - 4.5},${y - 4}h9l-4.5,7.5z`)

/** The amounts on the bars that are cut, grey on last year's. The biggest first: one that would run
 *  into another's isn't written, and is over the chart once it's picked. */
function CutAmounts({ items, left, width }: { items: { x: number; y: number; v: number; before?: boolean }[]; left: number; width: number }) {
  const placed: { x: number; y: number; w: number; text: string; before?: boolean }[] = []
  for (const { x, y, v, before } of [...items].sort((a, b) => b.v - a.v)) {
    const text = shortRp(v), w = text.length * 6.4 + 4
    const at = Math.max(left + w / 2, Math.min(width - w / 2, x))
    if (!placed.some(p => p.y === y && Math.abs(p.x - at) < (p.w + w) / 2)) placed.push({ x: at, y, w, text, before })
  }
  return <>{placed.map(p => <text key={`${p.x}:${p.y}`} data-cut x={p.x} y={p.y} textAnchor="middle" fontSize="12" fontWeight={700} style={{ fontFamily: 'var(--font-num)' }} className={p.before ? 'fill-slate-500 dark:fill-slate-400' : 'fill-navy-900 dark:fill-white'}>{p.text}</text>)}</>
}

/** Says which bars are cut, and why. */
function CutNote({ names }: { names: string[] }) {
  const { t } = useTranslation()
  return names.length > 0 && <p className={`mt-2 text-xs ${quiet}`}>{t('financeCharts.cut', { months: names.join(', ') })}</p>
}

function Nothing() {
  const { t } = useTranslation()
  return <p className={`px-2 py-10 text-center text-sm ${quiet}`}>{t('financeCharts.nothingInPeriod')}</p>
}

const strong = 'font-mono font-semibold tabular-nums text-navy-900 dark:text-white'
const quiet = 'text-slate-600 dark:text-slate-300'

function Swatch({ color, line = false }: { color: string; line?: boolean }) {
  return <span aria-hidden className={`shrink-0 ${line ? 'h-[3px] w-3 rounded-full' : 'h-2.5 w-2.5 rounded-[3px]'}`} style={{ background: color }} />
}

/** The picked month over the bars: its name, what it came to, and `children`
 *  for what that's made of. */
function Readout({ roomy, name, amount, bad, word, signed = false, note, children }: {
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
  lastYear?: { invoiced: number; spent: number }
}

/** Month by month: what was invoiced (paid, with the unpaid part lighter on
 *  top) beside what was spent (production, operations on top). The picked
 *  month's profit and figures are over it, each month's profit under its bars
 *  (a sign for it on a phone), and the pale bar behind, its top marked, is the
 *  same month last year. `onSelect`: a click on a month goes to it. */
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
  if (!data.some(d => d.invoiced || spent(d) || d.lastYear)) return <Nothing />
  const roomy = width >= ROOMY
  const m = data[pick.active], before = m.lastYear
  const word = (v: number) => t(v < 0 ? 'common.loss' : 'common.profit')
  const ticks = niceTicks(0, Math.max(1, barTop(data.flatMap(d => [d.invoiced, spent(d), d.lastYear?.invoiced ?? 0, d.lastYear?.spent ?? 0]), data.length)), 3)
  const hi = ticks[ticks.length - 1]
  const cut = data.filter(d => Math.max(d.invoiced, spent(d), d.lastYear?.invoiced ?? 0, d.lastYear?.spent ?? 0) > hi).map(d => d.label)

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
            <Readout roomy={roomy} name={m.name} amount={formatRp(Math.abs(profit(m)))} bad={profit(m) < 0} word={m.invoiced || spent(m) ? word(profit(m)) : null} signed={slotOf(width, gutter(ticks), data.length) < WORDS}
              note={data.some(d => d.lastYear)
                ? before && <span className="flex items-center gap-1.5"><Swatch color={COLORS.balance} line /> {t('financeCharts.lastYearWas', { word: word(before.invoiced - before.spent).toLowerCase(), amount: formatRp(Math.abs(before.invoiced - before.spent)) })}</span>
                : undefined}>
              <dl className={roomy ? 'flex shrink-0 gap-8' : 'mt-3 grid grid-cols-2 gap-x-5'}>
                {side(t('financeCharts.invoiced'), m.invoiced, [[t('common.paid'), m.invoiced - m.unpaid, COLORS.invoiced], [t('common.unpaid'), m.unpaid, COLORS.unpaid]])}
                {side(t('financeCharts.spent'), spent(m), [[t('common.production'), m.production, COLORS.production], [t('common.operations'), m.operations, COLORS.operations]])}
              </dl>
            </Readout>
          </div>
          <Plot width={width} height={height + (cut.length ? 18 : 0)} labels={data.map(d => d.label)} panels={[{ ticks, share: 1, over: cut.length ? CUT_ROOM : undefined }]} pick={pick} onSelect={onSelect} label={t('financeCharts.trendAria')}
            foot={i => {
              const p = profit(data[i])
              const any = data[i].invoiced || spent(data[i])
              return {
                text: any ? `${p > 0 ? '+' : ''}${shortRp(p)}` : '–',
                up: any ? p >= 0 : null,
                className: !any ? 'fill-slate-400 dark:fill-slate-500' : p < 0 ? 'fill-red-600 dark:fill-red-400' : 'fill-green-700 dark:fill-green-400',
              }
            }}>
            {({ x, y: [y], slot, left }) => {
              const w = Math.max(3, Math.min(22, (slot - 8) / 2))
              // Two amounts in one bar, a hair apart; only the top is rounded.
              const stack = (at: number, lower: number, upper: number, fills: [string, string]) => {
                if (lower + upper <= hi) return (
                  <>
                    <path d={barTo(at, w, y(0), y(lower), upper <= 0)} fill={fills[0]} />
                    {upper > 0 && <path d={barTo(at, w, y(lower) - (lower > 0 ? 2 : 0), Math.min(y(lower + upper), y(lower) - 3.5), true)} fill={fills[1]} />}
                  </>
                )
                const both = lower > 0 && lower < hi
                const [body, end] = cutBar(at, w, both ? y(lower) - 2 : y(0), y(hi))
                return (
                  <>
                    {both && <path d={barTo(at, w, y(0), y(lower), false)} fill={fills[0]} />}
                    <path d={body} fill={fills[lower >= hi ? 0 : 1]} />
                    <path d={end} fill={fills[upper > 0 ? 1 : 0]} />
                  </>
                )
              }
              const ghost = (at: number, v: number) => v > 0 && (v > hi ? cutBar(at, w, y(0), y(hi)) : [barTo(at, w, y(0), y(v), false)]).map(d => <path key={d} d={d} fill="var(--chart-before)" />)
              const mark = (at: number, v: number) => v > 0 && v <= hi && (
                <>
                  <path d={`M${at - 1.5},${y(v)}h${w + 3}`} stroke="var(--chart-surface)" strokeWidth="4.5" />
                  <path data-last-year d={`M${at - 1.5},${y(v)}h${w + 3}`} stroke={COLORS.balance} strokeWidth="2" />
                </>
              )
              return (
                <>
                  {data.map((d, i) => d.lastYear && <g key={i}>{ghost(x(i) - w - 1, d.lastYear.invoiced)}{ghost(x(i) + 1, d.lastYear.spent)}</g>)}
                  <g className="chart-grow" style={{ transformOrigin: `0 ${y(0)}px` }}>
                    {data.map((d, i) => (
                      <g key={i}>
                        {stack(x(i) - w - 1, d.invoiced - d.unpaid, d.unpaid, [COLORS.invoiced, COLORS.unpaid])}
                        {stack(x(i) + 1, d.production, d.operations, [COLORS.production, COLORS.operations])}
                      </g>
                    ))}
                  </g>
                  {data.map((d, i) => d.lastYear && <g key={i}>{mark(x(i) - w - 1, d.lastYear.invoiced)}{mark(x(i) + 1, d.lastYear.spent)}</g>)}
                  <CutAmounts left={left} width={width} items={data.flatMap((d, i) => ([[-1, d.invoiced, d.lastYear?.invoiced], [1, spent(d), d.lastYear?.spent]] as const)
                    .map(([side, now, then = 0]) => ({ x: x(i) + side * (w / 2 + 1), y: y(hi) - CUT_ROOM + 12, v: now > hi ? now : then, before: now <= hi })))
                    .filter(c => c.v > hi)} />
                </>
              )
            }}
          </Plot>
          <CutNote names={cut} />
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

/** Cash in (up) and out (down) per week or month, and over it on a scale of its
 *  own the balance those add up to, as far as `upTo` (today's): red while it's
 *  under zero. */
export function CashChart({ data, upTo, height = 264 }: { data: CashBucket[]; upTo: number; height?: number }) {
  const { t } = useTranslation()
  const id = useId().replace(/:/g, '')
  const [box, width] = useBoxWidth<HTMLDivElement>()
  const pick = usePick(data.length, null, lastFilled(data.length, i => !!(data[i].cashIn || data[i].cashOut)))
  if (!data.some(d => d.cashIn || d.cashOut)) return <Nothing />
  const roomy = width >= ROOMY
  let running = 0
  const balance = data.map(d => (running += d.cashIn - d.cashOut))
  const b = data[pick.active]
  const net = b.cashIn - b.cashOut
  const drawn = balance.slice(0, Math.max(1, upTo + 1))
  const top = barTop(data.flatMap(d => [d.cashIn, d.cashOut]), data.length)
  const ticks = niceTicks(-Math.min(top, Math.max(...data.map(d => d.cashOut))), Math.min(top, Math.max(...data.map(d => d.cashIn))), 3)
  const lo = ticks[0], hi = ticks[ticks.length - 1]
  const cut = data.filter(d => d.cashIn > hi || d.cashOut > -lo).map(d => d.label)
  const panels: Panel[] = [
    { ticks: niceTicks(Math.min(0, ...drawn), Math.max(0, ...drawn), 2), share: 0.4 },
    { ticks, share: 0.6, over: data.some(d => d.cashIn > hi) ? CUT_ROOM : undefined, under: data.some(d => d.cashOut > -lo) ? CUT_ROOM : undefined },
  ]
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
            <Readout roomy={roomy} name={b.name} amount={formatRp(net).replace('-', '−')} bad={net < 0} word={net ? t(net < 0 ? 'financeCharts.moreOut' : 'financeCharts.moreIn') : null}>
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
          <Plot width={width} height={height + (cut.length ? 24 : 0)} labels={data.map(d => d.label)} panels={panels} pick={pick} label={t('financeCharts.cashAria')}>
            {({ x, y: [yb, y], slot, left }) => {
              const w = Math.max(3, Math.min(24, slot * 0.5))
              const line = drawn.map((v, i) => (i ? `C${(x(i - 1) + x(i)) / 2},${yb(drawn[i - 1])} ${(x(i - 1) + x(i)) / 2},${yb(v)} ${x(i)},${yb(v)}` : `M${x(0)},${yb(v)}`)).join('')
              const dot = Math.min(pick.active, drawn.length - 1)
              const bar = (i: number, v: number, end: number, color: string) => {
                if (Math.abs(v) <= Math.abs(end)) return <path d={barTo(x(i) - w / 2, w, y(0), y(v), true)} fill={color} />
                const [body, tip] = cutBar(x(i) - w / 2, w, y(0), y(end))
                return <><path d={body} fill={color} /><path d={tip} fill={color} /></>
              }
              return (
                <>
                  {/* The balance: its own colour over zero, red under it. */}
                  {([['over', COLORS.balance, 0, yb(0)], ['under', COLORS.loss, yb(0), height]] as const).map(([side, color, from, to]) => (
                    <g key={side} clipPath={`url(#${id}${side})`}>
                      <clipPath id={`${id}${side}`}><rect x={0} y={from - (side === 'over' ? 4 : 0)} width={width + 8} height={Math.max(0, to - from) + (side === 'over' ? 4 : 0)} /></clipPath>
                      <path d={`${line}V${yb(0)}H${x(0)}Z`} fill={color} fillOpacity="0.1" />
                      <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
                    </g>
                  ))}
                  <circle cx={x(dot)} cy={yb(drawn[dot])} r="5" fill={drawn[dot] < 0 ? COLORS.loss : COLORS.balance} stroke="var(--chart-surface)" strokeWidth="2" />
                  <g className="chart-grow" style={{ transformOrigin: `0 ${y(0)}px` }}>
                    {data.map((d, i) => <g key={i}>{bar(i, d.cashIn, hi, COLORS.cashIn)}{bar(i, -d.cashOut, lo, COLORS.cashOut)}</g>)}
                  </g>
                  <CutAmounts left={left} width={width} items={[
                    ...data.map((d, i) => ({ x: x(i), y: y(hi) - CUT_ROOM + 12, v: d.cashIn })).filter(c => c.v > hi),
                    ...data.map((d, i) => ({ x: x(i), y: y(lo) + CUT_ROOM - 4, v: d.cashOut })).filter(c => c.v > -lo),
                  ]} />
                </>
              )
            }}
          </Plot>
          <CutNote names={cut} />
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
