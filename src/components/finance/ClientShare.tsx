import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useName } from '@/hooks/useName'
import { formatRp } from '@/utils/money'
import { COLORS, quiet, shortRp, strong } from './chartParts'
import { Nothing } from './Plot'

/** Most of the money, as people say it. */
const MOST = 0.8

/** Who the business depends on: each client's share of the orders' value, the
 *  biggest first, and a line for what they come to together. The ones it
 *  takes to reach 80% are navy, the rest grey; the fewer they are, the more
 *  one of them leaving would cost. One scale, 0 to 100%, for bars and line. */
export function ClientShare({ clients, rows = 7, row = 44 }: {
  clients: { key: string; clientId: number | null; name: string; value: number }[]
  /** How many there's room for; the smallest are added up in the last one. */
  rows?: number
  /** A row's height. */
  row?: number
}) {
  const { t } = useTranslation()
  const nameOf = useName()
  const paying = clients.filter(c => c.value > 0).sort((a, b) => b.value - a.value)
  const total = paying.reduce((n, c) => n + c.value, 0)
  if (!total) return <Nothing />
  const together: number[] = []
  for (const c of paying) together.push((together[together.length - 1] ?? 0) + c.value / total)
  const few = together.findIndex(s => s >= MOST - 1e-9) + 1
  const over = paying.length > rows
  const shown = over ? paying.slice(0, rows - 1) : paying
  const others = paying.slice(shown.length)
  const list = [
    ...shown.map((c, i) => ({ key: c.key, name: nameOf(c.name), to: c.clientId != null ? `/clients/${c.clientId}` : undefined, value: c.value, sum: together[i], main: i < few })),
    ...(others.length ? [{ key: 'others', name: t('financeCharts.otherClients', { count: others.length }), to: undefined, value: others.reduce((n, c) => n + c.value, 0), sum: 1, main: false }] : []),
  ]
  const pct = (share: number) => `${Math.round(share * 100)}%`
  const x = (share: number) => `${share * 100}%`
  const name = 'w-[7.25rem] shrink-0 sm:w-2/5 sm:max-w-[18rem]'
  return (
    <div>
      <p className={quiet}>
        <span className="font-mono text-2xl font-bold leading-8 tracking-[-0.015em] text-navy-900 dark:text-white">{t('financeCharts.fewClients', { few, count: paying.length })}</span>
        <span className="block text-sm">{t('financeCharts.fewBring', { share: pct(together[few - 1]) })}</span>
      </p>
      <div className={`mt-3 flex items-end gap-3 text-xs ${quiet}`}>
        <span className={name} />
        <span aria-hidden className="relative h-4 flex-1"><span className="absolute -translate-x-1/2" style={{ left: x(MOST) }}>80%</span></span>
        <span className="w-14 shrink-0 text-right">{t('financeCharts.together')}</span>
      </div>
      <ul className="relative">
        {/* The 80% line and the running share, over the rows' plots. */}
        <li aria-hidden className="pointer-events-none absolute inset-0 z-[1] flex gap-3">
          <span className={name} />
          <span className="relative flex-1">
            <svg width="100%" height="100%" viewBox={`0 0 100 ${list.length}`} preserveAspectRatio="none" className="absolute inset-0 overflow-visible">
              <path d={`M${MOST * 100},0V${list.length}`} stroke="var(--chart-zero)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
              <path data-together d={list.map((r, i) => `${i ? 'L' : 'M'}${r.sum * 100},${i + 0.5}`).join('')} fill="none" stroke={COLORS.balance} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {list.map((r, i) => <span key={r.key} className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--chart-surface)]" style={{ left: x(r.sum), top: x((i + 0.5) / list.length), background: COLORS.balance }} />)}
          </span>
          <span className="w-14 shrink-0" />
        </li>
        {list.map(r => {
          const label = <span className="block truncate text-sm font-medium leading-5 text-navy-900 dark:text-slate-50">{r.name}</span>
          return (
            <li key={r.key} data-client title={`${r.name}: ${formatRp(r.value)} (${pct(r.value / total)})`} className={`relative -mx-2 flex items-center gap-3 rounded-xl px-2 ${r.to ? 'hover:bg-[#f4f6fb] active:bg-[#f4f6fb] dark:hover:bg-white/5 dark:active:bg-white/5' : ''}`} style={{ height: row }}>
              <span className={name}>
                {r.to ? <Link to={r.to} className="block outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-navy-400">{label}</Link> : label}
                <span className={`block whitespace-nowrap text-xs tabular-nums ${quiet}`}>{shortRp(r.value)} · {pct(r.value / total)}</span>
              </span>
              <span aria-hidden className="h-3 flex-1 rounded-full bg-[#edf0f7] dark:bg-white/10">
                <span className="block h-full min-w-[4px] rounded-full" style={{ width: x(r.value / total), background: r.main ? COLORS.invoiced : 'var(--chart-rest)' }} />
              </span>
              <span className={`w-14 shrink-0 text-right text-sm ${strong}`}>{pct(r.sum)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
