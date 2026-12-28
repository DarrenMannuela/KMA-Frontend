import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { differenceInCalendarDays, format } from 'date-fns'
import { Mail, MessageCircle, Phone, Plus } from 'lucide-react'
import { DeadlineText, StageTrack } from '@/components/orders/OrderStage'
import { QuotationStatus } from '@/components/quotations/QuotationStatus'
import { itemHooks, quotationHooks, useOrderStandings } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import type { ClientContact } from '@/types'
import { groupDigits } from '@/utils/NumberFormat'
import { formatRp } from '@/utils/money'
import { isPastDue } from '@/utils/orderStatus'
import { isOpenQuotation, newestQuotations, quotationTotal } from '@/utils/quotation'
import { waLink } from '@/utils/whatsapp'
import { niceName } from '@/utils/niceName'
import { useIsMobile } from '@/hooks/useIsMobile'
import { PhoneFact, PhoneFold, PhoneList, PhoneRow, PhoneSection } from '@/components/ui/phone'
import type { ClientOrders } from './useClientOrders'

const SHOWN = 6

type Tab = 'contacts' | 'orders'

/** A client's page opens here: what they owe, what's being made for them,
 *  who to call and what they usually order. The other tabs have it all. */
export function ClientOverview({ clientId, data, contacts, onTab, onNewOrder }: {
  clientId: number
  data: ClientOrders
  contacts: ClientContact[]
  onTab: (tab: Tab) => void
  onNewOrder: () => void
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const isMobile = useIsMobile()
  const { standings } = useOrderStandings()
  const { data: items = [] } = itemHooks.useList()
  const { orders, value, payable, owed, credits } = data
  // Price offers they haven't answered yet.
  const { data: quotations = [] } = quotationHooks.useList()
  const offers = useMemo(() => newestQuotations(quotations.filter(q => q.client_id === clientId && isOpenQuotation(q))), [quotations, clientId])

  const live = useMemo(() => orders.filter(o => !o.cancelled_at), [orders])
  const running = useMemo(() => live
    .filter(o => standings.has(o.id) && standings.get(o.id)!.stage !== 'done')
    // Soonest deadline first, then newest.
    .sort((a, b) => (standings.get(a.id)!.daysLeft ?? 1e6) - (standings.get(b.id)!.daysLeft ?? 1e6) || (b.date ?? '').localeCompare(a.date ?? '')),
  [live, standings])
  const late = running.filter(o => (standings.get(o.id)!.daysLeft ?? 0) < 0).length
  // The longest overdue first; without a due date, last.
  const unpaid = useMemo(() => [...payable].sort((a, b) => (a.invoice.due_date || '9999').localeCompare(b.invoice.due_date || '9999')), [payable])
  const overdue = unpaid.filter(p => isPastDue(p.invoice))
  const year = new Date().getFullYear()
  const thisYear = live.filter(o => o.date && new Date(o.date).getFullYear() === year)
  const last = live[0]

  // What they order: by item, sizes together, most often ordered first, with
  // the price of the latest time.
  const usual = useMemo(() => {
    const dateOf = new Map(live.map(o => [o.id, o.date ?? '']))
    const by = new Map<string, { name: string; qty: number; orders: Set<string>; price: number; at: string }>()
    for (const it of items) {
      const at = dateOf.get(it.order_id)
      if (at === undefined) continue
      const key = it.item_name.trim().toUpperCase()
      const u = by.get(key) ?? { name: it.item_name, qty: 0, orders: new Set<string>(), price: it.price, at }
      u.qty += it.amount
      u.orders.add(it.order_id)
      if (at >= u.at) { u.at = at; u.price = it.price }
      by.set(key, u)
    }
    return [...by.values()].sort((a, b) => b.orders.size - a.orders.size || b.qty - a.qty)
  }, [items, live])

  const people = useMemo(() => [...contacts].sort((a, b) => Number(b.is_primary) - Number(a.is_primary)), [contacts])
  const day = (d: string) => format(new Date(d), 'd MMM yyyy', { locale })
  const credit = credits.reduce((n, c) => n + c.amount, 0)

  const stats: { label: string; value: React.ReactNode; note?: React.ReactNode; bad?: boolean }[] = [
    {
      label: t('clientOverview.owed'), value: formatRp(owed), bad: overdue.length > 0,
      note: credit > 0 ? <button type="button" className="tap text-green-700 hover:underline dark:text-green-400" onClick={() => onTab('orders')}>{t('clientsArea.credit.header', { amount: formatRp(credit) })}</button>
        : !unpaid.length ? t('clientOverview.nothingOwed')
        : overdue.length ? <span className="text-red-600 dark:text-red-400">{t('clientOverview.overdueOf', { late: overdue.length, count: unpaid.length })}</span>
        : t('clientOverview.invoices', { count: unpaid.length }),
    },
    {
      label: t('clientOverview.running'), value: running.length,
      note: late ? <span className="text-red-600 dark:text-red-400">{t('clientOverview.lateOrders', { count: late })}</span> : t('clientOverview.ofOrders', { count: live.length }),
    },
    { label: t('clientOverview.thisYear', { year }), value: formatRp(thisYear.reduce((n, o) => n + (value.get(o.id) ?? 0), 0)), note: t('clientOverview.orders', { count: thisYear.length }) },
    {
      label: t('clientOverview.lastOrder'), value: last?.date ? day(last.date) : '—',
      note: last?.date ? t('clientOverview.daysAgo', { count: Math.max(0, differenceInCalendarDays(new Date(), new Date(last.date))) }) : t('clientOverview.noOrders'),
    },
  ]

  // A phone: how they stand in a few lines, then the same parts as rows.
  if (isMobile) {
    const red = 'text-red-600 dark:text-red-400'
    return (
      <div>
        <PhoneList>
          <PhoneFact label={t('clientOverview.owed')} value={!owed ? t('clientOverview.nothingOwed') : <span className={overdue.length ? red : ''}>{formatRp(owed)}
            {overdue.length > 0 && <span className="block text-sm">{t('clientOverview.overdueOf', { late: overdue.length, count: unpaid.length })}</span>}</span>} />
          {credit > 0 && <PhoneFact label={t('clientOverview.credit')} value={formatRp(credit)} onClick={() => onTab('orders')} />}
          <PhoneFact label={stats[2].label} value={stats[2].value} />
          <PhoneFact label={t('clientOverview.lastOrder')} value={last?.date ? day(last.date) : t('clientOverview.noOrders')} />
        </PhoneList>
        <PhoneSection title={t('clientOverview.running')} aside={orders.length > 0 && <button type="button" className="text-btn" onClick={() => onTab('orders')}>{t('clientOverview.allOrders')}</button>}>
          {running.length ? (
            <PhoneList>
              {running.slice(0, SHOWN).map(o => {
                const s = standings.get(o.id)!
                return <PhoneRow key={o.id} name={o.id} to={`/orders/${encodeURIComponent(o.id)}`}
                  amount={value.get(o.id) ? formatRp(value.get(o.id)!) : null} meta={t(`orderStage.stages.${s.stage}`)}
                  badge={s.daysLeft != null && <DeadlineText deadline={o.deadline} daysLeft={s.daysLeft} compact />} />
              })}
            </PhoneList>
          ) : <p className="pt-1 text-sm text-slate-500 dark:text-slate-400">{live.length ? t('clientOverview.noneRunning') : t('clientsArea.orders.none')}</p>}
        </PhoneSection>
        {offers.length > 0 && (
          <PhoneSection title={t('quotations.title')}>
            <PhoneList>
              {offers.slice(0, SHOWN).map(q => <PhoneRow key={q.id} name={q.id} to={`/quotations/${encodeURIComponent(q.id)}`} amount={formatRp(quotationTotal(q))}
                meta={q.valid_until ? t('quotations.validUntil', { date: day(q.valid_until) }) : day(q.date)} badge={<QuotationStatus quotation={q} />} />)}
            </PhoneList>
          </PhoneSection>
        )}
        {unpaid.length > 0 && (
          <PhoneSection title={t('clientOverview.unpaid')}>
            <PhoneList>
              {unpaid.slice(0, SHOWN).map(({ invoice, left }) => {
                const lateBy = isPastDue(invoice) ? differenceInCalendarDays(new Date(), new Date(invoice.due_date!)) : 0
                return <PhoneRow key={invoice.id} name={invoice.id} to={`/invoice/${encodeURIComponent(invoice.id)}`} amount={formatRp(left)}
                  meta={lateBy ? <span className={red}>{t('dashboard.overdueBy', { count: lateBy })}</span> : invoice.due_date ? t('orders.detail.payment.dueOn', { date: day(invoice.due_date) }) : t('orders.detail.payment.noDueDate')} />
              })}
            </PhoneList>
            {unpaid.length > SHOWN && <p className="pt-2 text-sm text-slate-500 dark:text-slate-400">{t('todo.more', { count: unpaid.length - SHOWN })}</p>}
          </PhoneSection>
        )}
        <PhoneSection title={t('clientsArea.contactsTitle')} aside={<button type="button" className="text-btn" onClick={() => onTab('contacts')}>{people.length ? t('clientOverview.allContacts') : t('clientsArea.contact.addContact')}</button>}>
          {people.length ? <ul className="-mx-4">{people.slice(0, 3).map(c => <Person key={c.id} contact={c} phone />)}</ul>
            : <p className="pt-1 text-sm text-slate-500 dark:text-slate-400">{t('clientOverview.noContacts')}</p>}
        </PhoneSection>
        {usual.length > 0 && (
          <div className="mt-7">
            <PhoneFold title={t('clientOverview.usual')} summary={niceName(usual[0].name)}>
              <PhoneList>
                {usual.slice(0, 5).map(u => <PhoneRow key={u.name} wrap name={niceName(u.name)} amount={formatRp(u.price)} meta={t('clientOverview.usualLine', { qty: groupDigits(String(u.qty)), count: u.orders.size })} />)}
              </PhoneList>
            </PhoneFold>
          </div>
        )}
      </div>
    )
  }

  const card = 'card overflow-hidden'
  const head = 'flex items-center justify-between gap-3 px-4 pt-3.5 pb-2.5'
  const h2 = 'text-sm font-semibold text-navy-900 dark:text-slate-50'
  const more = 'tap -my-3 text-xs font-medium text-navy-600 hover:text-navy-800 hover:underline dark:text-navy-200 dark:hover:text-white'
  const line = 'border-t border-slate-100 dark:border-navy-800'
  const empty = `${line} px-4 py-5 text-sm text-slate-500 dark:text-slate-400`

  return (
    <div className="mt-4 space-y-4">
      {/* One card split by hairlines, not four boxes. */}
      <dl className="card grid grid-cols-2 xl:grid-cols-4 overflow-hidden">
        {stats.map((s, i) => (
          <div key={s.label} className={`min-w-0 px-4 py-3.5 border-slate-100 dark:border-navy-800 ${i % 2 ? 'border-l' : ''} ${i > 1 ? 'border-t xl:border-t-0' : ''} ${i === 2 ? 'xl:border-l' : ''}`}>
            <dt className="text-xs text-slate-500 dark:text-slate-400">{s.label}</dt>
            <dd className={`mt-0.5 text-base sm:text-lg font-semibold tabular-nums whitespace-nowrap ${s.bad ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-slate-50'}`}>{s.value}</dd>
            <dd className="text-xs text-slate-500 dark:text-slate-400">{s.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-3 items-start">
        <div className="lg:col-span-2 space-y-4 min-w-0">
          <section className={card} aria-labelledby="client-running">
            <div className={head}>
              <h2 id="client-running" className={h2}>{t('clientOverview.running')}</h2>
              {orders.length > 0 && <button type="button" className={more} onClick={() => onTab('orders')}>{t('clientOverview.allOrders')}</button>}
            </div>
            {running.length === 0 ? (
              <div className={`${empty} flex flex-wrap items-center justify-between gap-3`}>
                <span>{live.length ? t('clientOverview.noneRunning') : t('clientsArea.orders.none')}</span>
                <button type="button" className="btn-secondary btn-sm" onClick={onNewOrder}><Plus size={14} aria-hidden /> {t('orders.formTitleNew')}</button>
              </div>
            ) : (
              <ul>
                {running.slice(0, SHOWN).map(o => {
                  const s = standings.get(o.id)!
                  return (
                    <li key={o.id} className={line}>
                      <Link to={`/orders/${encodeURIComponent(o.id)}`} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_7.5rem_8rem_8rem] items-center gap-x-4 gap-y-1 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-white/5">
                        <span className="min-w-0">
                          <span className="id-chip">{o.id}</span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{o.date ? day(o.date) : ''}{o.po_number ? ` · PO ${o.po_number}` : ''}</span>
                        </span>
                        <span className="text-sm order-3 sm:order-none"><StageTrack standing={s} /></span>
                        <span className="text-xs order-4 text-right sm:order-none sm:text-left text-slate-600 dark:text-slate-300">{s.daysLeft != null && <DeadlineText deadline={o.deadline} daysLeft={s.daysLeft} stacked />}</span>
                        <span className="text-right font-mono text-sm tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50">{value.get(o.id) ? formatRp(value.get(o.id)!) : <span className="font-sans text-xs text-slate-500 dark:text-slate-400">{t('orders.noItems')}</span>}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {offers.length > 0 && (
            <section className={card} aria-labelledby="client-offers">
              <div className={head}>
                <h2 id="client-offers" className={h2}>{t('quotations.title')}</h2>
                <Link to="/quotations" className={more}>{t('quotations.showAll')}</Link>
              </div>
              <ul>
                {offers.slice(0, SHOWN).map(q => (
                  <li key={q.id} className={line}>
                    <Link to={`/quotations/${encodeURIComponent(q.id)}`} className="flex items-center gap-4 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-white/5">
                      <span className="flex-1 min-w-0">
                        <span className="id-chip">{q.id}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{q.valid_until ? t('quotations.validUntil', { date: day(q.valid_until) }) : day(q.date)}</span>
                      </span>
                      <QuotationStatus quotation={q} />
                      <span className="font-mono text-sm tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50">{formatRp(quotationTotal(q))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {offers.length > SHOWN && <p className={`${line} px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400`}>{t('todo.more', { count: offers.length - SHOWN })}</p>}
            </section>
          )}

          {unpaid.length > 0 && (
            <section className={card} aria-labelledby="client-unpaid">
              <div className={head}>
                <h2 id="client-unpaid" className={h2}>{t('clientOverview.unpaid')}</h2>
              </div>
              <ul>
                {unpaid.slice(0, SHOWN).map(({ invoice, left }) => {
                  const lateBy = isPastDue(invoice) ? differenceInCalendarDays(new Date(), new Date(invoice.due_date!)) : 0
                  return (
                    <li key={invoice.id} className={line}>
                      <Link to={`/invoice/${encodeURIComponent(invoice.id)}`} className="flex items-center gap-4 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-white/5">
                        <span className="flex-1 min-w-0">
                          <span className="id-chip">{invoice.id}</span>
                          <span className={`block text-xs ${lateBy ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                            {lateBy ? t('dashboard.overdueBy', { count: lateBy }) : invoice.due_date ? t('orders.detail.payment.dueOn', { date: day(invoice.due_date) }) : t('orders.detail.payment.noDueDate')}
                          </span>
                        </span>
                        <span className="font-mono text-sm tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50">{formatRp(left)}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
              {unpaid.length > SHOWN && <p className={`${line} px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400`}>{t('todo.more', { count: unpaid.length - SHOWN })}</p>}
            </section>
          )}
        </div>

        <div className="space-y-4 min-w-0">
          <section className={card} aria-labelledby="client-people">
            <div className={head}>
              <h2 id="client-people" className={h2}>{t('clientsArea.contactsTitle')}</h2>
              <button type="button" className={more} onClick={() => onTab('contacts')}>{people.length ? t('clientOverview.allContacts') : t('clientsArea.contact.addContact')}</button>
            </div>
            {people.length === 0 ? <p className={empty}>{t('clientOverview.noContacts')}</p> : (
              <ul>
                {people.slice(0, 3).map(c => <Person key={c.id} contact={c} />)}
              </ul>
            )}
          </section>

          {usual.length > 0 && (
            <section className={card} aria-labelledby="client-usual">
              <div className={head}><h2 id="client-usual" className={h2}>{t('clientOverview.usual')}</h2></div>
              <ul>
                {usual.slice(0, 5).map(u => (
                  <li key={u.name} className={`${line} px-4 py-2.5`}>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 text-sm text-navy-900 break-words dark:text-slate-50">{u.name}</span>
                      <span className="font-mono text-sm tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">{formatRp(u.price)}</span>
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{t('clientOverview.usualLine', { qty: groupDigits(String(u.qty)), count: u.orders.size })}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

/** A contact with the ways to reach them as buttons. */
function Person({ contact: c, phone = false }: { contact: ClientContact; phone?: boolean }) {
  const { t } = useTranslation()
  const wa = waLink(c.phone_number, '')
  const btn = phone ? 'bar-btn' : 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-navy-600 hover:bg-slate-100 dark:text-navy-200 dark:hover:bg-white/10'
  // Only a plain address becomes a link (see the contacts tab).
  const mail = c.email && /^[^\s@?&#/:]+@[^\s@?&#/:]+\.[^\s@?&#/:]+$/.test(c.email.trim()) ? c.email.trim() : null
  if (phone) {
    return (
      <li className="flex items-center gap-1 py-2 pl-4 pr-1.5">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium text-navy-900 dark:text-slate-50">{niceName(c.name)}</span>
          {(c.role || c.phone_number) && <span className="block truncate text-sm text-slate-500 dark:text-slate-400">{[niceName(c.role), c.phone_number].filter(Boolean).join(' · ')}</span>}
        </span>
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={btn} title={t('clientOverview.whatsapp', { name: c.name })} aria-label={t('clientOverview.whatsapp', { name: c.name })}><MessageCircle size={21} strokeWidth={1.75} aria-hidden /></a>}
        {c.phone_number && <a href={`tel:${c.phone_number.replace(/[^\d+]/g, '')}`} className={btn} title={t('qOrders.callContact', { name: c.name })} aria-label={t('qOrders.callContact', { name: c.name })}><Phone size={20} strokeWidth={1.75} aria-hidden /></a>}
      </li>
    )
  }
  return (
    <li className="flex items-center gap-2 border-t border-slate-100 py-1.5 pl-4 pr-2 dark:border-navy-800">
      <span className="flex-1 min-w-0 py-1">
        <span className="block truncate text-sm font-medium text-navy-900 dark:text-slate-50">{c.name}</span>
        {(c.role || c.phone_number) && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{[c.role, c.phone_number].filter(Boolean).join(' · ')}</span>}
      </span>
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btn} !text-green-700 dark:!text-green-400`} title={t('clientOverview.whatsapp', { name: c.name })} aria-label={t('clientOverview.whatsapp', { name: c.name })}><MessageCircle size={16} aria-hidden /></a>}
      {c.phone_number && <a href={`tel:${c.phone_number.replace(/[^\d+]/g, '')}`} className={btn} title={t('qOrders.callContact', { name: c.name })} aria-label={t('qOrders.callContact', { name: c.name })}><Phone size={15} aria-hidden /></a>}
      {mail && <a href={`mailto:${mail}`} className={btn} title={t('qOrders.emailContact', { name: c.name })} aria-label={t('qOrders.emailContact', { name: c.name })}><Mail size={15} aria-hidden /></a>}
    </li>
  )
}
