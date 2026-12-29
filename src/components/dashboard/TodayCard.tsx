import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { ChevronRight } from 'lucide-react'
import { DayAway } from '@/components/delivery/DeliveryDates'
import { entryLook } from '@/components/orders/stageLook'
import { DayLeaf } from '@/components/orders/DayBox'
import { SOLID } from '@/components/ui/tileLook'
import { useOrderStandings } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Delivery, Invoice, Order } from '@/types'
import { daysFromToday, todayISODate } from '@/utils/MonthUtils'
import { CALENDAR_KINDS, calendarEntries, comingUp, dayDate, entryHref, undatedOrders } from '@/utils/shopCalendar'

/** Lines it has room for beside the to-dos. */
const SHOWN = 3
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400'

/** Today beside the to-dos, on a computer: the date, what's on it and what's
 *  next, and the way to the calendar. With nothing planned, how many orders
 *  still have no deadline: that's why it's empty. */
export function TodayCard({ orders, deliveries, invoices }: { orders: Order[]; deliveries: Delivery[]; invoices: Invoice[] }) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const { standings, ready } = useOrderStandings()
  const today = todayISODate()
  const { now, next, undated } = useMemo(() => {
    const all = calendarEntries({ orders, deliveries, invoices, standings })
    return {
      now: all.get(today) ?? [],
      // What's late is among the to-dos beside it.
      next: comingUp(all, CALENDAR_KINDS, today, today).filter(e => e.day > today),
      undated: undatedOrders(orders, standings).length,
    }
  }, [orders, deliveries, invoices, standings, today])
  const rows = [...now, ...next].slice(0, SHOWN)
  const more = now.length + next.length - rows.length
  return (
    <section aria-labelledby="today-title" className="flex items-stretch gap-5 rounded-3xl bg-[#fde7ad] p-3.5 text-navy-900 dark:bg-gold-500/20 dark:text-gold-50 xl:flex-col xl:gap-3">
      {/* Side by side across a narrower screen; one over the other beside the to-dos. */}
      <div className="flex shrink-0 items-center gap-4">
        <DayLeaf day={today} size="small" />
        <div className="min-w-0 flex-1">
          <h2 id="today-title" className="text-lg font-bold tracking-[-0.01em] text-navy-900 dark:text-white">{t('calendar.today')}<span className="sr-only">, {format(dayDate(today), 'EEEE, d MMMM yyyy', { locale })}</span></h2>
          <p className="text-sm">{now.length ? t('calendar.count', { count: now.length }) : t('calendar.nothingToday')}</p>
          <Link to="/orders?view=calendar" className="gold-link">{t('calendar.open')}</Link>
        </div>
      </div>
      {!ready ? <div aria-hidden className="min-h-[3.5rem] flex-1 rounded-2xl bg-white/50 motion-safe:animate-pulse dark:bg-white/5" />
        : rows.length > 0 ? (
          <ul className="flex min-w-0 flex-1 flex-col justify-center rounded-2xl bg-white/75 px-1.5 py-1 dark:bg-white/5">
            {rows.map(e => {
              const { look, icon: Icon } = entryLook(e)
              return (
                <li key={e.key}>
                  <Link to={entryHref(e)} className={`flex min-h-[2.75rem] items-center gap-2.5 rounded-xl px-2 py-1 hover:bg-white dark:hover:bg-white/10 ${FOCUS}`}>
                    <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${SOLID[look]}`}><Icon size={14} strokeWidth={2.25} /></span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy-900 dark:text-white" title={e.title}>{e.title}</span>
                    <span className="shrink-0 whitespace-nowrap text-xs">{t(`calendar.short.${e.kind}`)} · {e.day === today || daysFromToday(e.day) === 1 ? <DayAway days={daysFromToday(e.day)} /> : format(dayDate(e.day), 'd MMM', { locale })}</span>
                  </Link>
                </li>
              )
            })}
            {more > 0 && <li className="px-2 pb-1 text-xs">{t('calendar.more', { count: more })}</li>}
          </ul>
        ) : (
          <Link to="/orders?view=calendar" className={`flex min-h-[3.5rem] min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white/75 px-3.5 py-2.5 text-sm font-medium hover:bg-white dark:bg-white/5 dark:hover:bg-white/10 ${FOCUS}`}>
            <span className="min-w-0 flex-1">{undated ? t('calendar.undatedCount', { count: undated }) : t('calendar.nothingSoon')}</span>
            <ChevronRight size={16} aria-hidden className="shrink-0" />
          </Link>
        )}
    </section>
  )
}
