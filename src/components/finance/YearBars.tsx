import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { monthAt, useBoxWidth } from '@/components/dashboard/trend'
import { formatRp } from '@/utils/money'
import { monthLabel, shortMonthLabel } from '@/utils/MonthUtils'

export interface YearMonth { month: number; invoiced: number; cost: number; profit: number }

const HEIGHT = 148
const FOOT = 20

/** A bar with a rounded top, standing on the baseline. */
const bar = (x: number, w: number, h: number) => {
  if (h <= 0 || w <= 0) return ''
  const r = Math.min(4, w / 2, h), y = HEIGHT - FOOT - h
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

/** The year on a phone, whole: each month's invoices beside its spending. A
 *  tap on a month (or a finger drawn across, or the arrow keys) says what it
 *  came to under the chart; the full table is a tap further. */
export function YearBars({ year, months }: { year: number; months: YearMonth[] }) {
  const { t } = useTranslation()
  const [boxRef, width] = useBoxWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const now = new Date()
  const last = year === now.getFullYear() ? now.getMonth() : months.length - 1
  const top = Math.max(1, ...months.flatMap(m => [m.invoiced, m.cost]))
  const slot = width / months.length
  const w = Math.max(3, Math.min(11, (slot - 6) / 2))
  const h = (v: number) => (v > 0 ? Math.max(2, (v / top) * (HEIGHT - FOOT - 4)) : 0)
  const m = active == null ? null : months[active]
  const rows = m && ([
    ['financeCharts.invoiced', m.invoiced, 'bg-[var(--chart-invoiced)]'],
    ['financeCharts.spent', m.cost, 'bg-gold-500 dark:bg-[#d98207]'],
    [m.profit < 0 ? 'common.loss' : 'common.profit', Math.abs(m.profit), null],
  ] as const)
  return (
    <div>
      <div ref={boxRef} style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" tabIndex={0}
            aria-label={`${t('financeCharts.trendAria')} ${year}: ${months.filter(x => x.invoiced || x.cost).map(x => `${shortMonthLabel(x.month)} ${formatRp(x.invoiced)}, ${formatRp(x.cost)}`).join('; ')}`}
            className="block cursor-pointer overflow-visible rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-navy-400" style={{ touchAction: 'pan-y' }}
            onKeyDown={e => {
              if (e.key === 'ArrowLeft') { e.preventDefault(); setActive(a => Math.max(0, (a ?? last + 1) - 1)) }
              else if (e.key === 'ArrowRight') { e.preventDefault(); setActive(a => Math.min(months.length - 1, (a ?? last - 1) + 1)) }
              else if (e.key === 'Escape') setActive(null)
            }}
            onPointerDown={e => { const i = monthAt(e, months.length); setActive(a => (a === i ? null : i)) }}
            onPointerMove={e => { if (e.buttons) setActive(monthAt(e, months.length)) }}>
            <line x1={0} x2={width} y1={HEIGHT - FOOT + 0.5} y2={HEIGHT - FOOT + 0.5} stroke="var(--chart-zero)" />
            {months.map((x, i) => {
              const mid = slot * i + slot / 2
              const on = active === i
              return (
                <g key={i} opacity={active == null || on ? 1 : 0.4}>
                  <path d={bar(mid - w - 1, w, h(x.invoiced))} fill="var(--chart-invoiced)" />
                  <path d={bar(mid + 1, w, h(x.cost))} className="fill-gold-500 dark:fill-[#d98207]" />
                  <text x={mid} y={HEIGHT - 5} textAnchor="middle" fontSize="11" fontWeight={on ? 700 : 500} className={on ? 'fill-navy-900 dark:fill-white' : 'fill-slate-500 dark:fill-slate-400'}>{shortMonthLabel(x.month).slice(0, 1)}</text>
                </g>
              )
            })}
          </svg>
        )}
      </div>
      <div aria-live="polite" className="mt-3">
        {rows && m ? (
          <div className="rounded-2xl bg-slate-100 px-4 py-2.5 text-sm dark:bg-white/5">
            <p className="font-semibold text-navy-900 dark:text-white">{monthLabel(year, m.month)}</p>
            {rows.map(([label, v, dot]) => (
              <p key={label} className="mt-1 flex items-center gap-2 text-slate-600 dark:text-slate-300">
                {dot && <span aria-hidden className={`h-2.5 w-2.5 rounded-[3px] ${dot}`} />}
                <span>{t(label)}</span>
                <span className={`ml-auto font-mono font-semibold ${label === 'common.loss' ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-white'}`}>{formatRp(v)}</span>
              </p>
            ))}
          </div>
        ) : (
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-[var(--chart-invoiced)]" />{t('financeCharts.invoiced')}</span>
            <span className="inline-flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-gold-500 dark:bg-[#d98207]" />{t('financeCharts.spent')}</span>
          </p>
        )}
      </div>
    </div>
  )
}
