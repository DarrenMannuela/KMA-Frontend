import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoxWidth } from '@/components/dashboard/trend'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { formatRp } from '@/utils/money'
import { amountIn, barTo, barTop, COLORS, CUT_ROOM, cutBar, gutter, lastFilled, niceTicks, quiet, ROOMY, shortRp, slotOf, smooth, strong, usePick, WORDS } from './chartParts'
import { CutAmounts, CutNote, Nothing, Plot, PlotBox, Readout, Swatch, type Panel } from './Plot'

/* The two charts over time, on the dashboard and in Finance, on a computer and
 * a phone: MoneyChart (invoiced beside spent, month by month) and CashChart
 * (cash in and out, under the balance they add up to). Both are read the same way: one month is always picked
 * (the one pointed at, else the page's own, else the last with anything in
 * it), and its figures stand over the bars. They name the colours too, so
 * neither has a legend of its own, and nothing pops up under the finger. A
 * month that towers over the others is cut, with its amount on top, so the
 * others can still be read. `height="fill"`: as high as its card has room. */

/** On a low phone a chart that fills its card has room for fewer amounts
 *  beside it. */
const useLow = (height: number | 'fill') => useMediaQuery('(max-height: 739px)') && height === 'fill'
const fill = (height: number | 'fill') => (height === 'fill' ? 'relative flex flex-1 flex-col' : 'relative')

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
  height?: number | 'fill'
}) {
  const { t } = useTranslation()
  const [box, width] = useBoxWidth<HTMLDivElement>()
  const low = useLow(height)
  const spent = (m: MoneyMonth) => m.production + m.operations
  const profit = (m: MoneyMonth) => m.invoiced - spent(m)
  const pick = usePick(data.length, selected, lastFilled(data.length, i => !!(data[i].invoiced || spent(data[i]))))
  if (!data.some(d => d.invoiced || spent(d) || d.lastYear)) return <Nothing />
  const roomy = width >= ROOMY
  const m = data[pick.active], before = m.lastYear
  const word = (v: number) => t(v < 0 ? 'common.loss' : 'common.profit')
  const ticks = niceTicks(0, Math.max(1, barTop(data.flatMap(d => [d.invoiced, spent(d), d.lastYear?.invoiced ?? 0, d.lastYear?.spent ?? 0]), data.length)), low ? 2 : 3)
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
    <div ref={box} className={fill(height)}>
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
          <PlotBox min={122} height={height === 'fill' ? height : height + (cut.length ? 18 : 0)}>{h => (
          <Plot width={width} height={h} labels={data.map(d => d.label)} panels={[{ ticks, share: 1, over: cut.length ? CUT_ROOM : undefined }]} pick={pick} onSelect={onSelect} label={t('financeCharts.trendAria')}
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
          )}</PlotBox>
          {!low && <CutNote names={cut} />}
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
export function CashChart({ data, upTo, height = 264 }: { data: CashBucket[]; upTo: number; height?: number | 'fill' }) {
  const { t } = useTranslation()
  const id = useId().replace(/:/g, '')
  const [box, width] = useBoxWidth<HTMLDivElement>()
  const low = useLow(height)
  const pick = usePick(data.length, null, lastFilled(data.length, i => !!(data[i].cashIn || data[i].cashOut)))
  if (!data.some(d => d.cashIn || d.cashOut)) return <Nothing />
  const roomy = width >= ROOMY
  let running = 0
  const balance = data.map(d => (running += d.cashIn - d.cashOut))
  const b = data[pick.active]
  const net = b.cashIn - b.cashOut
  const drawn = balance.slice(0, Math.max(1, upTo + 1))
  const top = barTop(data.flatMap(d => [d.cashIn, d.cashOut]), data.length)
  const ticks = niceTicks(-Math.min(top, Math.max(...data.map(d => d.cashOut))), Math.min(top, Math.max(...data.map(d => d.cashIn))), low ? 1 : 3)
  const lo = ticks[0], hi = ticks[ticks.length - 1]
  const cut = data.filter(d => d.cashIn > hi || d.cashOut > -lo).map(d => d.label)
  const panels: Panel[] = [
    { ticks: niceTicks(Math.min(0, ...drawn), Math.max(0, ...drawn), low ? 1 : 2), share: 0.4 },
    { ticks, share: 0.6, over: data.some(d => d.cashIn > hi) ? CUT_ROOM : undefined, under: data.some(d => d.cashOut > -lo) ? CUT_ROOM : undefined },
  ]
  const figures: [string, number, string, boolean?][] = [
    [t('financeCharts.in'), b.cashIn, COLORS.cashIn],
    [t('financeCharts.out'), b.cashOut, COLORS.cashOut],
    [t(roomy ? 'financeCharts.runningBalance' : 'financeCharts.balance'), balance[pick.active], COLORS.balance, true],
  ]
  return (
    <div ref={box} className={fill(height)}>
      {width > 0 && (
        <>
          <div aria-live="polite">
            <Readout roomy={roomy} name={b.name} amount={formatRp(net).replace('-', '−')} bad={net < 0} word={net ? t(net < 0 ? 'financeCharts.moreOut' : 'financeCharts.moreIn') : null}>
              <dl className={roomy ? 'flex shrink-0 gap-8' : 'mt-3 grid grid-cols-3 gap-x-3'}>
                {figures.map(([label, v, color, line]) => (
                  <div key={label} className="min-w-0" title={formatRp(v)}>
                    <dt className={`flex items-center gap-1.5 text-xs ${quiet}`}><Swatch color={color} line={line} /> <span className="truncate">{label}</span></dt>
                    <dd className={`text-base leading-6 ${strong}`}>{(roomy ? formatRp : amountIn(width, figures.map(f => f[1])))(v)}</dd>
                  </div>
                ))}
              </dl>
            </Readout>
          </div>
          <PlotBox min={164} height={height === 'fill' ? height : height + (cut.length ? 24 : 0)}>{h => (
          <Plot width={width} height={h} labels={data.map(d => d.label)} panels={panels} pick={pick} label={t('financeCharts.cashAria')}>
            {({ x, y: [yb, y], slot, left }) => {
              const w = Math.max(3, Math.min(24, slot * 0.5))
              const line = smooth(drawn.map((v, i) => [x(i), yb(v)]))
              const dot = Math.min(pick.active, drawn.length - 1)
              const bar = (i: number, v: number, end: number, color: string) => {
                if (Math.abs(v) <= Math.abs(end)) return <path d={barTo(x(i) - w / 2, w, y(0), y(v), true)} fill={color} />
                const [body, tip] = cutBar(x(i) - w / 2, w, y(0), y(end))
                return <><path d={body} fill={color} /><path d={tip} fill={color} /></>
              }
              return (
                <>
                  {/* The balance: its own colour over zero, red under it. */}
                  {([['over', COLORS.balance, 0, yb(0)], ['under', COLORS.loss, yb(0), h]] as const).map(([side, color, from, to]) => (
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
          )}</PlotBox>
          {!low && <CutNote names={cut} />}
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
