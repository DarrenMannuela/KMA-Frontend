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
import { invoiceLook, STAGE_LOOK } from '@/components/orders/stageLook'
import { garmentOf, mostlyOf } from '@/components/ui/garments'
import { Initials } from '@/components/ui/Initials'
import { PictureTile } from '@/components/ui/PictureTile'
import { TILE_LOOK, type TileLook } from '@/components/ui/tileLook'
import { PhoneCard, PhoneFact, PhoneFold, PhoneList, PhoneRow, PhoneSection } from '@/components/ui/phone'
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
  const { orders, value, itemsOf, payable, owed, credits } = data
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

  const stats: { label: string; look: TileLook; value: React.ReactNode; note?: React.ReactNode }[] = [
    {
      label: t('clientOverview.owed'), value: formatRp(owed), look: overdue.length ? 'rose' : owed ? 'gold' : 'sage',
      note: credit > 0 ? <button type="button" className="tap font-semibold underline underline-offset-2" onClick={() => onTab('orders')}>{t('clientsArea.credit.header', { amount: formatRp(credit) })}</button>
        : !unpaid.length ? t('clientOverview.nothingOwed')
        : overdue.length ? t('clientOverview.overdueOf', { late: overdue.length, count: unpaid.length })
        : t('clientOverview.invoices', { count: unpaid.length }),
    },
    {
      label: t('clientOverview.running'), value: running.length, look: 'navy',
      note: late ? <span className="font-semibold text-red-700 dark:text-red-200">{t('clientOverview.lateOrders', { count: late })}</span> : t('clientOverview.ofOrders', { count: live.length }),
    },
    { label: t('clientOverview.thisYear', { year }), look: 'violet', value: formatRp(thisYear.reduce((n, o) => n + (value.get(o.id) ?? 0), 0)), note: t('clientOverview.orders', { count: thisYear.length }) },
    {
      label: t('clientOverview.lastOrder'), look: 'sand', value: last?.date ? day(last.date) : '—',
      note: last?.date ? t('clientOverview.daysAgo', { count: Math.max(0, differenceInCalendarDays(new Date(), new Date(last.date))) }) : t('clientOverview.noOrders'),
    },
  ]

  // A phone: how they stand in a few lines, then the same parts as rows.
  if (isMobile) {
    const red = 'text-red-600 dark:text-red-400'
    return (
      <div className="pt-3">
        <PhoneCard>
        <PhoneList>
          <PhoneFact label={t('clientOverview.owed')} value={!owed ? t('clientOverview.nothingOwed') : <span className={overdue.length ? red : ''}><span className="whitespace-nowrap">{formatRp(owed)}</span>
            {overdue.length > 0 && <span className="block text-sm">{t('clientOverview.overdueOf', { late: overdue.length, count: unpaid.length })}</span>}</span>} />
          {credit > 0 && <PhoneFact label={t('clientOverview.credit')} value={formatRp(credit)} onClick={() => onTab('orders')} />}
          <PhoneFact label={stats[2].label} value={<span className="whitespace-nowrap">{stats[2].value}</span>} />
          <PhoneFact label={t('clientOverview.lastOrder')} value={last?.date ? day(last.date) : t('clientOverview.noOrders')} />
        </PhoneList>
        </PhoneCard>
        <PhoneSection title={t('clientOverview.running')} aside={orders.length > 0 && <button type="button" className="gold-link" onClick={() => onTab('orders')}>{t('clientOverview.allOrders')}</button>}>
          {running.length ? (
            <PhoneList>
              {running.slice(0, SHOWN).map(o => {
                const s = standings.get(o.id)!
                const look = STAGE_LOOK[s.stage]
                return <PhoneRow key={o.id} name={o.id} lead={<PictureTile name={mostlyOf(itemsOf.get(o.id) ?? [])} look={look.look} mark={look.icon} />} to={`/orders/${encodeURIComponent(o.id)}`}
                  amount={value.get(o.id) ? formatRp(value.get(o.id)!) : null} meta={t(`orderStage.stages.${s.stage}`)}
                  badge={s.daysLeft != null && <DeadlineText deadline={o.deadline} daysLeft={s.daysLeft} compact />} />
              })}
            </PhoneList>
          ) : <p className="py-2.5 text-sm text-slate-600 dark:text-slate-300">{live.length ? t('clientOverview.noneRunning') : t('clientsArea.orders.none')}</p>}
        </PhoneSection>
        {offers.length > 0 && (
          <PhoneSection title={t('quotations.title')}>
            <PhoneList>
              {offers.slice(0, SHOWN).map(q => <PhoneRow key={q.id} name={q.id} lead={<PictureTile name="quote" look="gold" />} to={`/quotations/${encodeURIComponent(q.id)}`} amount={formatRp(quotationTotal(q))}
                meta={q.valid_until ? t('quotations.validUntil', { date: day(q.valid_until) }) : day(q.date)} badge={<QuotationStatus quotation={q} />} />)}
            </PhoneList>
          </PhoneSection>
        )}
        {unpaid.length > 0 && (
          <PhoneSection title={t('clientOverview.unpaid')}>
            <PhoneList>
              {unpaid.slice(0, SHOWN).map(({ invoice, left }) => {
                const lateBy = isPastDue(invoice) ? differenceInCalendarDays(new Date(), new Date(invoice.due_date!)) : 0
                return <PhoneRow key={invoice.id} name={invoice.id} lead={<PictureTile name="invoice" look={lateBy ? 'red' : 'violet'} />} to={`/invoice/${encodeURIComponent(invoice.id)}`} amount={formatRp(left)}
                  meta={lateBy ? <span className={red}>{t('dashboard.overdueBy', { count: lateBy })}</span> : invoice.due_date ? t('orders.detail.payment.dueOn', { date: day(invoice.due_date) }) : t('orders.detail.payment.noDueDate')} />
              })}
            </PhoneList>
            {unpaid.length > SHOWN && <p className="pb-2.5 pt-1 text-sm text-slate-500 dark:text-slate-400">{t('todo.more', { count: unpaid.length - SHOWN })}</p>}
          </PhoneSection>
        )}
        <PhoneSection title={t('clientsArea.contactsTitle')} aside={<button type="button" className="gold-link" onClick={() => onTab('contacts')}>{people.length ? t('clientOverview.allContacts') : t('clientsArea.contact.addContact')}</button>}>
          {people.length ? <ul className="-mx-4">{people.slice(0, 3).map(c => <Person key={c.id} contact={c} phone />)}</ul>
            : <p className="py-2.5 text-sm text-slate-600 dark:text-slate-300">{t('clientOverview.noContacts')}</p>}
        </PhoneSection>
        {usual.length > 0 && (
          <PhoneCard className="mt-6 !py-0">
            <PhoneFold title={t('clientOverview.usual')} summary={niceName(usual[0].name)}>
              <PhoneList>
                {usual.slice(0, 5).map(u => <PhoneRow key={u.name} wrap lead={<PictureTile name={garmentOf(u.name)} look="navy" size={40} />} name={niceName(u.name)} amount={formatRp(u.price)} meta={t('clientOverview.usualLine', { qty: groupDigits(String(u.qty)), count: u.orders.size })} />)}
              </PhoneList>
            </PhoneFold>
          </PhoneCard>
        )}
      </div>
    )
  }

  const card = 'card overflow-hidden pb-2'
  const head = 'flex items-center justify-between gap-3 px-5 pt-4 pb-1.5'
  const empty = 'px-5 pb-3 pt-1 text-sm text-slate-600 dark:text-slate-300'
  const row = 'flex items-center gap-4 px-5 py-2.5 outline-none transition-colors hover:bg-[#f4f6fb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dark:hover:bg-white/5 dark:focus-visible:ring-gold-400'
  const amount = 'shrink-0 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50'
  const small = 'block text-xs text-slate-600 dark:text-slate-300'

  return (
    <div className="space-y-5">
      {/* Four tiles, each in its own colour: what they owe (red once late),
          what's being made, this year, and when they last ordered. */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {stats.map(s => (
          <div key={s.label} className={`min-w-0 rounded-3xl p-4 ${TILE_LOOK[s.look].tile}`}>
            <dt className="text-sm font-medium opacity-90">{s.label}</dt>
            <dd className="mt-1 text-xl font-bold leading-7 tracking-[-0.01em] tabular-nums [overflow-wrap:anywhere]">{s.value}</dd>
            <dd className="text-xs opacity-90">{s.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] items-start 2xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-5 min-w-0">
          <section className={card} aria-labelledby="client-running">
            <div className={head}>
              <h2 id="client-running" className="section-title">{t('clientOverview.running')}</h2>
              {orders.length > 0 && <button type="button" className="gold-link" onClick={() => onTab('orders')}>{t('clientOverview.allOrders')}</button>}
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
                  const look = STAGE_LOOK[s.stage]
                  return (
                    <li key={o.id}>
                      <Link to={`/orders/${encodeURIComponent(o.id)}`} className={row}>
                        <PictureTile name={mostlyOf(itemsOf.get(o.id) ?? [])} look={look.look} />
                        <span className="min-w-0 flex-1">
                          <span className="id-chip">{o.id}</span>
                          <span className={`${small} truncate`}>{o.date ? day(o.date) : ''}{o.po_number ? ` · PO ${o.po_number}` : ''}</span>
                        </span>
                        <span className="w-[8.5rem] shrink-0 text-sm"><StageTrack standing={s} /></span>
                        <span className="hidden w-[7rem] shrink-0 text-xs text-slate-600 md:block lg:hidden xl:block dark:text-slate-300">{s.daysLeft != null && <DeadlineText deadline={o.deadline} daysLeft={s.daysLeft} stacked />}</span>
                        <span className={`${amount} w-[7.5rem]`}>{value.get(o.id) ? formatRp(value.get(o.id)!) : <span className="font-sans text-xs font-normal text-slate-600 dark:text-slate-300">{t('orders.noItems')}</span>}</span>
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
                <h2 id="client-offers" className="section-title">{t('quotations.title')}</h2>
                <Link to="/quotations" className="gold-link">{t('quotations.showAll')}</Link>
              </div>
              <ul>
                {offers.slice(0, SHOWN).map(q => (
                  <li key={q.id}>
                    <Link to={`/quotations/${encodeURIComponent(q.id)}`} className={row}>
                      <PictureTile name="quote" look="gold" />
                      <span className="flex-1 min-w-0">
                        <span className="id-chip">{q.id}</span>
                        <span className={small}>{q.valid_until ? t('quotations.validUntil', { date: day(q.valid_until) }) : day(q.date)}</span>
                      </span>
                      <QuotationStatus quotation={q} />
                      <span className={`${amount} w-[7.5rem]`}>{formatRp(quotationTotal(q))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {offers.length > SHOWN && <p className={`px-5 pb-2 pt-1.5 ${small}`}>{t('todo.more', { count: offers.length - SHOWN })}</p>}
            </section>
          )}

          {unpaid.length > 0 && (
            <section className={card} aria-labelledby="client-unpaid">
              <div className={head}>
                <h2 id="client-unpaid" className="section-title">{t('clientOverview.unpaid')}</h2>
              </div>
              <ul>
                {unpaid.slice(0, SHOWN).map(({ invoice, left }) => {
                  const lateBy = isPastDue(invoice) ? differenceInCalendarDays(new Date(), new Date(invoice.due_date!)) : 0
                  const look = invoiceLook(invoice)
                  return (
                    <li key={invoice.id}>
                      <Link to={`/invoice/${encodeURIComponent(invoice.id)}`} className={row}>
                        <PictureTile name="invoice" look={look.look} mark={look.icon} />
                        <span className="flex-1 min-w-0">
                          <span className="id-chip">{invoice.id}</span>
                          <span className={lateBy ? 'block text-xs font-medium text-red-600 dark:text-red-400' : small}>
                            {lateBy ? t('dashboard.overdueBy', { count: lateBy }) : invoice.due_date ? t('orders.detail.payment.dueOn', { date: day(invoice.due_date) }) : t('orders.detail.payment.noDueDate')}
                          </span>
                        </span>
                        <span className={`${amount} w-[7.5rem]`}>{formatRp(left)}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
              {unpaid.length > SHOWN && <p className={`px-5 pb-2 pt-1.5 ${small}`}>{t('todo.more', { count: unpaid.length - SHOWN })}</p>}
            </section>
          )}
        </div>

        <div className="space-y-5 min-w-0">
          <section className={card} aria-labelledby="client-people">
            <div className={head}>
              <h2 id="client-people" className="section-title">{t('clientsArea.contactsTitle')}</h2>
              <button type="button" className="gold-link" onClick={() => onTab('contacts')}>{people.length ? t('clientOverview.allContacts') : t('clientsArea.contact.addContact')}</button>
            </div>
            {people.length === 0 ? <p className={empty}>{t('clientOverview.noContacts')}</p> : (
              <ul>
                {people.slice(0, 3).map(c => <Person key={c.id} contact={c} />)}
              </ul>
            )}
          </section>

          {usual.length > 0 && (
            <section className={card} aria-labelledby="client-usual">
              <div className={head}><h2 id="client-usual" className="section-title">{t('clientOverview.usual')}</h2></div>
              <ul>
                {usual.slice(0, 5).map(u => (
                  <li key={u.name} className="flex items-start gap-3 px-5 py-2">
                    <PictureTile name={garmentOf(u.name)} look="navy" size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 text-sm font-medium text-navy-900 break-words dark:text-slate-50">{u.name}</span>
                        <span className={amount}>{formatRp(u.price)}</span>
                      </span>
                      <span className={small}>{t('clientOverview.usualLine', { qty: groupDigits(String(u.qty)), count: u.orders.size })}</span>
                    </span>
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
        <span className="mr-2 flex"><Initials name={c.name} /></span>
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
    <li className="flex items-center gap-1 py-1.5 pl-5 pr-3">
      <span className="mr-2 flex"><Initials name={c.name} size={36} /></span>
      <span className="flex-1 min-w-0 py-1">
        <span className="block truncate text-sm font-medium text-navy-900 dark:text-slate-50">{c.name}</span>
        {(c.role || c.phone_number) && <span className="block truncate text-xs text-slate-600 dark:text-slate-300">{[c.role, c.phone_number].filter(Boolean).join(' · ')}</span>}
      </span>
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btn} !text-green-700 dark:!text-green-400`} title={t('clientOverview.whatsapp', { name: c.name })} aria-label={t('clientOverview.whatsapp', { name: c.name })}><MessageCircle size={16} aria-hidden /></a>}
      {c.phone_number && <a href={`tel:${c.phone_number.replace(/[^\d+]/g, '')}`} className={btn} title={t('qOrders.callContact', { name: c.name })} aria-label={t('qOrders.callContact', { name: c.name })}><Phone size={15} aria-hidden /></a>}
      {mail && <a href={`mailto:${mail}`} className={btn} title={t('qOrders.emailContact', { name: c.name })} aria-label={t('qOrders.emailContact', { name: c.name })}><Mail size={15} aria-hidden /></a>}
    </li>
  )
}
