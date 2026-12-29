import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react'
import { DayAway } from '@/components/delivery/DeliveryDates'
import { entryLook } from '@/components/orders/stageLook'
import { PhoneCard, PhoneFold, PhoneList, PhoneRow, PhoneSection, PhoneTag } from '@/components/ui/phone'
import { mostlyOf } from '@/components/ui/garments'
import { Picture, type PictureName } from '@/components/ui/pictures'
import { PictureTile } from '@/components/ui/PictureTile'
import { DayBox } from '@/components/orders/DayBox'
import { ScrollX } from '@/components/ui/ScrollX'
import { SOLID } from '@/components/ui/tileLook'
import { buktiKasHooks, deliveryItemHooks, itemHooks } from '@/hooks'
import type { Invoice, Order } from '@/types'
import { daysFromToday } from '@/utils/MonthUtils'
import { groupDigits } from '@/utils/NumberFormat'
import { formatRp } from '@/utils/money'
import { niceName } from '@/utils/niceName'
import type { OrderStanding } from '@/utils/orderJourney'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { CALENDAR_KINDS, entryHref, type CalendarEntry, type CalendarKind } from '@/utils/shopCalendar'

/** Dots a day has room for. */
const PER_DAY = 3
/** Days to come, as leaves torn off a calendar. */
const LEAVES = 8

// On the navy card. Each kind its own colour (the line under the days says
// which), red for anything late, faint once it's over.
const KIND_DOT: Record<CalendarKind, string> = { deadline: 'bg-gold-400', delivery: 'bg-sky-400', due: 'bg-violet-300' }
const dotOf = ({ kind, tone }: CalendarEntry) => (tone === 'late' ? 'bg-red-400' : tone === 'done' || tone === 'past' ? 'bg-white/35' : KIND_DOT[kind])

/** Where a day was picked: touched on the calendar, in a way that leaves the
 *  page where it is (the arrow keys, a drop, Hari ini), or in the box over the
 *  month (see ShopCalendar's `settle`). */
export type PickedFrom = 'grid' | 'still' | 'box'

/** What ShopCalendar works out and does, drawn here for a phone. */
export interface PhoneCalendarProps {
  day: string
  today: string
  /** The month on the page: its first day. */
  view: string
  weeks: string[][]
  /** The day Tab comes into the month at. */
  stop: string
  gridRef: React.RefObject<HTMLDivElement>
  boxRef: React.RefObject<HTMLElement>
  onKeyDown: (e: React.KeyboardEvent) => void
  /** A day in words, by a date-fns pattern. */
  say: (day: string, pattern: string) => string
  /** What's on a day, of the kinds that are ticked. */
  on: (day: string) => CalendarEntry[]
  pick: (day: string, from?: PickedFrom) => void
  turn: (by: number) => void
  kinds: CalendarKind[]
  onToggleKind?: (k: CalendarKind) => void
  /** The next day after one that has something on it. */
  nextAfter: (day: string) => string | null
  /** What's next, off the day that's picked (see comingUp). */
  leaves: CalendarEntry[]
  waiting: Order[]
  invoices: Invoice[]
  standings: Map<string, OrderStanding>
  standingOf: (entry: CalendarEntry) => string | null
  recordId: (entry: CalendarEntry) => string
  /** The one thing done to it from here, if there's one. */
  actionOf: (entry: CalendarEntry) => { label: string; run: () => void } | null
  onSet: (order: Order) => void
}

/** The shop's month on a phone: the day that's picked (today to begin with)
 *  in a big box, the days on a navy card under it, then the days to come as
 *  leaves off a calendar. */
export function PhoneCalendar({ day, today, view, weeks, stop, gridRef, boxRef, onKeyDown, say, on, pick, turn, kinds, onToggleKind, nextAfter, leaves, waiting, invoices, standings, standingOf, recordId, actionOf, onSet }: PhoneCalendarProps) {
  const { t } = useTranslation()
  const month = view.slice(0, 7)
  const { data: received = [] } = buktiKasHooks.useList()
  const { pictureOf, pictureOfEntry } = usePictures()
  const pcs = (e: CalendarEntry) => {
    const n = e.order ? standings.get(e.order.id)?.ordered : 0
    return n ? t('delivery.list.pcs', { qty: groupDigits(String(n)) }) : null
  }
  const howMuch = (e: CalendarEntry) => (e.kind === 'due' ? formatRp(stillOwed(e.invoice!, invoices, paidByLines(received))) : pcs(e))
  const tagOf = (e: CalendarEntry) => {
    const words = standingOf(e)
    return words && <PhoneTag tint={e.tone === 'late' ? 'red' : e.tone === 'done' ? 'sage' : 'gold'} icon={e.tone === 'late' || e.tone === 'close' ? CalendarClock : undefined}>{words}</PhoneTag>
  }

  const rows = (list: CalendarEntry[]) => (
    <PhoneList>
      {list.map(e => {
        const act = actionOf(e)
        return (
          <PhoneRow key={e.key} to={entryHref(e)} name={niceName(e.title)} note={tagOf(e)}
            lead={<PictureTile name={pictureOfEntry(e)} look={entryLook(e).look} mark={entryLook(e).icon} />}
            amount={howMuch(e)}
            meta={<><span className="[@media(max-width:359px)]:sr-only">{t(`calendar.short.${e.kind}`)} · </span>{recordId(e)}</>}
            badge={act && <button type="button" className="text-btn relative z-[1] -my-3" onClick={act.run}>{act.label}</button>} />
        )
      })}
    </PhoneList>
  )
  const next = nextAfter(day)
  const only = (e: CalendarEntry) => {
    const act = actionOf(e), much = howMuch(e)
    return (
      <div data-row className="relative mt-0.5 text-sm leading-5">
        <Link to={entryHref(e)} className="line-clamp-2 font-semibold text-navy-900 outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-navy-500 dark:text-white dark:focus-visible:after:ring-gold-400">{niceName(e.title)}</Link>
        <p>{t(`calendar.short.${e.kind}`)} · <span className="whitespace-nowrap">{recordId(e)}</span>{much && <> · <span className="whitespace-nowrap">{much}</span></>}</p>
        {standingOf(e) && <p className={`font-semibold ${e.tone === 'late' ? 'text-red-700 dark:text-red-300' : ''}`}>{standingOf(e)}</p>}
        {act && <button type="button" className="gold-link relative z-[1] -mb-3 -mt-1.5" onClick={act.run}>{act.label}</button>}
      </div>
    )
  }

  return (
    <div className="fade-up [overflow-anchor:none]">
      <DayBox day={day} boxRef={boxRef} entries={on(day)} next={next ? { day: next, run: () => pick(next, 'box') } : null} one={only}>{rows}</DayBox>

      <section aria-labelledby="calendar-month" className="mt-3 rounded-3xl bg-navy-900 px-3 pb-3 pt-2.5 text-white shadow-soft dark:bg-navy-800 dark:shadow-none">
        <div className="flex items-center gap-1 pl-2">
          <h3 id="calendar-month" aria-live="polite" className="min-w-0 flex-1 truncate text-lg font-bold tracking-[-0.01em]">{say(view, 'MMMM yyyy')}</h3>
          {(day !== today || month !== today.slice(0, 7)) && <button type="button" className="inline-flex h-11 items-center rounded-full px-3 text-sm font-semibold text-gold-400 outline-none active:bg-white/10 focus-visible:ring-2 focus-visible:ring-gold-400" onClick={() => pick(today, 'still')}>{t('calendar.today')}</button>}
          {([[-1, 'calendar.previous', ChevronLeft], [1, 'calendar.next', ChevronRight]] as const).map(([by, label, Icon]) => (
            <button key={by} type="button" onClick={() => turn(by)} aria-label={t(label)} className="group grid h-11 w-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-gold-400">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 group-active:bg-white/20"><Icon size={20} aria-hidden /></span>
            </button>
          ))}
        </div>
        <div ref={gridRef} role="grid" aria-labelledby="calendar-month" onKeyDown={onKeyDown} className="mt-1">
          <div role="row" className="grid grid-cols-7">
            {weeks[0].map(d => <div key={d} role="columnheader" aria-label={say(d, 'EEEE')} className="pb-1 pt-1 text-center text-xs font-medium text-navy-200">{say(d, 'EEEEEE')}</div>)}
          </div>
          {weeks.map(week => (
            <div key={week[0]} role="row" className="grid grid-cols-7">
              {week.map(d => {
                const list = on(d)
                const current = d === day
                return (
                  <div key={d} role="gridcell" aria-selected={current}>
                    <button type="button" data-day={d} tabIndex={d === stop ? 0 : -1} onClick={() => pick(d)} aria-current={d === today ? 'date' : undefined}
                      aria-label={`${say(d, 'EEEE, d MMMM yyyy')}${list.length ? `, ${t('calendar.count', { count: list.length })}` : ''}`}
                      className="group flex min-h-[2.875rem] w-full flex-col items-center gap-[3px] pt-0.5 outline-none short:min-h-[2.75rem]">
                      <span className={`flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-full text-[0.9375rem] tabular-nums transition-colors group-focus-visible:ring-2 group-focus-visible:ring-white ${
                        current ? 'bg-gold-500 font-bold text-navy-950'
                        : d === today ? 'font-bold text-gold-400 ring-[1.5px] ring-inset ring-gold-500'
                        : d.slice(0, 7) !== month ? 'text-navy-300' : list.length ? 'font-semibold text-white group-active:bg-white/10' : 'text-navy-100 group-active:bg-white/10'}`}>{Number(d.slice(8))}</span>
                      <span className="flex h-1.5 gap-[3px]" aria-hidden>{list.slice(0, PER_DAY).map(e => <span key={e.key} data-dot className={`h-1.5 w-1.5 rounded-full ${dotOf(e)}`} />)}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        {onToggleKind && (
          <fieldset className="mt-1 flex min-w-0 flex-wrap justify-center gap-x-1">
            <legend className="sr-only">{t('calendar.show')}</legend>
            {CALENDAR_KINDS.map(k => {
              const ticked = kinds.includes(k)
              return (
                <label key={k} className={`relative inline-flex min-h-[2.75rem] cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-gold-400 ${ticked ? 'text-white' : 'text-navy-300 line-through decoration-navy-400'}`}>
                  <input type="checkbox" checked={ticked} onChange={() => onToggleKind(k)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${ticked ? KIND_DOT[k] : 'ring-[1.5px] ring-inset ring-navy-400'}`} />
                  <span aria-hidden>{t(`calendar.short.${k}`)}</span><span className="sr-only">{t(`calendar.kinds.${k}`)}</span>
                </label>
              )
            })}
          </fieldset>
        )}
      </section>

      {leaves.length > 0 && (
        <PhoneSection bare title={t('phoneOrders.comingUp')}>
          <ScrollX className="-mx-4 px-4 pb-4 pt-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <ul className="flex w-max snap-x gap-3">
              {leaves.slice(0, LEAVES).map(e => {
                const { look } = entryLook(e)
                return (
                  <li key={e.key} className="relative w-[8.75rem] shrink-0 rounded-2xl bg-white shadow-soft dark:bg-navy-900 dark:shadow-none">
                    <span aria-hidden className="absolute -top-1.5 left-7 h-3.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                    <span aria-hidden className="absolute -top-1.5 right-7 h-3.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                    <Link to={entryHref(e)} className="flex h-full flex-col rounded-2xl outline-none transition-transform active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-navy-500 motion-reduce:transition-none dark:focus-visible:ring-gold-400">
                      <span className={`block rounded-t-2xl py-1.5 text-center text-sm font-bold ${SOLID[look]}`}>{say(e.day, 'EEE, d MMM')}</span>
                      <span className="flex flex-1 flex-col px-3 pb-3 pt-2.5">
                        <Leaf picture={pictureOfEntry(e)} />
                        <span className="mt-2 line-clamp-2 text-sm font-semibold leading-[1.2] text-navy-900 dark:text-white">{niceName(e.title)}</span>
                        <span className={`mt-1 text-xs leading-4 ${e.tone === 'late' ? 'font-semibold text-red-700 dark:text-red-300' : 'text-slate-600 dark:text-slate-300'}`}>
                          {t(`calendar.short.${e.kind}`)} · <DayAway days={daysFromToday(e.day)} />
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </ScrollX>
        </PhoneSection>
      )}

      {waiting.length > 0 && (
        <PhoneCard className={`!py-0 ${leaves.length ? 'mt-1' : 'mt-5'}`}>
          <PhoneFold title={t('calendar.undated')} summary={waiting.length}>
            <PhoneList>
              {waiting.map(o => <PhoneRow key={o.id} lead={<PictureTile name={pictureOf(o.id)} look="sand" />} name={niceName(o.company) || '—'} meta={o.id} badge={<span className="font-medium text-navy-600 dark:text-navy-200">{t('calendar.set')}</span>} onClick={() => onSet(o)} opens="dialog" />)}
            </PhoneList>
          </PhoneFold>
        </PhoneCard>
      )}
    </div>
  )
}

/** The picture on a leaf; in dark mode it needs its own light ground. */
function Leaf({ picture }: { picture: PictureName }) {
  return <span className="grid h-11 w-11 place-items-center self-start rounded-xl dark:bg-[#dfe4f2]"><Picture name={picture} size={40} /></span>
}

/** What an order or an entry is about, as a picture: the garment most of it
 *  is (a hanger while it has no items). */
function usePictures() {
  const { data: items = [] } = itemHooks.useList()
  const { data: lines = [] } = deliveryItemHooks.useList()
  const pictureOf = (orderId: string | undefined): PictureName => mostlyOf(items.filter(i => i.order_id === orderId))
  const pictureOfEntry = (e: CalendarEntry): PictureName => {
    if (e.kind === 'due') return 'invoice'
    if (e.kind === 'deadline') return pictureOf(e.order?.id)
    const sent = lines.filter(l => l.delivery_id === e.deliveries[0].id)
    if (sent.length) return mostlyOf(sent)
    const ordered = pictureOf(e.order?.id)
    return ordered === 'hanger' ? 'truck' : ordered
  }
  return { pictureOf, pictureOfEntry }
}
