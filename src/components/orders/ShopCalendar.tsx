import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DayAway } from '@/components/delivery/DeliveryDates'
import { buktiKasHooks, deliveryItemHooks } from '@/hooks'
import { PhoneCalendar } from '@/components/orders/PhoneCalendar'
import { entryLook, KIND_LOOK } from '@/components/orders/stageLook'
import { Initials } from '@/components/ui/Initials'
import { SOLID, TILE_LOOK } from '@/components/ui/tileLook'
import { useDeadline } from '@/hooks/useDeadline'
import { useDeliveryDate } from '@/hooks/useDeliveryDate'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useMarkDelivered } from '@/hooks/useMarkDelivered'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Delivery, Invoice, Order } from '@/types'
import { daysFromToday, todayISODate } from '@/utils/MonthUtils'
import { groupDigits } from '@/utils/NumberFormat'
import { formatRp } from '@/utils/money'
import type { OrderStanding } from '@/utils/orderJourney'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { CALENDAR_KINDS, calendarEntries, dayDate, monthStart, monthWeeks, shiftDay, shiftMonth, undatedOrders, type CalendarEntry, type CalendarKind, type CalendarTone } from '@/utils/shopCalendar'

/** An entry in a day's square: a light tint of its colour, the same one the
 *  phone's calendar has. */
const chipLook = (e: CalendarEntry) => { const { look } = entryLook(e); return look === 'red' ? 'rose' : look }
const WORDS: Record<CalendarTone, string> = {
  normal: 'text-slate-500 dark:text-slate-400',
  close: 'font-medium text-amber-700 dark:text-amber-400',
  late: 'font-medium text-red-600 dark:text-red-400',
  done: 'text-green-700 dark:text-green-400',
  past: 'text-slate-500 dark:text-slate-400',
}
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 dark:focus-visible:outline-gold-400'

/** Entries a day's square shows before "+2 lagi". */
const PER_DAY = 3
/** Orders without a deadline shown before "show all". */
const UNDATED_SHOWN = 5
const DAY_KEY = 'kma-calendar-day'

/** The day picked (today to begin with), kept while the tab is open, so
 *  coming back from an order lands on the same page of the calendar. */
function usePickedDay() {
  const [day, setState] = useState(() => {
    try {
      const saved = sessionStorage.getItem(DAY_KEY)
      if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) return saved
    } catch { /* storage blocked */ }
    return todayISODate()
  })
  const setDay = (d: string) => {
    setState(d)
    try { sessionStorage.setItem(DAY_KEY, d) } catch { /* it just won't persist */ }
  }
  return [day, setDay] as const
}

/** A month of deadlines, deliveries and invoices due, with the picked day
 *  spelled out beside it (a phone draws the same as PhoneCalendar). A deadline or a trip is dragged to another day, or moved with
 *  its own button; orders nobody has given a day yet wait beside it. */
export function ShopCalendar({ orders, deliveries, invoices, standings, kinds, onToggleKind, undated = false }: {
  orders: Order[]
  deliveries: Delivery[]
  invoices: Invoice[]
  standings: Map<string, OrderStanding>
  kinds: CalendarKind[]
  /** Given, its kinds can be ticked on and off. */
  onToggleKind?: (k: CalendarKind) => void
  /** List the running orders with no deadline (they're on no day here). */
  undated?: boolean
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const isMobile = useIsMobile()
  const [day, setDay] = usePickedDay()
  /** The entry clicked in the grid, marked in the day's list. */
  const [picked, setPicked] = useState<string | null>(null)
  const [drag, setDrag] = useState<CalendarEntry | Order | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const listRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const byKey = useRef(false)

  const deadline = useDeadline()
  const trip = useDeliveryDate()
  const delivered = useMarkDelivered()
  const standingOf = useStanding()

  const all = useMemo(() => calendarEntries({ orders, deliveries, invoices, standings }), [orders, deliveries, invoices, standings])
  const on = (d: string) => (all.get(d) ?? []).filter(e => kinds.includes(e.kind))
  const waiting = useMemo(() => (undated ? undatedOrders(orders, standings) : []), [undated, orders, standings])

  const today = todayISODate()
  const month = day.slice(0, 7)
  const weeks = monthWeeks(day)
  const say = (d: string, pattern: string) => format(dayDate(d), pattern, { locale })

  const pick = (d: string, entry: string | null = null) => { setDay(d); setPicked(entry) }
  // Another month opens on today, or on its first day with something on it.
  const turn = (by: number) => {
    const first = monthStart(shiftMonth(monthStart(day), by))
    const to = first.slice(0, 7)
    if (to === today.slice(0, 7)) { pick(today); return }
    const busy = [...all.keys()].filter(d => d.startsWith(to) && on(d).length).sort()[0]
    pick(busy ?? first)
  }

  // Arrow keys move the pick; focus follows it, across months too.
  useEffect(() => {
    if (!byKey.current) return
    byKey.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus()
  }, [day])
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const weekday = (dayDate(day).getDay() + 6) % 7
    const moves: Record<string, () => string> = {
      ArrowLeft: () => shiftDay(day, -1), ArrowRight: () => shiftDay(day, 1), ArrowUp: () => shiftDay(day, -7), ArrowDown: () => shiftDay(day, 7),
      Home: () => shiftDay(day, -weekday), End: () => shiftDay(day, 6 - weekday),
      PageUp: () => shiftMonth(day, -1), PageDown: () => shiftMonth(day, 1),
    }
    const to = moves[e.key]?.()
    if (!to) return
    e.preventDefault()
    if (to === day) return
    byKey.current = true
    pick(to)
  }
  // An entry clicked in the grid is shown in the list, even when the list is
  // under a tall grid.
  useEffect(() => {
    if (picked) listRef.current?.querySelector(`[data-entry="${CSS.escape(picked)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [picked, day])

  // Only what moves with a word from KMA: an invoice's due date is on a paper
  // the client already has.
  const canDrag = (e: CalendarEntry) => !isMobile && (e.kind === 'delivery' || (e.kind === 'deadline' && !e.order!.delivered_at))
  const dragProps = (what: CalendarEntry | Order, key: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => { e.dataTransfer.effectAllowed = 'move' as const; e.dataTransfer.setData('text/plain', key); setDrag(what) },
    onDragEnd: () => { setDrag(null); setOver(null) },
  })
  const drop = (d: string) => {
    const what = drag
    setDrag(null); setOver(null)
    if (!what) return
    // The day it landed on opens, unless that would turn the page (a day of
    // the next month at the foot of this one) in the middle of sorting them.
    const show = (key: string) => { if (d.slice(0, 7) === month) pick(d, key) }
    if (!('kind' in what)) { deadline.move(what, d); show(`deadline:${what.id}`); return }
    if (what.day === d) return
    // A trip's papers carry its date, so moving it asks first (what comes
    // along, whether it's past the deadline, that it needs printing again).
    if (what.kind === 'delivery') { trip.ask(what.deliveries[0], d); return }
    deadline.move(what.order!, d)
    show(what.key)
  }

  const chosen = on(day)
  const upcoming = chosen.length ? null : [...all.keys()].filter(d => d > day && on(d).length).sort()[0] ?? null

  /** What's done to an entry from here: it arrived, or its day moves. */
  const canMove = (e: CalendarEntry) => (e.kind === 'delivery' ? () => trip.ask(e.deliveries[0]) : e.kind === 'deadline' && !e.order!.delivered_at ? () => deadline.ask(e.order) : null)
  const canArrive = (e: CalendarEntry) => (e.kind === 'delivery' && e.deliveries[0].type === 'DO' && e.order && !e.order.delivered_at && day <= today ? () => delivered.ask(e.order) : null)

  if (isMobile) {
    return (<>
      <PhoneCalendar day={day} today={today} weeks={weeks} gridRef={gridRef} onKeyDown={onKeyDown} say={say} on={on} pick={pick} turn={turn}
        kinds={kinds} onToggleKind={onToggleKind} upcoming={upcoming} days={[...all.keys()]} waiting={waiting} invoices={invoices} standings={standings}
        standingOf={standingOf} hrefOf={hrefOf} recordId={recordId} onSet={deadline.ask}
        actionOf={e => {
          const arrive = canArrive(e), run = arrive ?? canMove(e)
          return run && { label: t(arrive ? 'calendar.arrived' : 'calendar.move'), run }
        }} />
      {deadline.dialog}
      {trip.dialog}
      {delivered.dialog}
    </>)
  }

  return (
    <div className="fade-up grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
      <section className="card overflow-hidden" aria-labelledby="calendar-month">
        <div className="flex flex-wrap items-center gap-1 px-4 pb-2 pt-4">
          <button type="button" className="btn-ghost btn-sm !px-2" onClick={() => turn(-1)} title={t('calendar.previous')} aria-label={t('calendar.previous')}><ChevronLeft size={16} aria-hidden /></button>
          <h3 id="calendar-month" aria-live="polite" className="section-title min-w-[9rem] text-center">{say(day, 'MMMM yyyy')}</h3>
          <button type="button" className="btn-ghost btn-sm !px-2" onClick={() => turn(1)} title={t('calendar.next')} aria-label={t('calendar.next')}><ChevronRight size={16} aria-hidden /></button>
          {onToggleKind && <div className="order-last w-full px-2 pb-1 pt-1.5 xl:order-none xl:w-auto xl:pb-0 xl:pl-4 xl:pt-0"><CalendarKinds kinds={kinds} onToggle={onToggleKind} /></div>}
          <button type="button" className="btn-secondary btn-sm ml-auto shrink-0 whitespace-nowrap" disabled={day === today} onClick={() => pick(today)}>{t('calendar.today')}</button>
        </div>
        <div ref={gridRef} role="grid" aria-labelledby="calendar-month" onKeyDown={onKeyDown} className="space-y-1.5 px-3 pb-4 lg:px-4">
          <div role="row" className="grid grid-cols-7 gap-1.5">
            {weeks[0].map(d => (
              <div key={d} role="columnheader" aria-label={say(d, 'EEEE')} className="px-2 pt-1 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">{say(d, 'EEEEEE')}</div>
            ))}
          </div>
          {weeks.map(week => (
            <div key={week[0]} role="row" className="grid grid-cols-7 gap-1.5">
              {week.map(d => {
                const list = on(d)
                const outside = d.slice(0, 7) !== month
                const current = d === day
                const shown = list.length > PER_DAY ? list.slice(0, PER_DAY - 1) : list
                return (
                  <div key={d} role="gridcell" aria-selected={current}
                    onDragOver={e => { if (!drag) return; e.preventDefault(); if (over !== d) setOver(d) }}
                    onDrop={e => { e.preventDefault(); drop(d) }}
                    className={`relative min-h-[6.75rem] min-w-0 rounded-2xl ${
                      over === d ? 'bg-[#dbe1f6] dark:bg-navy-500/40' : current ? 'bg-[#edf0fa] dark:bg-white/10' : outside ? '' : 'bg-[#f6f8fc] dark:bg-white/[0.04]'}`}>
                    {/* The whole square is the button; its entries sit on top
                        for the mouse only, since the day's list has them all. */}
                    <button type="button" data-day={d} tabIndex={current ? 0 : -1} onClick={() => pick(d)}
                      aria-current={d === today ? 'date' : undefined}
                      aria-label={`${say(d, 'EEEE, d MMMM yyyy')}${list.length ? `, ${t('calendar.count', { count: list.length })}` : ''}`}
                      className={`absolute inset-0 flex w-full flex-col items-start gap-1 rounded-2xl px-1.5 pt-1.5 transition-colors focus-visible:-outline-offset-2 ${FOCUS} ${current ? 'ring-2 ring-inset ring-navy-500 dark:ring-navy-300' : 'hover:bg-navy-500/10'}`}>
                      <span className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1 text-xs tabular-nums ${
                        d === today ? 'bg-navy-900 font-semibold text-white dark:bg-slate-100 dark:text-navy-950' : outside ? 'text-slate-500 dark:text-slate-400' : 'font-medium text-navy-900 dark:text-slate-200'}`}>{Number(d.slice(8))}</span>
                    </button>
                    {list.length > 0 && (
                      <ul aria-hidden className="pointer-events-none relative mt-8 space-y-0.5 px-1 pb-1.5">
                        {shown.map(e => (
                          <li key={e.key}>
                            <Chip entry={e} active={picked === e.key && current} onClick={() => pick(d, e.key)} drag={canDrag(e) ? dragProps(e, e.key) : null} />
                          </li>
                        ))}
                        {shown.length < list.length && <li className="px-1.5 text-xs leading-[1.125rem] text-slate-600 dark:text-slate-300">{t('calendar.more', { count: list.length - shown.length })}</li>}
                      </ul>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </section>

      <div className="min-w-0 space-y-4">
        <section ref={listRef} className="card p-5" aria-labelledby="calendar-day">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 id="calendar-day" className="section-title">{say(day, 'EEEE, d MMMM')}</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400"><DayAway days={daysFromToday(day)} /></span>
          </div>
          {chosen.length ? (
            <ul className="mt-2 space-y-1">
              {chosen.map(e => (
                <DayEntry key={e.key} entry={e} invoices={invoices} standing={e.order ? standings.get(e.order.id) : undefined} active={picked === e.key}
                  words={standingOf(e)} onMove={canMove(e)} onDelivered={canArrive(e)} />
              ))}
            </ul>
          ) : (
            <p className="pt-1.5 text-sm text-slate-600 dark:text-slate-300">
              {t('calendar.nothing')}
              {upcoming && <> <button type="button" className={`tap rounded font-medium text-navy-600 hover:underline dark:text-navy-200 ${FOCUS}`} onClick={() => pick(upcoming)}>{t('calendar.nextOne', { date: say(upcoming, 'd MMMM') })}</button></>}
            </p>
          )}
        </section>
        {waiting.length > 0 && <Undated orders={waiting} onSet={deadline.ask} drag={o => dragProps(o, o.id)} />}
      </div>
      {deadline.dialog}
      {trip.dialog}
      {delivered.dialog}
    </div>
  )
}

type DragProps = { draggable: boolean; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void }

/** One entry in a day's square. */
function Chip({ entry, active, onClick, drag }: { entry: CalendarEntry; active: boolean; onClick: () => void; drag: DragProps | null }) {
  const { t } = useTranslation()
  const Icon = entryLook(entry).icon
  return (
    <div onClick={onClick} {...drag} title={`${t(`calendar.kinds.${entry.kind}`)}: ${entry.title} · ${recordId(entry)}`}
      className={`pointer-events-auto flex items-center gap-1 rounded-md px-1.5 text-xs font-medium leading-5 ${drag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${TILE_LOOK[chipLook(entry)].tile} ${active ? 'ring-2 ring-navy-500 dark:ring-navy-300' : 'hover:brightness-95 dark:hover:brightness-125'}`}>
      <Icon size={11} className="shrink-0" />
      <span className="truncate">{entry.title}</span>
    </div>
  )
}

const recordId = (e: CalendarEntry) => e.invoice?.id ?? e.deliveries[0]?.id ?? e.order?.id ?? ''

/** Where an entry leads. */
const hrefOf = ({ kind, order, deliveries, invoice }: CalendarEntry) =>
  kind === 'deadline' ? `/orders/${encodeURIComponent(order!.id)}` : kind === 'delivery' ? `/delivery/${encodeURIComponent(deliveries[0].id)}` : `/invoice/${encodeURIComponent(invoice!.id)}`

/** How an entry stands, where the day alone doesn't say: arrived, late, not
 *  marked. */
const useStanding = () => {
  const { t } = useTranslation()
  const locale = useDateLocale()
  return ({ kind, tone, order, day }: CalendarEntry): string | null => {
    if (tone === 'done') return order?.delivered_at ? t('delivered.on', { date: format(new Date(order.delivered_at), 'd MMM', { locale }) }) : null
    if (kind === 'delivery') return tone === 'close' ? t('deliveryDate.notMarked') : null
    return tone === 'late' ? t(kind === 'due' ? 'calendar.dueLate' : 'orderStage.deadline.late', { count: -daysFromToday(day) }) : null
  }
}

/** One entry of the picked day in full: what it is, how it stands, and what
 *  can be done about it. */
function DayEntry({ entry, invoices, standing, words, active, onMove, onDelivered }: {
  entry: CalendarEntry
  invoices: Invoice[]
  standing: OrderStanding | undefined
  words: string | null
  active: boolean
  onMove: (() => void) | null
  onDelivered: (() => void) | null
}) {
  const { t } = useTranslation()
  const { data: lines = [] } = deliveryItemHooks.useList()
  const { data: received = [] } = buktiKasHooks.useList()
  const { kind, tone, order, deliveries, invoice } = entry
  const { look, icon: Icon } = entryLook(entry)
  const pcs = (n: number) => (n ? t('delivery.list.pcs', { qty: groupDigits(String(n)) }) : null)
  const link = (to: string, id: string) => <Link key={id} to={to} className={`id-chip -my-1 inline-block rounded py-1 hover:underline ${FOCUS}`}>{id}</Link>
  const orderLink = (id: string) => link(`/orders/${encodeURIComponent(id)}`, id)

  const facts: React.ReactNode[] = kind === 'deadline'
    ? [orderLink(order!.id), pcs(standing?.ordered ?? 0), standing && t(`orderStage.stages.${standing.stage}`)]
    : kind === 'delivery'
    ? [...deliveries.map(d => link(`/delivery/${encodeURIComponent(d.id)}`, d.id)), pcs(lines.filter(l => l.delivery_id === deliveries[0].id && deliveries[0].type === 'DO').reduce((n, l) => n + l.amount, 0))]
    : [link(`/invoice/${encodeURIComponent(invoice!.id)}`, invoice!.id), <span key="owed" className="font-mono tabular-nums">{formatRp(stillOwed(invoice!, invoices, paidByLines(received)))}</span>]

  return (
    <li data-entry={entry.key} className={`-mx-2 flex gap-3 rounded-2xl p-2 ${active ? 'bg-[#f4f6fb] dark:bg-white/5' : ''}`}>
      <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${SOLID[look]}`}><Icon size={16} strokeWidth={2.25} /></span>
      <div className="min-w-0 flex-1 text-xs text-slate-600 dark:text-slate-300">
        <Link to={hrefOf(entry)} className={`-my-1 block rounded py-1 text-sm font-semibold leading-snug text-navy-900 [overflow-wrap:anywhere] hover:underline dark:text-slate-50 ${FOCUS}`}>{entry.title}</Link>
        <p className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
          <span>{t(`calendar.kinds.${kind}`)}</span>
          {facts.filter(Boolean).map((f, i) => <span key={i} className="whitespace-nowrap">{f}</span>)}
        </p>
        {words && <p className={`mt-0.5 ${WORDS[tone]}`}>{words}</p>}
        {(onMove || onDelivered) && (
          <div className="-ml-2 mt-0.5 flex flex-wrap gap-1">
            {onDelivered && <button type="button" className="btn-ghost btn-sm !px-2 !py-1 !text-navy-700 dark:!text-navy-200" onClick={onDelivered}>{t('delivered.mark')}</button>}
            {onMove && <button type="button" className="btn-ghost btn-sm !px-2 !py-1 !text-navy-700 dark:!text-navy-200" onClick={onMove}>{t(kind === 'deadline' ? 'calendar.moveDeadline' : 'deliveryDate.change')}</button>}
          </div>
        )}
      </div>
    </li>
  )
}

/** Running orders with no deadline: on no day of the calendar, so said here,
 *  to be given one by dragging or with the button. */
function Undated({ orders, onSet, drag }: { orders: Order[]; onSet: (o: Order) => void; drag: ((o: Order) => DragProps) | null }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const shown = open ? orders : orders.slice(0, UNDATED_SHOWN)
  return (
    <section className="card p-5" aria-labelledby="calendar-undated">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="calendar-undated" className="section-title">{t('calendar.undated')}</h3>
        <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{orders.length}</span>
      </div>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t(drag ? 'calendar.undatedDrag' : 'calendar.undatedHint')}</p>
      <ul className="mt-2">
        {shown.map(o => (
          <li key={o.id} {...drag?.(o)} className={`flex items-center gap-2.5 py-1.5 ${drag ? 'cursor-grab active:cursor-grabbing' : ''}`}>
            <Initials name={o.company || '—'} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-navy-900 dark:text-slate-100" title={o.company ?? undefined}>{o.company || '—'}</p>
              <Link to={`/orders/${encodeURIComponent(o.id)}`} draggable={false} className={`id-chip -mb-1 inline-block rounded py-1 hover:underline ${FOCUS}`}>{o.id}</Link>
            </div>
            <button type="button" className="btn-secondary btn-sm shrink-0" aria-label={t('calendar.setFor', { id: o.id })} onClick={() => onSet(o)}>{t('calendar.set')}</button>
          </li>
        ))}
      </ul>
      {orders.length > UNDATED_SHOWN && (
        <button type="button" aria-expanded={open} className={`tap mt-1 rounded text-xs font-medium text-navy-600 hover:underline dark:text-navy-200 ${FOCUS}`} onClick={() => setOpen(v => !v)}>
          {open ? t('calendar.fewer') : t('calendar.allUndated', { count: orders.length })}
        </button>
      )}
    </section>
  )
}

/** The calendar's legend, which is also what's on it: untick a kind to leave
 *  it out. */
function CalendarKinds({ kinds, onToggle }: { kinds: CalendarKind[]; onToggle: (k: CalendarKind) => void }) {
  const { t } = useTranslation()
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
      <legend className="sr-only">{t('calendar.show')}</legend>
      {CALENDAR_KINDS.map(k => {
        const { icon: Icon, look } = KIND_LOOK[k]
        return (
          <label key={k} className="tap inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={kinds.includes(k)} onChange={() => onToggle(k)} />
            <span aria-hidden className={`grid h-5 w-5 place-items-center rounded-full ${SOLID[look]}`}><Icon size={11} strokeWidth={2.5} /></span>
            {t(`calendar.kinds.${k}`)}
          </label>
        )
      })}
    </fieldset>
  )
}
