import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { Ban, CalendarX2, Check, FileSignature, Hourglass, Printer, type LucideIcon } from 'lucide-react'
import { QuotationForm } from '@/components/quotations/QuotationForm'
import { QuotationStatus } from '@/components/quotations/QuotationStatus'
import { PocketHead } from '@/components/finance/PocketHead'
import { CompanyCell } from '@/components/ui/CompanyCell'
import { OpenLink } from '@/components/ui/OpenLink'
import { CrudPage } from '@/components/ui/CrudPage'
import { FilterChips } from '@/components/ui/FilterChips'
import { PictureTile } from '@/components/ui/PictureTile'
import type { TileLook } from '@/components/ui/tileLook'
import { quotationHooks } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useListYear } from '@/hooks/useListYear'
import type { Quotation } from '@/types'
import { recordYear } from '@/utils/docNumber'
import { formatRp } from '@/utils/money'
import { isOpenQuotation, newestQuotations, quotationDaysLeft, quotationState, quotationTotal, type QuotationState } from '@/utils/quotation'

const FILTERS = ['all', 'open', 'ordered', 'declined'] as const
type Filter = typeof FILTERS[number]
const FILTER_KEY = 'quotations-filter'

const matches = (q: Quotation, f: Filter) =>
  f === 'all' || (f === 'open' ? isOpenQuotation(q) : quotationState(q) === f)

/** On a phone: what became of an offer, as the colour and sign of its picture
 *  (its filter pill has the same). */
const SIGN: Record<QuotationState, { look: TileLook; icon: LucideIcon }> = {
  waiting:  { look: 'gold', icon: Hourglass },
  expired:  { look: 'rose', icon: CalendarX2 },
  ordered:  { look: 'sage', icon: Check },
  declined: { look: 'sand', icon: Ban },
}

/** The price offers sent to clients, and what became of each. */
export function QuotationsPage() {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const locale = useDateLocale()
  const navigate = useNavigate()
  const { data, isLoading, isError, refetch } = quotationHooks.useList()
  const del = quotationHooks.useDelete()
  const [filter, setState] = useState<Filter>(() => {
    try { return FILTERS.find(f => f === sessionStorage.getItem(FILTER_KEY)) ?? 'all' } catch { return 'all' }
  })
  const setFilter = (f: Filter) => {
    setState(f)
    try { sessionStorage.setItem(FILTER_KEY, f) } catch { /* it just won't persist */ }
  }
  const all = useMemo(() => newestQuotations(data ?? []), [data])
  const { rows, years } = useListYear(all, {
    yearOf: q => recordYear(q.date, q.id),
    open: isOpenQuotation,
    carriedName: year => t('years.carried.quotations', { year }),
  })
  const shown = rows.filter(q => matches(q, filter))
  const waiting = rows.filter(isOpenQuotation)
  const day = (d: string) => format(new Date(d), 'dd MMM yyyy', { locale })
  const open = (id: string) => `/quotations/${encodeURIComponent(id)}`

  // How long its prices still stand, for one that's waiting.
  const validity = (q: Quotation) => {
    const left = quotationDaysLeft(q)
    if (left == null) return null
    return left < 0 ? t('quotations.expiredDays', { count: -left }) : left === 0 ? t('quotations.lastDay') : t('quotations.daysLeft', { count: left })
  }
  const soon = (q: Quotation) => { const left = quotationDaysLeft(q); return left != null && left <= 3 }

  return (
    <CrudPage<Quotation>
      title={t('quotations.title')}
      phoneHead={<PocketHead title={t('quotations.title')} back={{ to: '/orders', label: t('orders.backToOrders') }} picture="quote" amount={formatRp(waiting.reduce((n, q) => n + quotationTotal(q), 0))}
        note={waiting.length ? t('phoneOrders.offers', { count: waiting.length }) : t('phoneOrders.noOffers')} />}
      tableLead
      phoneLead={(q, size) => { const s = SIGN[quotationState(q)]; return <PictureTile name="quote" look={s.look} mark={s.icon} size={size} /> }}
      icon={FileSignature}
      data={shown}
      years={years}
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
      searchKeys={['id', 'company', 'attention', 'order_id']}
      subBar={!rows.length ? undefined : (
        <FilterChips label={t('quotations.filter')} value={filter} all="all" onChange={setFilter}
          chips={FILTERS.map(f => ({ ...(f === 'all' ? {} : SIGN[f === 'open' ? 'waiting' : f]), value: f, label: t(`quotations.filters.${f}`), count: rows.filter(q => matches(q, f)).length }))} />
      )}
      emptyFilter={filter !== 'all' && rows.length ? { title: t('quotations.noneHere'), action: t('quotations.showAll'), onAction: () => setFilter('all') } : null}
      searchHint={query => {
        if (filter === 'all') return null
        const q = query.toLowerCase()
        const hidden = rows.filter(r => !matches(r, filter) && [r.id, r.company, r.attention, r.order_id].some(v => String(v ?? '').toLowerCase().includes(q))).length
        return hidden ? { text: t('orderStage.hiddenByFilter', { count: hidden }), action: t('quotations.showAll'), onAction: () => setFilter('all') } : null
      }}
      columns={[
        { header: t('quotations.columns.number'), key: 'id', card: 'meta', cardRender: r => <span className="id-chip">{r.id}</span>, render: r => <>
          <OpenLink to={open(r.id)} title={t('quotations.openPaper')}>{r.id}</OpenLink>
          {r.date && <span className="until-xl whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{day(r.date)}</span>}
        </> },
        { header: t('orders.columns.company'), key: 'company', card: 'title', cardRender: r => r.company, render: r => (
          <span className="block">
            <CompanyCell name={r.company} clientId={r.client_id} label={t('orders.viewClientRecord')} className="min-w-[8.5rem] xl:min-w-[12rem]" />
            {r.attention && <span className="block text-xs text-slate-500 dark:text-slate-400">{r.attention}</span>}
          </span>
        ) },
        { header: t('common.date'), key: 'date', card: 'sheet', wideOnly: 'xl', render: r => r.date ? <span className="whitespace-nowrap">{day(r.date)}</span> : '—' },
        { header: t('quotations.columns.validUntil'), key: 'valid_until', card: 'meta', wideOnly: 'lg',
          cardRender: r => { const v = validity(r); return v ? <span className={soon(r) ? 'text-amber-700 dark:text-amber-400' : ''}>{v}</span> : r.date ? day(r.date) : null },
          render: r => r.valid_until ? (
            <span className="block whitespace-nowrap">{day(r.valid_until)}
              {validity(r) && <span className={`block text-xs ${soon(r) ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>{validity(r)}</span>}
            </span>
          ) : <span className="text-slate-400 dark:text-slate-500">—</span> },
        { header: t('orders.columns.value'), key: 'total', card: 'amount', align: 'right', sortValue: quotationTotal, render: r => (
          <span className="block text-right font-mono tabular-nums whitespace-nowrap">{formatRp(quotationTotal(r))}
            <span className="tablet-only mt-1 font-sans"><QuotationStatus quotation={r} /></span>
          </span>
        ) },
        { header: t('common.status'), key: 'state', card: 'badge', wideOnly: 'lg', sortValue: r => quotationState(r), cardRender: r => <QuotationStatus quotation={r} />, render: r => (
          <span className="block"><QuotationStatus quotation={r} />
            {r.order_id && <Link to={`/orders/${encodeURIComponent(r.order_id)}`} className="id-chip mt-0.5 block hover:underline" title={t('qOrders.openOrder')}>{r.order_id}</Link>}
          </span>
        ) },
      ]}
      formTitle={e => t(e ? 'quotations.form.titleEdit' : 'quotations.form.titleNew')}
      renderForm={(editing, onClose) => (
        <QuotationForm editing={editing} onClose={onClose}
          // A new one opens on its paper, ready to print or send.
          onSaved={q => { if (!editing) navigate(open(q.id)) }} />
      )}
      formSize="xl"
      canEdit={q => !q.order_id}
      onDelete={id => del.mutate(id)}
      deleteMessage={r => t('quotations.deleteConfirm', { id: r.id })}
      undoDeletes
      rowHref={r => open(r.id)}
      paperLabel={t('quotations.openPaper')}
      rowActions={isMobile ? undefined : r => (
        <button className="btn-ghost btn-sm !px-2" onClick={() => navigate(open(r.id))} title={t('quotations.openPaper')} aria-label={t('quotations.openPaper')}><Printer className="w-3.5 h-3.5" /></button>
      )}
    />
  )
}
