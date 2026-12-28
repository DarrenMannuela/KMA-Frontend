import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight } from 'lucide-react'
import { formatRp } from '@/utils/money'
import { productionHooks, operationHooks, supplierHooks } from '@/hooks'
import { formatDateShort } from '@/utils/MonthUtils'
import { fromProduction, fromOperation, supplierLabel } from './ledgerModel'
import { sheetParams } from './ledgerParams'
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
    <ul className="divide-y divide-slate-50 text-sm dark:divide-navy-800">
      {lines.map(l => (
        // Two lines: the Bahan with its amount, then the Kas Bon and the
        // details under it. On one line a phone cut the Bahan short and
        // hid the supplier, quantity and date altogether.
        <li key={`${l.kind}${l.id}`} className="flex items-start gap-3 py-2">
          <span className="flex-1 min-w-0">
            <span className="block break-words text-slate-700 dark:text-slate-300">{name(l.name || l.category)}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono">{l.header_id}</span> · {l.kind === 'production' ? `${name(supplierLabel(suppliers, l.supplier_id))} · ${l.qty.toLocaleString('id-ID')} ${l.unit}` : l.category} · {formatDateShort(l.date)}
            </span>
          </span>
          <span className="font-mono tabular-nums whitespace-nowrap">{formatRp(l.total)}</span>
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

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h3 className="font-semibold text-navy-900 text-sm dark:text-slate-50">{t('orderCosts.title')}</h3>
        {/* Open this order's lines in the Kas Bon sheet. Outlined with an
            arrow, so they read as links out and not as column labels. */}
        <span className="flex gap-2 w-full dock:w-auto dock:ml-auto">
          <button className="btn-secondary btn-sm flex-1 justify-center dock:flex-none" onClick={() => open('production')}>{t('orderCosts.bahanLines')} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden /></button>
          <button className="btn-secondary btn-sm flex-1 justify-center dock:flex-none" onClick={() => open('operations')}>{t('orderCosts.operationLines')} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden /></button>
        </span>
      </div>
      {/* Label beside its amount on a phone, where three columns squeezed
          the amounts onto two lines; three columns from sm up. */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-3 mb-3">
        <div className="flex items-baseline justify-between gap-3 sm:block"><div className="text-xs text-slate-500 dark:text-slate-400">{t('orderCosts.orderValue')}</div><div className="font-mono whitespace-nowrap text-navy-900 dark:text-slate-50">{formatRp(value)}</div></div>
        <div className="flex items-baseline justify-between gap-3 sm:block"><div className="text-xs text-slate-500 dark:text-slate-400">{t('orderCosts.linkedCosts')}</div><div className="font-mono whitespace-nowrap text-slate-700 dark:text-slate-300">{formatRp(costs)}</div></div>
        <div className="flex items-baseline justify-between gap-3 sm:block">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t('common.profit')}</div>
          {/* With no costs linked yet it's the whole order value: neutral,
              without a margin, not a green "100%" that reads as a result. */}
          <div className={`font-mono font-semibold whitespace-nowrap ${!lines.length || profit === 0 ? 'text-slate-700 dark:text-slate-300' : profit < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>
            {formatRp(profit)} {value > 0 && lines.length > 0 && <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{Math.round((profit / value) * 100)}%</span>}
          </div>
        </div>
      </div>
      {rows}
    </div>
  )
}
