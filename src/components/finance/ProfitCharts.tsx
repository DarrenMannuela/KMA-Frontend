import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoxSize, useBoxWidth } from '@/components/dashboard/trend'
import { TILE_LOOK } from '@/components/ui/tileLook'
import { formatRp } from '@/utils/money'
import { amountIn, COLORS, niceTicks, quiet, ROOMY, smooth, strong, usePick, type Pick } from './chartParts'
import { lastBusy, runningOf, type ProfitBucket } from './financeStats'
import { Nothing, Plot, PlotBox, Readout, Swatch } from './Plot'

/* Whether the business is getting ahead, and why: RunningChart adds each
 * month's profit or loss to the ones before it, and ProfitSum takes the costs
 * off what was invoiced. */

/** The line itself: the ink colour while the period is ahead, red while it's
 *  behind, and last year's as a thin grey one. It starts from nothing, at the
 *  left edge. */
export function RunningPlot({ data, last, before, pick, width, height }: {
  data: ProfitBucket[]
  /** The last bucket there's a line for: today's, or the last with anything in it. */
  last: number
  /** Last year's running profit after each month. */
  before?: { name: string; values: number[] }
  pick: Pick
  width: number
  height: number
}) {
  const { t } = useTranslation()
  const id = useId().replace(/:/g, '')
  const drawn = runningOf(data).slice(0, last + 1)
  const all = [0, ...drawn, ...(before?.values ?? [])]
  const ticks = niceTicks(Math.min(...all), Math.max(...all), height > 140 ? 4 : 2)
  return (
    <>
      <Plot width={width} height={height} labels={data.map(b => b.label)} panels={[{ ticks, share: 1, under: 4 }]} pick={pick} label={t('financeCharts.runningAria')}>
        {({ x, y: [y], left }) => {
          const line = smooth([[left, y(0)], ...drawn.map((v, i): [number, number] => [x(i), y(v)])])
          const v = drawn[pick.active]
          const end = before && before.values.length - 1
          return (
            <>
              {before && end != null && (
                <>
                  <path data-last-year d={smooth([[left, y(0)], ...before.values.map((b, i): [number, number] => [x(i), y(b)])])} fill="none" stroke="var(--chart-text)" strokeWidth="1.5" strokeLinecap="round" opacity="0.75" />
                  <text x={width} y={y(before.values[end]) + ((drawn[end] ?? -Infinity) > before.values[end] ? 15 : -8)} textAnchor="end" fontSize="11" fontWeight={600} fill="var(--chart-text)">{before.name}</text>
                </>
              )}
              {([['over', COLORS.balance, -4, y(0)], ['under', COLORS.loss, y(0), height]] as const).map(([side, color, from, to]) => (
                <g key={side} clipPath={`url(#${id}${side})`}>
                  <clipPath id={`${id}${side}`}><rect x={0} y={from} width={width + 8} height={Math.max(0, to - from)} /></clipPath>
                  <path d={`${line}V${y(0)}H${left}Z`} fill={color} fillOpacity="0.12" />
                  <path data-running={side} d={line} fill="none" stroke={color} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              ))}
              <circle cx={x(pick.active)} cy={y(v)} r="5.5" fill={v < 0 ? COLORS.loss : COLORS.balance} stroke="var(--chart-surface)" strokeWidth="2.5" />
            </>
          )
        }}
      </Plot>
      <RunningTable data={data} last={last} />
    </>
  )
}

/** The same figures as a table, for a screen reader. */
function RunningTable({ data, last }: { data: ProfitBucket[]; last: number }) {
  const { t } = useTranslation()
  const running = runningOf(data)
  return (
    <div className="sr-only"><table>
      <caption>{t('financeCharts.runningAria')}</caption>
      <thead><tr>{['common.date', 'financeCharts.invoiced', 'financeCharts.spent', 'common.profit', 'financeCharts.running'].map(k => <th key={k}>{t(k)}</th>)}</tr></thead>
      <tbody>{data.slice(0, last + 1).map((b, i) => <tr key={b.key}><td>{b.name}</td>{[b.invoiced, b.production + b.operation, b.profit, running[i]].map((v, k) => <td key={k}>{formatRp(v)}</td>)}</tr>)}</tbody>
    </table></div>
  )
}

/** Profit so far, on a card of its own: the picked month's over the line,
 *  with what that month alone added or took. On a phone the line is on the
 *  overview's dark panel instead (PhoneFinance). `height="fill"`: as high as
 *  its card has room, at least `min`. */
export function RunningChart({ data, last, before, height = 250, min = 180 }: Omit<React.ComponentProps<typeof RunningPlot>, 'pick' | 'width' | 'height'> & { height?: number | 'fill'; min?: number }) {
  const { t } = useTranslation()
  const [box, width] = useBoxWidth<HTMLDivElement>()
  const pick = usePick(last + 1, null, Math.max(0, lastBusy(data)))
  if (last < 0) return <Nothing />
  const roomy = width >= ROOMY
  const running = runningOf(data)
  const b = data[pick.active], sum = running[pick.active], then = before?.values[pick.active]
  const word = (v: number) => t(v < 0 ? 'common.loss' : 'common.profit')
  return (
    <div ref={box} className={height === 'fill' ? 'relative flex flex-1 flex-col' : 'relative'}>
      {width > 0 && (
        <>
          <div aria-live="polite">
            <Readout roomy={roomy} name={t('financeCharts.until', { when: b.until })} amount={formatRp(Math.abs(sum))} bad={sum < 0} word={word(sum)}
              note={before ? then != null && <span className="flex items-center gap-1.5"><Swatch color="var(--chart-text)" line /> {t('financeCharts.lastYearWas', { word: word(then).toLowerCase(), amount: formatRp(Math.abs(then)) })}</span> : undefined}>
              <div className={roomy ? 'shrink-0' : 'mt-3'}>
                <p className={`text-xs ${quiet}`}>{t('financeCharts.alone', { when: b.name })}</p>
                <dl className={`mt-0.5 ${roomy ? 'flex gap-8' : 'grid grid-cols-3 gap-x-3'}`}>
                  {([['financeCharts.invoiced', b.invoiced], ['financeCharts.spent', b.production + b.operation], [b.profit < 0 ? 'common.loss' : 'common.profit', Math.abs(b.profit)]] as const).map(([k, v], i) => (
                    <div key={i} className="min-w-0" title={formatRp(v)}>
                      <dt className={`truncate text-xs ${quiet}`}>{t(k)}</dt>
                      <dd className={`text-base leading-6 ${strong} ${i === 2 && b.profit < 0 ? '!text-red-600 dark:!text-red-400' : ''}`}>{(roomy ? formatRp : amountIn(width, [b.invoiced, b.production + b.operation, b.profit]))(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </Readout>
          </div>
          <PlotBox height={height} min={min}>{h => <RunningPlot data={data} last={last} before={before} pick={pick} width={width} height={h} />}</PlotBox>
        </>
      )}
    </div>
  )
}

/** How the profit adds up, read from top to bottom: what was invoiced, one bar
 *  of it cut into what it went on, then the same sum in words: less Produksi,
 *  less Operasional, is the profit. When the costs came to more, what was
 *  invoiced and what's short stand over them on the same scale, by name. It
 *  takes the height its card has. */
export function ProfitSum({ invoiced, production, operation }: { invoiced: number; production: number; operation: number }) {
  const { t } = useTranslation()
  const [box, width, height] = useBoxSize<HTMLDivElement>()
  const profit = invoiced - production - operation, lost = profit < 0
  if (!invoiced && !production && !operation) return <Nothing />
  const share = (v: number) => (invoiced > 0 && Math.abs(v) < invoiced * 10 ? `${Math.round((v / invoiced) * 100)}%` : '')
  const result = lost ? 'bg-red-600 text-white' : 'bg-emerald-700 text-white'
  const lines = [
    { key: 'invoiced', sign: '', name: t('financeCharts.invoiced'), v: invoiced, tile: TILE_LOOK.navy.tile },
    { key: 'production', sign: '−', name: t('common.production'), v: production, tile: TILE_LOOK.gold.tile },
    { key: 'operations', sign: '−', name: t('common.operations'), v: operation, tile: TILE_LOOK.sky.tile },
    { key: 'result', sign: '=', name: t(lost ? 'common.loss' : 'common.profit'), v: Math.abs(profit), tile: result },
  ]
  const paid = [
    { key: 'production', v: production, look: 'bg-[var(--chart-production)] text-navy-950' },
    { key: 'operations', v: operation, look: 'bg-[var(--chart-operations)] text-navy-950' },
  ]
  const bars = lost
    ? [[{ key: 'invoiced', v: invoiced, look: 'bg-[var(--chart-invoiced)] text-white dark:text-navy-950' }, { key: 'result', v: -profit, look: result }], paid]
    : [[...paid, { key: 'result', v: profit, look: result }]]
  // Larger words on a high card; the shares beside the names too, where the
  // longest line has room for it.
  const large = height >= 400 && width >= 300
  const roomy = width - 32 >= (large ? 190 : 172) + Math.max(...lines.map(l => formatRp(l.v).length)) * (large ? 11 : 9)
  // What a part of the bar says: its share of what was invoiced or, in a loss
  // (where the parts are of the costs), its name. Nothing where it won't fit.
  const said = (key: string, v: number, whole: number) => {
    const words = lost ? lines.find(l => l.key === key)!.name : share(v)
    return (v / whole) * width >= words.length * (large ? 8.4 : 7) + 10 && words
  }
  const row = (l: (typeof lines)[number]) => (
    <div key={l.key} data-step={l.key} className={`flex min-h-[2rem] max-h-[6rem] flex-1 items-center gap-2 rounded-2xl px-4 ${l.tile.replace(/(dark:)?active:\S+/g, '')} ${l.key === 'result' ? 'font-bold' : ''}`}>
      <dt className={`flex min-w-0 flex-1 items-baseline gap-2 ${large ? 'text-base' : 'text-sm'}`}>
        {l.sign && <span aria-hidden className="w-3 shrink-0 text-center font-mono text-base font-bold leading-none">{l.sign}</span>}
        <span className="truncate">{l.name}</span>
        {roomy && l.key !== 'invoiced' && <span className="text-xs font-medium tabular-nums">{share(l.v)}</span>}
      </dt>
      <dd className={`shrink-0 whitespace-nowrap font-mono font-bold tabular-nums ${l.key === 'result' ? (large ? 'text-xl' : 'text-base') : large ? 'text-lg' : 'text-sm'}`}>{formatRp(l.v)}</dd>
    </div>
  )
  return (
    <div ref={box} className="flex flex-1 flex-col">
      <dl className="flex flex-1 flex-col gap-1.5">
        {row(lines[0])}
        <div aria-hidden className="flex min-h-[1.875rem] max-h-[7rem] flex-[1.2] flex-col gap-[3px] py-0.5">
          {bars.map((parts, i) => (
            <div key={i} data-parts className="flex flex-1 gap-[3px]">
              {parts.filter(x => x.v > 0).map(x => (
                <div key={x.key} data-part={x.key} title={formatRp(x.v)} style={{ flexGrow: x.v, flexBasis: 0 }} className={`grid min-w-[5px] place-items-center overflow-hidden rounded-[5px] font-bold tabular-nums first:rounded-l-xl last:rounded-r-xl ${large ? 'text-sm' : lost ? 'text-[0.6875rem] leading-none' : 'text-xs'} ${x.look}`}>
                  {said(x.key, x.v, parts.reduce((n, k) => n + k.v, 0))}
                </div>
              ))}
            </div>
          ))}
        </div>
        {lines.slice(1).map(row)}
      </dl>
      {height >= 262 && share(profit) && (
        <p className={`mt-3 text-sm ${quiet}`}>{t(lost ? 'financeCharts.per100Loss' : 'financeCharts.per100', { rest: `Rp ${Math.round((Math.abs(profit) / invoiced) * 100).toLocaleString('id-ID')}` })}</p>
      )}
    </div>
  )
}
