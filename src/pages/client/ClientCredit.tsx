import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { buktiKasHooks } from '@/hooks'
import { formatRp } from '@/utils/money'
import type { Credit } from '@/utils/paidInParts'
import type { ClientOrders } from './useClientOrders'

/** What the client paid past an invoice's amount through Bukti Kas: said
 *  apart (it showed nowhere, though the cash was counted), and put towards
 *  another of their invoices with one move. An overpayment with nowhere to
 *  go yet waits for their next invoice, or is given back. */
export function ClientCredit({ data }: { data: ClientOrders }) {
  const { t } = useTranslation()
  if (!data.credits.length) return null
  const total = data.credits.reduce((n, c) => n + c.amount, 0)
  return (
    <section aria-labelledby="client-credit" className="card p-4 space-y-3">
      <h2 id="client-credit" className="text-sm font-semibold text-navy-900 dark:text-slate-50">
        {t('clientsArea.credit.title', { amount: formatRp(total) })}
      </h2>
      <ul className="space-y-3">
        {data.credits.map(c => <CreditRow key={c.invoice.id} credit={c} data={data} />)}
      </ul>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('clientsArea.credit.how')}</p>
    </section>
  )
}

function CreditRow({ credit, data }: { credit: Credit; data: ClientOrders }) {
  const { t } = useTranslation()
  const move = buktiKasHooks.useMoveCredit()
  const targets = data.payable.filter(p => p.invoice.id !== credit.invoice.id)
  const [to, setTo] = useState('')
  const target = targets.find(p => p.invoice.id === to)
  // Never more than the extra, nor than the other invoice still needs.
  const amount = target ? Math.min(credit.amount, target.left) : 0
  const selectId = `credit-to-${credit.invoice.id}`
  return (
    <li className="space-y-1.5">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        <Link to={`/invoice/${encodeURIComponent(credit.invoice.id)}`} className="id-chip hover:underline">{credit.invoice.id}</Link>{' '}
        {t('clientsArea.credit.paidOver', { amount: formatRp(credit.amount) })}
      </p>
      {targets.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={selectId} className="text-xs text-slate-500 dark:text-slate-400">{t('clientsArea.credit.useFor')}</label>
          <select id={selectId} className="field !w-auto !py-1 text-sm" value={to} onChange={e => setTo(e.target.value)}>
            <option value="">{t('clientsArea.credit.pick')}</option>
            {targets.map(p => <option key={p.invoice.id} value={p.invoice.id}>{t('clientsArea.credit.option', { id: p.invoice.id, left: formatRp(p.left) })}</option>)}
          </select>
          <button type="button" className="btn-primary btn-sm" disabled={!target || move.isPending}
            onClick={() => target && move.mutate({ lines: data.lines, from: credit.invoice, to: target.invoice, amount }, { onSuccess: () => setTo('') })}>
            {target ? t('clientsArea.credit.moveAmount', { amount: formatRp(amount) }) : t('clientsArea.credit.move')}
          </button>
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('clientsArea.credit.nowhere')}</p>
      )}
    </li>
  )
}
