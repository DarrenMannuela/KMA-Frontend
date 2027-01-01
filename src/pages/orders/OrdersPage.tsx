import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, ShoppingBag, Building2 } from 'lucide-react'
import { format } from 'date-fns'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CrudPage } from '@/components/ui/CrudPage'
import { CompanyCell } from '@/components/ui/CompanyCell'
import { OpenLink } from '@/components/ui/OpenLink'
import { OrderForm } from '@/components/orders/OrderForm'
import { OrderBoard } from '@/components/orders/OrderBoard'
import { OrderContents } from '@/components/orders/OrderContents'
import { DeadlineText, StageTrack } from '@/components/orders/OrderStage'
import { ShopCalendar } from '@/components/orders/ShopCalendar'
import { StageBar, ViewSwitch } from '@/components/orders/StageBar'
import { OrdersShortcuts } from '@/components/orders/OrdersShortcuts'
import { STAGE_LOOK } from '@/components/orders/stageLook'
import { mostlyOf } from '@/components/ui/garments'
import { PhoneTag } from '@/components/ui/phone'
import { PictureTile } from '@/components/ui/PictureTile'
import { PresenceDots } from '@/components/presence/Presence'
import { orderHooks, itemHooks, invoiceHooks, deliveryHooks, useOrderStandings, useOrderDeleteMessage } from '@/hooks'
import { useCalendarKinds } from '@/hooks/useCalendarKinds'
import { useListView } from '@/hooks/useListView'
import { useListYear } from '@/hooks/useListYear'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Item, Order, UpdateOrderRequest } from '@/types'
import { localDay } from '@/utils/MonthUtils'
import { formatRp } from '@/utils/money'
import { groupDigits } from '@/utils/NumberFormat'
import { recordYear } from '@/utils/docNumber'
import { itemNames } from '@/utils/orderContents'
import { STAGES, isStageFilter, type StageFilter } from '@/utils/orderJourney'
import { orderPaymentStatus } from '@/utils/orderStatus'

const FILTER_KEY = 'orders-stage-filter'

/** Which stage the list is narrowed to. It survives opening an order and
 *  coming back; a link can ask for one (/orders?stage=late). */
function useStageFilter() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('stage')
  const [filter, setState] = useState<StageFilter>(() => {
    if (isStageFilter(asked)) return asked
    try {
      const saved = sessionStorage.getItem(FILTER_KEY)
      if (isStageFilter(saved)) return saved
    } catch { /* storage blocked */ }
    return 'all'
  })
  const setFilter = (v: StageFilter) => {
    setState(v)
    try { sessionStorage.setItem(FILTER_KEY, v) } catch { /* it just won't persist */ }
  }
  useEffect(() => {
    if (!asked) return
    if (isStageFilter(asked)) setFilter(asked)
    setParams(p => { p.delete('stage'); return p }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])
  return [filter, setFilter, !!asked] as const
}

export function OrdersPage() {
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const { data, isLoading, isError, refetch } = orderHooks.useList()
  const { data: items = [] } = itemHooks.useList()
  const { data: invoices = [] } = invoiceHooks.useList()
  const del = orderHooks.useDelete()
  const deleteMessage = useOrderDeleteMessage()
  const isMobile = useIsMobile()
  const update = orderHooks.useUpdate()
  const navigate = useNavigate()
  const { standings, ready } = useOrderStandings()
  const [view, setView] = useListView('/orders', ['list', 'board', 'calendar'])
  const [filter, setFilter, linked] = useStageFilter()
  const { kinds, toggle: toggleKind } = useCalendarKinds()
  const { data: deliveries = [] } = deliveryHooks.useList()
  // Columns side by side need the width: a phone has the stages above its
  // list instead.
  const board = view === 'board' && !isMobile
  const calendar = view === 'calendar'
  // Newest first, with each order's value and where its payment stands.
  const all = useMemo(() => [...(data ?? [])].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id.localeCompare(a.id)), [data])
  // This year's, and the earlier ones there's still work on.
  const { rows, years } = useListYear(all, {
    yearOf: o => recordYear(o.date, o.id),
    open: o => !['done', 'cancelled'].includes(standings.get(o.id)?.stage ?? 'new'),
    carriedName: year => t('years.carried.orders', { year }),
    fresh: linked,
  })
  const value = useMemo(() => {
    const m = new Map<string, number>()
    for (const it of items) m.set(it.order_id, (m.get(it.order_id) ?? 0) + it.sub_total)
    return m
  }, [items])
  // What's in each order, in the order it was added.
  const inside = useMemo(() => {
    const m = new Map<string, Item[]>()
    for (const it of [...items].sort((a, b) => a.id - b.id)) {
      const own = m.get(it.order_id)
      if (own) own.push(it)
      else m.set(it.order_id, [it])
    }
    return m
  }, [items])
  const itemText = (r: Order) => itemNames(inside.get(r.id) ?? []).join('\n')
  // The discount its invoices give (the largest, as a DP and its Pelunasan
  // can both carry it): the value shown is what the client is billed, so it
  // matches "Lunas" beside it (Rp 3.400.000 showed for Rp 3.315.000 paid).
  const discount = useMemo(() => {
    const m = new Map<string, number>()
    for (const inv of invoices) if (inv.status !== 'cancelled' && (inv.discount ?? 0) > 0) m.set(inv.order_id, Math.max(m.get(inv.order_id) ?? 0, inv.discount ?? 0))
    return m
  }, [invoices])
  const day = (d: string) => format(new Date(d), 'dd MMM yyyy', { locale: dateLocale })
  const billed = (id: string) => Math.max(0, (value.get(id) ?? 0) - (discount.get(id) ?? 0))

  const payment = (r: Order) => orderPaymentStatus(r.id, invoices, !!r.cancelled_at)
  const paymentBadge = (r: Order) => {
    const st = payment(r)
    return <span className={`badge ${st.className}`}>{st.label}</span>
  }

  const isLate = (id: string) => (standings.get(id)?.daysLeft ?? 0) < 0
  const counts: Record<StageFilter, number> = { all: rows.length, late: 0, new: 0, production: 0, delivering: 0, billing: 0, done: 0, cancelled: 0 }
  for (const r of rows) {
    const s = standings.get(r.id)
    if (!s) continue
    counts[s.stage] += 1
    if ((s.daysLeft ?? 0) < 0) counts.late += 1
  }
  const matches = (r: Order, f: StageFilter) => f === 'all' || (f === 'late' ? isLate(r.id) : standings.get(r.id)?.stage === f)
  // Until the stages are worked out, the list waits rather than showing
  // everything (or nothing) for a moment first. The board has its own columns,
  // and the calendar its days.
  const narrowed = !board && !calendar && filter !== 'all'
  // The calendar goes from month to month by itself, over every year.
  const shown = calendar ? all : narrowed ? rows.filter(r => matches(r, filter)) : rows

  // A phone's row: what's being made, with its stage's colour and sign, and a
  // line of its own once the deadline is near.
  const picture = (r: Order) => {
    const stage = STAGE_LOOK[standings.get(r.id)?.stage ?? 'new']
    return <PictureTile name={mostlyOf(inside.get(r.id) ?? [])} look={stage.look} mark={stage.icon} />
  }
  const nearDeadline = (r: Order) => {
    const left = standings.get(r.id)?.daysLeft
    return r.deadline && left != null && left <= 7
      ? <PhoneTag tint={left < 0 ? 'red' : left <= 3 ? 'gold' : 'plain'} icon={CalendarClock}><DeadlineText deadline={r.deadline} daysLeft={left} compact plain /></PhoneTag> : null
  }

  return (
    <CrudPage<Order>
      title={t('orders.title')}
      phoneHead={<OrdersShortcuts />}
      phoneLead={picture}
      phoneNote={nearDeadline}
      phoneGroup={r => r.date ? format(new Date(r.date), 'MMMM yyyy', { locale: dateLocale }) : t('orders.columns.date')}
      icon={ShoppingBag}
      data={shown}
      years={calendar ? undefined : years}
      // (Which of last year's are unfinished comes from their stages.)
      isLoading={isLoading || ((narrowed || board || calendar || years.options.length > 1) && !ready)}
      isError={isError}
      onRetry={refetch}
      // The order number too: staff look an order up by "015/KMA".
      searchKeys={['id', 'company', 'po_number']}
      // And what's in it: "polo" finds the orders with a polo.
      searchText={itemText}
      contents={{
        column: 'company',
        line: (r, query) => {
          const own = inside.get(r.id)
          return own ? `${t('delivery.list.pcs', { qty: groupDigits(String(own.reduce((n, i) => n + i.amount, 0))) })} · ${itemNames(own, query).join(', ')}` : null
        },
        label: r => t('orderContents.of', { id: r.id }),
        render: r => <OrderContents order={r} items={inside.get(r.id) ?? []} invoices={invoices} billed={billed(r.id)} discount={discount.get(r.id) ?? 0} />,
      }}
      switcher={!all.length ? undefined : isMobile
        ? <ViewSwitch compact views={['list', 'calendar']} value={calendar ? 'calendar' : 'list'} onChange={setView} />
        : <ViewSwitch views={['list', 'board', 'calendar']} value={view} onChange={setView} />}
      subBar={board || calendar || !rows.length ? undefined : <StageBar counts={counts} value={filter} onChange={setFilter} />}
      searchHint={query => {
        if (!narrowed) return null
        const q = query.toLowerCase()
        const hidden = rows.filter(r => !matches(r, filter) && [r.id, r.company, r.po_number, itemText(r)].some(v => String(v ?? '').toLowerCase().includes(q))).length
        return hidden ? { text: t('orderStage.hiddenByFilter', { count: hidden }), action: t('orderStage.showAll'), onAction: () => setFilter('all') } : null
      }}
      emptyFilter={narrowed && rows.length ? { title: t(filter === 'late' ? 'orderStage.noneLate' : 'orderStage.noneInStage'), action: t('orderStage.showAll'), onAction: () => setFilter('all') } : null}
      view={board ? list => (
        <OrderBoard orders={list} standings={standings} value={billed} payment={payment}
          onShowDone={() => { setFilter('done'); setView('list') }} />
      ) : calendar ? list => (
        <ShopCalendar orders={list} standings={standings} kinds={kinds} onToggleKind={toggleKind} undated deliveries={deliveries} invoices={invoices} />
      ) : undefined}
      // An order looked up by number or name is shown as a row: on the
      // calendar it could be in any month, or have no day at all.
      searchAsList={calendar}
      columns={[
        // The number opens the order. Its date sits under it until there's
        // room for a column of its own.
        { header: t('orders.columns.orderId'),  key: 'id', card: 'meta', cardRender: r => <span className="whitespace-nowrap"><span className="id-chip">{r.id}</span>{/* The sign on its picture, in words. */}<span className="sr-only"> · {t(`orderStage.stages.${standings.get(r.id)?.stage ?? 'new'}`)}</span><PresenceDots kind="order" id={r.id} /></span>, render: r => <span className="block">
            {/* Who has it open sits beside the number, or under it where
                that would make the table wider than the screen. */}
            <OpenLink to={`/orders/${encodeURIComponent(r.id)}`} title={t('qOrders.openOrder')}>{r.id}</OpenLink><wbr /><PresenceDots kind="order" id={r.id} />
            {r.date && <span className="until-2xl mt-0.5 text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">{day(r.date)}</span>}
          </span> },
        { header: t('orders.columns.company'),   key: 'company', card: 'title',     edit: { type: 'text', uppercase: true },
          // On a tablet the stage and deadline are a line under the name.
          // The table cell's minimum width is for the desktop column; on a
          // phone card it pushed the name under the amount.
          cardRender: r => r.company ?? '—', render: r => (
          // The client link sits beside the name on desktop, where the Client
          // column is left out to keep the table on screen.
          <span className="block">
            <CompanyCell name={r.company} clientId={isMobile ? null : r.client_id} label={t('orders.viewClientRecord')} className="min-w-[8.5rem] xl:min-w-[10rem] [@media(min-width:1360px)_and_(max-width:1439px)]:!min-w-[8.5rem]" />
            {standings.get(r.id) && <span className="tablet-only text-xs text-slate-500 dark:text-slate-400">
              {t(`orderStage.stages.${standings.get(r.id)!.stage}`)}
              {r.deadline && standings.get(r.id)!.daysLeft != null && <> · <DeadlineText deadline={r.deadline} daysLeft={standings.get(r.id)!.daysLeft} label /></>}
            </span>}
          </span>
        ) },
        { header: t('orders.columns.client'),    key: 'client_id',   secondary: true, mobileOnly: true, render: r => r.client_id ? (
            // An icon, not "View →" on every row: the column was one of the
            // widest in the table for one link.
            <button
              onClick={(e) => { e.stopPropagation(); navigate(`/clients/${r.client_id}`) }}
              className="btn-ghost btn-sm !px-2 text-navy-600 dark:text-navy-300"
              title={t('orders.viewClientRecord')}
              aria-label={t('orders.viewClientRecord')}
            >
              <Building2 size={14} />
            </button>
          ) : <span className="text-slate-500 dark:text-slate-400" title={t('orders.notLinked')}>—</span> },
        { header: t('orders.columns.poNumber'), key: 'po_number',   secondary: true, wideOnly: 'xl', edit: { type: 'text', uppercase: true, value: r => r.po_number ?? '' }, // A long PO is cut short (whole on hover), so it doesn't squeeze the company to four lines.
          render: r => <span className="block max-w-[11rem] truncate font-mono text-xs" title={r.po_number ?? undefined}>{r.po_number ?? '—'}</span> },
        // How far along the work is, then the day it's wanted by (set right
        // here in the table).
        { header: t('orderStage.column'), key: 'stage', card: 'hide', wideOnly: 'lg',
          sortValue: r => { const s = standings.get(r.id)?.stage; return s === 'cancelled' ? 9 : s ? STAGES.indexOf(s) : null },
          render: r => <StageTrack standing={standings.get(r.id)} /> },
        { header: t('orderStage.deadline.column'), key: 'deadline', card: 'hide', wideOnly: 'lg', sortValue: r => r.deadline ? localDay(r.deadline) : null,
          edit: { type: 'date', value: r => r.deadline ? localDay(r.deadline) : '' },
          render: r => r.deadline ? <DeadlineText deadline={r.deadline} daysLeft={standings.get(r.id)?.daysLeft} stacked /> : <span className="text-slate-400 dark:text-slate-500">—</span> },
        { header: t('orders.columns.date'),      key: 'date', card: 'sheet',        wideOnly: '2xl', edit: { type: 'date', value: r => r.date ? localDay(r.date) : '' }, render: r => r.date ? <span className="whitespace-nowrap">{day(r.date)}</span> : '—' },
        { header: t('orders.columns.value'),     key: 'value', card: 'amount', align: 'right', sortValue: r => billed(r.id),
          cardRender: r => value.get(r.id) ? formatRp(billed(r.id)) : <span className="text-sm font-normal text-slate-500 dark:text-slate-400">{t('orders.noItems')}</span>, render: r => <span className="block text-right">
            {value.get(r.id) ? <span className="font-mono tabular-nums whitespace-nowrap">{formatRp(billed(r.id))}</span> : <span className="font-sans font-normal text-slate-500 text-xs dark:text-navy-300">{t('orders.noItems')}</span>}
            {!!discount.get(r.id) && !!value.get(r.id) && <span className="block text-[11px] text-slate-500 whitespace-nowrap dark:text-slate-400">{t('orders.afterDiscount', { amount: formatRp(discount.get(r.id)!) })}</span>}
            {/* The payment badge under the value, until its column fits. */}
            <span className="until-xl mt-1">{paymentBadge(r)}</span>
          </span> },
        { header: t('orders.columns.payment'),   key: 'payment', card: 'badge', wideOnly: 'xl', render: paymentBadge },
      ]}
      formTitle={e => e ? t('orders.formTitleEdit') : t('orders.formTitleNew')}
      renderForm={(editing, onClose) => <OrderForm editing={editing} onClose={onClose} />}
      onDelete={id => del.mutate(id)}
      deleteMessage={r => deleteMessage(r.id)}
      undoDeletes
      rowHref={row => `/orders/${encodeURIComponent(row.id)}`}
      onCellEdit={(row, key, value) => {
        if (key === 'company' && !String(value ?? '').trim()) { toast.error(t('orders.companyRequired')); return }
        if (key === 'date') {
          const d = String(value ?? '').trim()
          if (!d || Number.isNaN(new Date(d).getTime())) { toast.error(t('orders.dateRequired')); return }
          update.mutate({ id: row.id, body: { date: new Date(d).toISOString() } })
          return
        }
        if (key === 'deadline') {
          const d = new Date(String(value ?? ''))
          update.mutate({ id: row.id, body: { deadline: Number.isNaN(d.getTime()) ? null : d.toISOString() } })
          return
        }
        update.mutate({ id: row.id, body: { [key]: value || null } as UpdateOrderRequest })
      }}
    />
  )
}