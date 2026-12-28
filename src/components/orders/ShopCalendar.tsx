import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { Check, ChevronLeft, ChevronRight, FileText, Flag, Truck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DayAway } from '@/components/delivery/DeliveryDates'
import { buktiKasHooks, deliveryItemHooks } from '@/hooks'
import { PhoneFold, PhoneList, PhoneRow, PhoneSection } from '@/components/ui/phone'
import { useDeadline } from '@/hooks/useDeadline'
import { useDeliveryDate } from '@/hooks/useDeliveryDate'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useMarkDelivered } from '@/hooks/useMarkDelivered'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Delivery, Invoice, Order } from '@/types'
import { daysFromToday, todayISODate } from '@/utils/MonthUtils'
import { groupDigits } from '@/utils/NumberFormat'
import { niceName } from '@/utils/niceName'
import { formatRp } from '@/utils/money'
import type { OrderStanding } from '@/utils/orderJourney'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { CALENDAR_KINDS, calendarEntries, dayDate, monthStart, monthWeeks, shiftDay, shiftMonth, undatedOrders, type CalendarEntry, type CalendarKind, type CalendarTone } from '@/utils/shopCalendar'

const ICON: Record<CalendarKind, LucideIcon> = { deadline: Flag, delivery: Truck, due: FileText }

/** A deadline is filled, a trip outlined, an invoice bare: the three can be
 *  told apart without their colour, which is kept for what needs someone. */
const SHAPE: Record<CalendarKind, string> = {
  deadline: 'bg-navy-50 dark:bg-white/10',
  delivery: 'border-slate-200 dark:border-navy-600',
  due: '',
}
const CHIP: Record<CalendarTone, string> = {
  normal: 'text-navy-800 dark:text-slate-100',
  close: '!bg-amber-50 !border-transparent text-amber-800 dark:!bg-amber-500/15 dark:text-amber-300',
  late: '!bg-red-50 !border-transparent text-red-700 dark:!bg-red-500/15 dark:text-red-300',
  done: '!bg-transparent !border-transparent text-slate-500 dark:text-slate-400',
  past: '!bg-transparent !border-transparent text-slate-500 dark:text-slate-400',
}
const DOT: Record<CalendarTone, string> = {
  normal: 'bg-navy-600 dark:bg-navy-300',
  close: 'bg-amber-500 dark:bg-amber-400',
  late: 'bg-red-600 dark:bg-red-400',
  done: 'bg-slate-300 dark:bg-navy-600',
  past: 'bg-slate-300 dark:bg-navy-600',
}
const WORDS: Record<CalendarTone, string> = {
  normal: 'text-slate-500 dark:text-slate-400',
  close: 'font-medium text-amber-700 dark:text-amber-400',
  late: 'font-medium text-red-600 dark:text-red-400',
  done: 'text-green-700 dark:text-green-400',
  past: 'text-slate-500 dark:text-slate-400',
}
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 dark:focus-visible:outline-gold-400'

/** Entries (on a phone, dots) a day's square shows before "+2 lagi". */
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
 *  spelled out beside it (under it on a phone, where a day has room for dots
 *  only). A deadline or a trip is dragged to another day, or moved with
 *  its own button; orders nobody has given a day yet wait beside it. */
export function ShopCalendar({ orders, deliveries, invoices, standings, kinds, onToggleKind, undated = false }: {
  orders: Order[]
  deliveries: Delivery[]
  invoices: Invoice[]
  standings: Map<string, OrderStanding>
  kinds: CalendarKind[]
  /** Given, its kinds can be ticked on and off: beside the month, or under
   *  the squares on a phone. */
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

  // A phone: the days alone, with no lines between them, then the picked
  // day's entries as the rows every list has. A tap opens the record; the one
  // thing done from here (it arrived, or its day moved) is at the row's right.
  if (isMobile) {
    return (
      <div className="fade-up">
        <section aria-labelledby="calendar-month">
          <div className="flex items-center">
            <h3 id="calendar-month" aria-live="polite" className="section-title min-w-0 flex-1 truncate">{say(day, 'MMMM yyyy')}</h3>
            {day !== today && <button type="button" className="text-btn px-2" onClick={() => pick(today)}>{t('calendar.today')}</button>}
            <button type="button" className="bar-btn" onClick={() => turn(-1)} aria-label={t('calendar.previous')}><ChevronLeft size={22} aria-hidden /></button>
            <button type="button" className="bar-btn -mr-2.5" onClick={() => turn(1)} aria-label={t('calendar.next')}><ChevronRight size={22} aria-hidden /></button>
          </div>
          <div ref={gridRef} role="grid" aria-labelledby="calendar-month" onKeyDown={onKeyDown} className="-mx-2">
            <div role="row" className="grid grid-cols-7">
              {weeks[0].map(d => <div key={d} role="columnheader" aria-label={say(d, 'EEEE')} className="pb-0.5 pt-1 text-center text-xs text-slate-500 dark:text-slate-400">{say(d, 'EEEEEE')}</div>)}
            </div>
            {weeks.map(week => (
              <div key={week[0]} role="row" className="grid grid-cols-7">
                {week.map(d => {
                  const list = on(d)
                  const current = d === day
                  return (
                    <div key={d} role="gridcell" aria-selected={current}>
                      <button type="button" data-day={d} tabIndex={current ? 0 : -1} onClick={() => pick(d)} aria-current={d === today ? 'date' : undefined}
                        aria-label={`${say(d, 'EEEE, d MMMM yyyy')}${list.length ? `, ${t('calendar.count', { count: list.length })}` : ''}`}
                        className="group flex min-h-[2.875rem] w-full flex-col items-center gap-0.5 pt-0.5 outline-none short:min-h-[2.75rem]">
                        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[0.9375rem] tabular-nums group-focus-visible:ring-2 group-focus-visible:ring-navy-400 ${
                          current ? 'bg-navy-900 font-semibold text-white dark:bg-slate-100 dark:text-navy-950'
                          : d === today ? 'font-semibold text-navy-900 ring-[1.5px] ring-inset ring-navy-300 dark:text-slate-50 dark:ring-navy-500'
                          : d.slice(0, 7) !== month ? 'text-slate-500 dark:text-slate-400' : 'text-navy-900 dark:text-slate-200'}`}>{Number(d.slice(8))}</span>
                        <span className="flex h-1.5 gap-0.5" aria-hidden>{list.slice(0, PER_DAY).map(e => <span key={e.key} className={`h-1.5 w-1.5 rounded-full ${DOT[e.tone]}`} />)}</span>
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          {onToggleKind && <CalendarKinds compact kinds={kinds} onToggle={onToggleKind} />}
        </section>

        <PhoneSection className="!pt-3" title={say(day, 'EEEE, d MMMM')} aside={<span className="shrink-0 text-sm text-slate-500 dark:text-slate-400"><DayAway days={daysFromToday(day)} /></span>}>
          {chosen.length ? (
            <PhoneList>
              {chosen.map(e => (
                <DayRow key={e.key} entry={e} invoices={invoices} standing={e.order ? standings.get(e.order.id) : undefined}
                  onMove={e.kind === 'delivery' ? () => trip.ask(e.deliveries[0]) : e.kind === 'deadline' && !e.order!.delivered_at ? () => deadline.ask(e.order) : null}
                  onDelivered={e.kind === 'delivery' && e.deliveries[0].type === 'DO' && e.order && !e.order.delivered_at && day <= today ? () => delivered.ask(e.order) : null} />
              ))}
            </PhoneList>
          ) : (
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-slate-500 dark:text-slate-400">
              {t('calendar.nothing')}
              {upcoming && <button type="button" className="text-btn" onClick={() => pick(upcoming)}>{t('calendar.nextOne', { date: say(upcoming, 'd MMMM') })}</button>}
            </p>
          )}
        </PhoneSection>

        {waiting.length > 0 && (
          <div className="mt-4">
            <PhoneFold title={t('calendar.undated')} summary={waiting.length}>
              <PhoneList>
                {waiting.map(o => <PhoneRow key={o.id} name={niceName(o.company) || '—'} meta={o.id} badge={<span className="text-navy-600 dark:text-navy-200">{t('calendar.set')}</span>} onClick={() => deadline.ask(o)} opens="dialog" />)}
              </PhoneList>
            </PhoneFold>
          </div>
        )}
        {deadline.dialog}
        {trip.dialog}
        {delivered.dialog}
      </div>
    )
  }

  return (
    <div className="fade-up grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
      <section className="card overflow-hidden" aria-labelledby="calendar-month">
        <div className="flex flex-wrap items-center gap-1 p-2 px-3">
          <button type="button" className="btn-ghost btn-sm !px-2" onClick={() => turn(-1)} title={t('calendar.previous')} aria-label={t('calendar.previous')}><ChevronLeft size={16} aria-hidden /></button>
          <h3 id="calendar-month" aria-live="polite" className="min-w-[8.5rem] text-center text-sm font-semibold text-navy-900 dark:text-slate-50">{say(day, 'MMMM yyyy')}</h3>
          <button type="button" className="btn-ghost btn-sm !px-2" onClick={() => turn(1)} title={t('calendar.next')} aria-label={t('calendar.next')}><ChevronRight size={16} aria-hidden /></button>
          {onToggleKind && <div className="order-last w-full px-2 pb-1 pt-1.5 xl:order-none xl:w-auto xl:pb-0 xl:pl-4 xl:pt-0"><CalendarKinds kinds={kinds} onToggle={onToggleKind} /></div>}
          <button type="button" className="btn-secondary btn-sm ml-auto shrink-0 whitespace-nowrap" disabled={day === today} onClick={() => pick(today)}>{t('calendar.today')}</button>
        </div>
        <div ref={gridRef} role="grid" aria-labelledby="calendar-month" onKeyDown={onKeyDown} className="border-t border-slate-200/80 dark:border-navy-800">
          <div role="row" className="grid grid-cols-7">
            {weeks[0].map(d => (
              <div key={d} role="columnheader" aria-label={say(d, 'EEEE')} className="px-2 py-1.5 text-left text-xs font-medium text-slate-500 dark:text-slate-400">{say(d, 'EEEEEE')}</div>
            ))}
          </div>
          {weeks.map(week => (
            <div key={week[0]} role="row" className="grid grid-cols-7 border-t border-slate-100 dark:border-navy-800">
              {week.map(d => {
                const list = on(d)
                const outside = d.slice(0, 7) !== month
                const current = d === day
                const shown = list.length > PER_DAY ? list.slice(0, PER_DAY - 1) : list
                return (
                  <div key={d} role="gridcell" aria-selected={current}
                    onDragOver={e => { if (!drag) return; e.preventDefault(); if (over !== d) setOver(d) }}
                    onDrop={e => { e.preventDefault(); drop(d) }}
                    className={`relative min-h-[6.75rem] min-w-0 border-l border-slate-100 first:border-l-0 dark:border-navy-800 ${
                      over === d ? 'bg-navy-50 dark:bg-white/10' : current ? 'bg-navy-50/50 dark:bg-white/[0.06]' : outside ? 'bg-slate-50/70 dark:bg-navy-950/40' : ''}`}>
                    {/* The whole square is the button; its entries sit on top
                        for the mouse only, since the day's list has them all. */}
                    <button type="button" data-day={d} tabIndex={current ? 0 : -1} onClick={() => pick(d)}
                      aria-current={d === today ? 'date' : undefined}
                      aria-label={`${say(d, 'EEEE, d MMMM yyyy')}${list.length ? `, ${t('calendar.count', { count: list.length })}` : ''}`}
                      className={`absolute inset-0 flex w-full flex-col items-start gap-1 px-1.5 pt-1.5 focus-visible:-outline-offset-2 ${FOCUS} ${current ? 'ring-[1.5px] ring-inset ring-navy-500 dark:ring-navy-300' : 'hover:bg-slate-500/5'}`}>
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
                        {shown.length < list.length && <li className="px-1.5 text-xs leading-[1.125rem] text-slate-500 dark:text-slate-400">{t('calendar.more', { count: list.length - shown.length })}</li>}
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
        <section ref={listRef} className="card px-4 py-3" aria-labelledby="calendar-day">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 id="calendar-day" className="text-sm font-semibold text-navy-900 dark:text-slate-50">{say(day, 'EEEE, d MMMM')}</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400"><DayAway days={daysFromToday(day)} /></span>
          </div>
          {chosen.length ? (
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-navy-800">
              {chosen.map(e => (
                <DayEntry key={e.key} entry={e} invoices={invoices} standing={e.order ? standings.get(e.order.id) : undefined} active={picked === e.key}
                  onMove={e.kind === 'delivery' ? () => trip.ask(e.deliveries[0]) : e.kind === 'deadline' && !e.order!.delivered_at ? () => deadline.ask(e.order) : null}
                  onDelivered={e.kind === 'delivery' && e.deliveries[0].type === 'DO' && e.order && !e.order.delivered_at && day <= today ? () => delivered.ask(e.order) : null} />
              ))}
            </ul>
          ) : (
            <p className="pb-1 pt-1.5 text-sm text-slate-500 dark:text-slate-400">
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
  const Icon = entry.tone === 'done' ? Check : ICON[entry.kind]
  return (
    <div onClick={onClick} {...drag} title={`${t(`calendar.kinds.${entry.kind}`)}: ${entry.title} · ${recordId(entry)}`}
      className={`pointer-events-auto flex items-center gap-1 rounded border border-transparent px-1 text-xs font-medium leading-[1.125rem] ${drag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${SHAPE[entry.kind]} ${CHIP[entry.tone]} ${active ? 'ring-1 ring-navy-500 dark:ring-navy-300' : 'hover:brightness-95 dark:hover:brightness-125'}`}>
      <Icon size={11} className="shrink-0" />
      <span className="truncate">{entry.title}</span>
    </div>
  )
}

const recordId = (e: CalendarEntry) => e.invoice?.id ?? e.deliveries[0]?.id ?? e.order?.id ?? ''

/** Where an entry leads. */
const hrefOf = ({ kind, order, deliveries, invoice }: CalendarEntry) =>
  kind === 'deadline' ? `/orders/${encodeURIComponent(order!.id)}` : kind === 'delivery' ? `/delivery/${encodeURIComponent(deliveries[0].id)}` : `/invoice/${encodeURIComponent(invoice!.id)}`

/** How it stands, where the day alone doesn't say: arrived, late, not marked. */
function useStanding({ kind, tone, order, day }: CalendarEntry) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  if (tone === 'done') return order?.delivered_at ? t('delivered.on', { date: format(new Date(order.delivered_at), 'd MMM', { locale }) }) : null
  if (kind === 'delivery') return tone === 'close' ? t('deliveryDate.notMarked') : null
  return tone === 'late' ? t(kind === 'due' ? 'calendar.dueLate' : 'orderStage.deadline.late', { count: -daysFromToday(day) }) : null
}

/** The same on a phone: a list's row, with the one thing done from here. */
function DayRow({ entry, invoices, standing, onMove, onDelivered }: {
  entry: CalendarEntry
  invoices: Invoice[]
  standing: OrderStanding | undefined
  onMove: (() => void) | null
  onDelivered: (() => void) | null
}) {
  const { t } = useTranslation()
  const { data: received = [] } = buktiKasHooks.useList()
  const { kind, tone, invoice } = entry
  const words = useStanding(entry)
  const act = onDelivered ?? onMove
  return (
    <PhoneRow to={hrefOf(entry)} name={niceName(entry.title)}
      amount={kind === 'due' ? formatRp(stillOwed(invoice!, invoices, paidByLines(received))) : kind === 'deadline' && standing?.ordered ? t('delivery.list.pcs', { qty: groupDigits(String(standing.ordered)) }) : null}
      meta={<>{t(`calendar.short.${kind}`)} · {recordId(entry)}{act && words && <> · <span className={tone === 'done' ? '' : WORDS[tone]}>{words}</span></>}</>}
      badge={!act ? words && <span className={tone === 'done' ? '' : WORDS[tone]}>{words}</span> : <button type="button" className="text-btn relative z-[1] -my-3" onClick={act}>{onDelivered ? t('calendar.arrived') : t('calendar.move')}</button>} />
  )
}

/** One entry of the picked day in full: what it is, how it stands, and what
 *  can be done about it. */
function DayEntry({ entry, invoices, standing, active, onMove, onDelivered }: {
  entry: CalendarEntry
  invoices: Invoice[]
  standing: OrderStanding | undefined
  active: boolean
  onMove: (() => void) | null
  onDelivered: (() => void) | null
}) {
  const { t } = useTranslation()
  const { data: lines = [] } = deliveryItemHooks.useList()
  const { data: received = [] } = buktiKasHooks.useList()
  const { kind, tone, order, deliveries, invoice } = entry
  const Icon = tone === 'done' ? Check : ICON[kind]
  const pcs = (n: number) => (n ? t('delivery.list.pcs', { qty: groupDigits(String(n)) }) : null)
  const link = (to: string, id: string) => <Link key={id} to={to} className={`id-chip -my-1 inline-block rounded py-1 hover:underline ${FOCUS}`}>{id}</Link>
  const orderLink = (id: string) => link(`/orders/${encodeURIComponent(id)}`, id)

  const facts: React.ReactNode[] = kind === 'deadline'
    ? [orderLink(order!.id), pcs(standing?.ordered ?? 0), standing && t(`orderStage.stages.${standing.stage}`)]
    : kind === 'delivery'
    ? [...deliveries.map(d => link(`/delivery/${encodeURIComponent(d.id)}`, d.id)), pcs(lines.filter(l => l.delivery_id === deliveries[0].id && deliveries[0].type === 'DO').reduce((n, l) => n + l.amount, 0))]
    : [link(`/invoice/${encodeURIComponent(invoice!.id)}`, invoice!.id), <span key="owed" className="font-mono tabular-nums">{formatRp(stillOwed(invoice!, invoices, paidByLines(received)))}</span>]

  const words = useStanding(entry)

  return (
    <li data-entry={entry.key} className={`-mx-2 flex gap-2.5 rounded-lg px-2 py-2.5 ${active ? 'bg-navy-50/70 dark:bg-white/[0.06]' : ''}`}>
      <Icon size={15} aria-hidden className={`mt-0.5 shrink-0 ${tone === 'normal' || tone === 'past' ? 'text-navy-500 dark:text-navy-300' : WORDS[tone]}`} />
      <div className="min-w-0 flex-1 text-xs text-slate-500 dark:text-slate-400">
        <Link to={hrefOf(entry)} className={`-my-1 block rounded py-1 text-sm font-medium leading-snug text-navy-900 [overflow-wrap:anywhere] hover:underline dark:text-slate-50 ${FOCUS}`}>{entry.title}</Link>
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
    <section className="card px-4 py-3" aria-labelledby="calendar-undated">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="calendar-undated" className="text-sm font-semibold text-navy-900 dark:text-slate-50">{t('calendar.undated')}</h3>
        <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{orders.length}</span>
      </div>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t(drag ? 'calendar.undatedDrag' : 'calendar.undatedHint')}</p>
      <ul className="mt-1 divide-y divide-slate-100 dark:divide-navy-800">
        {shown.map(o => (
          <li key={o.id} {...drag?.(o)} className={`flex items-center gap-2 py-1.5 ${drag ? 'cursor-grab active:cursor-grabbing' : ''}`}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-navy-900 dark:text-slate-100" title={o.company ?? undefined}>{o.company || '—'}</p>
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
 *  it out. On a phone (`compact`) one word each, to stay on one line. */
export function CalendarKinds({ kinds, onToggle, compact = false }: { kinds: CalendarKind[]; onToggle: (k: CalendarKind) => void; compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <fieldset className={`flex min-w-0 flex-wrap items-center gap-y-1 ${compact ? 'gap-x-5' : 'gap-x-4'}`}>
      <legend className="sr-only">{t('calendar.show')}</legend>
      {CALENDAR_KINDS.map(k => {
        const Icon = ICON[k]
        return (
          <label key={k} className={`tap inline-flex cursor-pointer items-center gap-1.5 ${compact ? 'text-sm' : 'text-xs font-medium'} text-slate-700 dark:text-slate-200`}>
            <input type="checkbox" checked={kinds.includes(k)} onChange={() => onToggle(k)} />
            {!compact && <Icon size={13} aria-hidden className="text-navy-500 dark:text-navy-300" />}
            {compact ? <><span aria-hidden>{t(`calendar.short.${k}`)}</span><span className="sr-only">{t(`calendar.kinds.${k}`)}</span></> : t(`calendar.kinds.${k}`)}
          </label>
        )
      })}
    </fieldset>
  )
}
