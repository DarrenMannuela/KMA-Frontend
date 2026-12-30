import { useTranslation } from 'react-i18next'
import { PictureTile } from '@/components/ui/PictureTile'
import { useName } from '@/hooks/useName'
import { formatRp } from '@/utils/money'
import { COLORS, shortRp } from './chartParts'
import type { CostLook } from './costPictures'

/** Where the money went, the most first: each with its picture (as on
 *  Produksi, Operasional and Pemasok), its amount, and a bar as long as its
 *  share of the biggest. */
export function RankBars({ items, all = items, color, onSelect, empty, narrow = false }: {
  items: { id: string; label: string; value: number; look: CostLook }[]
  /** The whole list, when these are a part of it: the shares are of that. */
  all?: { value: number }[]
  /** The bars': what this money is, as in the other charts. */
  color: string
  onSelect?: (id: string) => void
  empty?: string
  /** In a narrow column: the amount goes under the name. */
  narrow?: boolean
}) {
  const { t } = useTranslation()
  const nameOf = useName()
  const max = Math.max(1, ...all.map(i => i.value))
  const total = all.reduce((n, i) => n + i.value, 0) || 1
  if (!items.length) return <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{empty ?? t('financeCharts.nothingInPeriod')}</p>
  return (
    <ul className="space-y-0.5">
      {items.map(i => (
        <li key={i.id}>
          <button className="group flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-[#f4f6fb] dark:hover:bg-white/5" onClick={() => onSelect?.(i.id)} disabled={!onSelect}>
            <PictureTile name={i.look.picture} look={i.look.look} size={40} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-3 text-sm">
                {/* Up to two lines: beside an amount in the billions a phone
                    had room for "PT. TEKSTIL…" alone. */}
                <span className="line-clamp-2 min-w-0 font-medium text-navy-900 [overflow-wrap:anywhere] dark:text-slate-50" title={i.label}>{nameOf(i.label)}</span>
                {!narrow && <span className="ml-auto shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-navy-900 dark:text-slate-50">{formatRp(i.value)}</span>}
              </span>
              {narrow && <span className="block font-mono text-sm tabular-nums text-slate-600 dark:text-slate-300">{formatRp(i.value)}</span>}
              <span className="mt-1.5 flex items-center gap-2.5">
                <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-[#edf0f7] dark:bg-white/10">
                  <span className="block h-full min-w-[4px] rounded-full" style={{ width: `${(i.value / max) * 100}%`, background: color }} />
                </span>
                <span className="w-9 shrink-0 text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">{Math.round((i.value / total) * 100)}%</span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** What an order or a client is worth, as long as its share of the biggest
 *  (`max`), and in gold what its costs took out of that; red is what they
 *  came to over it. The figures are beside it. */
export function ValueBar({ value, costs, max, className = '' }: { value: number; costs: number; max: number; className?: string }) {
  if (!value && !costs) return null
  const parts = [[Math.min(costs, value), COLORS.production], [value - costs, COLORS.invoiced], [costs - value, COLORS.loss]] as const
  return (
    <span aria-hidden data-value-bar className={`flex h-2 gap-[2px] ${className}`} style={{ width: `${(Math.max(value, costs) / (max || 1)) * 100}%` }}>
      {parts.map(([v, color]) => v > 0 && <span key={color} className="min-w-[3px] rounded-[2px] first:rounded-l-full last:rounded-r-full" style={{ flexGrow: v, flexBasis: 0, background: color }} />)}
    </span>
  )
}

/** One amount in its parts: a block as wide as each part's share, which is
 *  written on it where it fits, and every part with its amount under them.
 *  `pair`: two parts, side by side in a narrow card. */
export function SplitBar({ parts, pair = false }: { parts: { key: string; label: string; value: number; color: string; whiteOn?: boolean }[]; pair?: boolean }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  const some = parts.filter(p => p.value > 0)
  return (
    <div>
      <div aria-hidden className="flex h-9 gap-[3px]">
        {!some.length && <div className="flex-1 rounded-xl bg-[#edf0f7] dark:bg-white/10" />}
        {some.map(p => {
          const share = (p.value / total) * 100
          return (
            <div key={p.key} title={`${p.label}: ${formatRp(p.value)}`} style={{ flexGrow: share, flexBasis: 0, background: p.color }}
              className={`grid min-w-[6px] place-items-center overflow-hidden rounded-[5px] text-xs font-bold tabular-nums first:rounded-l-xl last:rounded-r-xl ${p.whiteOn ? 'text-white' : 'text-navy-950'}`}>
              {share >= 11 && `${Math.round(share)}%`}
            </div>
          )
        })}
      </div>
      <dl className={pair ? 'mt-2.5 grid grid-cols-2 gap-x-5' : 'mt-3 grid gap-x-5 gap-y-1.5 sm:grid-cols-5 sm:gap-y-3'}>
        {parts.map(p => (
          <div key={p.key} className={pair ? 'text-xs' : 'flex items-baseline justify-between gap-3 text-sm sm:block sm:text-xs'} title={formatRp(p.value)}>
            <dt className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />{p.label}</dt>
            <dd className={`whitespace-nowrap font-mono tabular-nums ${pair ? 'mt-0.5 text-base' : 'sm:mt-0.5 sm:text-base'} ${p.value ? 'font-semibold text-navy-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
              {pair ? formatRp(p.value) : <><span className="sm:hidden">{formatRp(p.value)}</span><span className="hidden sm:inline">{shortRp(p.value)}</span></>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** What's owed by how late it is, in two lines over a phone's list: the bar,
 *  and what's in it, in short. */
export function AgingBar({ parts }: { parts: { key: string; label: string; value: number; color: string }[] }) {
  const { t } = useTranslation()
  const some = parts.filter(p => p.value > 0)
  return (
    <div>
      <div aria-hidden className="flex h-3 gap-[3px]">
        {some.map(p => <span key={p.key} className="min-w-[5px] rounded-[3px] first:rounded-l-full last:rounded-r-full" style={{ flexGrow: p.value, flexBasis: 0, background: p.color }} />)}
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
        {some.map(p => (
          <div key={p.key} className="flex items-baseline gap-1.5 whitespace-nowrap" title={`${p.label}: ${formatRp(p.value)}`}>
            <dt className="text-slate-600 dark:text-slate-300"><span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: p.color }} />{t(`financePhone.agingShort.${p.key}`)}</dt>
            <dd className="font-mono font-semibold text-navy-900 dark:text-white">{shortRp(p.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function Meter({ value, max }: { value: number; max: number }) {
  const share = max > 0 ? value / max : 0
  const color = share > 1 ? 'bg-red-500' : share > 0.8 ? 'bg-amber-400' : 'bg-green-500'
  return (
    <div className="h-2 rounded-full bg-slate-100 overflow-hidden dark:bg-white/10">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, share * 100)}%` }} />
    </div>
  )
}
