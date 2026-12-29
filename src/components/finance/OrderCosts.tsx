import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight } from 'lucide-react'
import { formatRp } from '@/utils/money'
import { productionHooks, operationHooks, supplierHooks } from '@/hooks'
import { formatDateShort } from '@/utils/MonthUtils'
import { fromProduction, fromOperation, supplierLabel } from './ledgerModel'
import { sheetParams } from './ledgerParams'
import { LinePicture } from './LinePicture'
import { PhoneFold } from '@/components/ui/phone'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useName } from '@/hooks/useName'

/** The Kas Bon lines linked to an order, and what the order made after them. */
export function OrderCosts({ orderId, value }: { orderId: string; value: number }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const name = useName()
  const production = productionHooks.useList()
  const operations = operationHooks.useList()
  const { data: suppliers = [] } = supplierHooks.useList()
  const lines = useMemo(() => [
    ...production.data.filter(r => r.order_id === orderId).map(fromProduction),
    ...operations.data.filter(r => r.order_id === orderId).map(fromOperation),
  ].sort((a, b) => a.date.localeCompare(b.date)), [production.data, operations.data, orderId])
  const costs = lines.reduce((n, l) => n + l.total, 0)
  const profit = value - costs
  const open = (kind: 'production' | 'operations') =>
    navigate(`/${kind}?${new URLSearchParams(sheetParams({ order: orderId, period: 'all' })).toString()}`)

  const rows = lines.length ? (
    <ul className="text-sm">
      {lines.map(l => (
        // Two lines: the Bahan with its amount, then the Kas Bon and the
        // details under both. On one line a phone cut the Bahan short and
        // hid the supplier, quantity and date altogether.
        <li key={`${l.kind}${l.id}`} className="flex items-start gap-3 py-2">
          {!isMobile && <LinePicture row={l} suppliers={suppliers} size={36} />}
          <span className="flex-1 min-w-0">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-navy-900 dark:text-slate-50">{name(l.name || l.category)}</span>
              <span className="font-mono tabular-nums whitespace-nowrap">{formatRp(l.total)}</span>
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono">{l.header_id}</span> · {l.kind === 'production' ? `${name(supplierLabel(suppliers, l.supplier_id))} · ${l.qty.toLocaleString('id-ID')} ${l.unit}` : l.category} · {formatDateShort(l.date)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-slate-500 dark:text-slate-400">
      {t('orderCosts.empty')}
    </p>
  )

  // A phone: what it made in one line, and the costs behind it.
  if (isMobile) {
    return (
      <PhoneFold title={t('orderCosts.title')}
        summary={!lines.length ? t('orderCosts.noneYet') : profit < 0
          ? <span className="text-red-600 dark:text-red-400">{t('orderCosts.lossIs', { amount: formatRp(-profit) })}</span>
          : t('orderCosts.profitIs', { amount: formatRp(profit) })}>
        {lines.length > 0 && (
          <dl className="pb-2 text-sm">
            {([[t('orderCosts.orderValue'), formatRp(value)], [t('orderCosts.linkedCosts'), formatRp(costs)],
              [t('common.profit'), `${formatRp(profit)}${value > 0 ? ` · ${Math.round((profit / value) * 100)}%` : ''}`]] as const).map(([label, amount]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 py-1">
                <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="font-mono text-navy-900 dark:text-slate-50">{amount}</dd>
              </div>
            ))}
          </dl>
        )}
        {rows}
        <div className="flex flex-wrap gap-x-6">
          <button type="button" className="text-btn" onClick={() => open('production')}>{t('orderCosts.bahanLines')} <ArrowUpRight size={15} aria-hidden /></button>
          <button type="button" className="text-btn" onClick={() => open('operations')}>{t('orderCosts.operationLines')} <ArrowUpRight size={15} aria-hidden /></button>
        </div>
      </PhoneFold>
    )
  }

  // With no costs linked yet it's the whole order value: neutral, without a
  // margin, not a green "100%" that reads as a result.
  const tone = !lines.length || profit === 0 ? 'text-navy-900 dark:text-white' : profit < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'
  return (
    <section className="card p-5">
      <h2 className="section-title">{t('orderCosts.title')}</h2>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{t('common.profit')}</p>
      <p className={`whitespace-nowrap font-mono text-xl font-bold leading-7 ${tone}`}>
        {formatRp(profit)} {value > 0 && lines.length > 0 && <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{Math.round((profit / value) * 100)}%</span>}
      </p>
      {/* The order's value as a bar: what its costs took, and what's left. */}
      {lines.length > 0 && value > 0 && (
        <div aria-hidden className="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <span className={profit < 0 ? 'bg-red-600' : 'bg-gold-500'} style={{ width: `${Math.min(100, (costs / value) * 100)}%` }} />
          {profit > 0 && <span className="flex-1 bg-emerald-600" />}
        </div>
      )}
      <dl className="mt-3 grid gap-1 text-sm">
        {([[t('orderCosts.orderValue'), value], [t('orderCosts.linkedCosts'), costs]] as const).map(([label, amount]) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-slate-600 dark:text-slate-300">{label}</dt>
            <dd className="whitespace-nowrap font-mono font-medium text-navy-900 dark:text-slate-50">{formatRp(amount)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3">{rows}</div>
      {/* This order's lines in the Kas Bon sheet. */}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-secondary btn-sm flex-auto justify-center whitespace-nowrap !px-2.5" onClick={() => open('production')}>{t('orderCosts.bahanLines')} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden /></button>
        <button className="btn-secondary btn-sm flex-auto justify-center whitespace-nowrap !px-2.5" onClick={() => open('operations')}>{t('orderCosts.operationLines')} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden /></button>
      </div>
    </section>
  )
}
