import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { DayAway } from '@/components/delivery/DeliveryDates'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDateLocale } from '@/i18n/dateLocale'
import { daysFromToday } from '@/utils/MonthUtils'
import { dayDate, type CalendarEntry } from '@/utils/shopCalendar'

/** What's on the day that's shown at once: past this the month under it would
 *  be off the screen. */
const SHOWN = { phone: 3, computer: 6 }

const LEAF = {
  /** Beside a few lines, on the dashboard. */
  small: { box: 'w-[5.75rem] py-2.5', number: 'text-[2.75rem]', month: 'MMM yyyy' },
  /** Over the calendar on a phone. */
  phone: { box: 'w-[7rem] py-3.5', number: 'text-[3.75rem]', month: 'MMM yyyy' },
  /** Over it on a computer. */
  large: { box: 'w-56 py-4', number: 'text-[6.5rem]', month: 'MMMM yyyy' },
} as const

/** A day, as the page torn off a calendar: its weekday, its number in large,
 *  its month. Today's is gold, any other white. For the eye only; whatever
 *  it's in says the date as well. */
export function DayLeaf({ day, size }: { day: string; size: keyof typeof LEAF }) {
  const locale = useDateLocale()
  const { box, number, month } = LEAF[size]
  const say = (pattern: string) => format(dayDate(day), pattern, { locale })
  const words = size === 'large' ? 'text-base font-semibold leading-6' : 'text-sm font-semibold leading-5'
  return (
    <div aria-hidden className={`flex shrink-0 flex-col items-center justify-center rounded-2xl ${daysFromToday(day) === 0 ? 'bg-gold-500 text-navy-950' : 'bg-white text-navy-900 dark:bg-white/15 dark:text-white'} ${box}`}>
      <span className={words}>{say('EEEE')}</span>
      <span className={`font-display font-extrabold leading-none tracking-[-0.04em] tabular-nums ${number}`}>{say('d')}</span>
      <span className={`mt-1 ${words}`}>{say(month)}</span>
    </div>
  )
}

/** The big box over the calendar: the day that's picked on it (today to begin
 *  with) and what's on it (`entries`, drawn by `children`). With nothing on
 *  it, when the next thing is; and with room to spare on a computer, how busy
 *  the days after it are (`ahead`). */
export function DayBox({ day, entries, picked, next, ahead, one, boxRef, children }: {
  day: string
  entries: CalendarEntry[]
  /** One picked on the calendar: always among those shown. */
  picked?: string | null
  next: { day: string; run: () => void } | null
  ahead?: { day: string; count: number; run: () => void }[]
  /** A phone's only entry, drawn beside the date: the box is as high as with
   *  none, so the month under it stays where it is from day to day. */
  one?: (entry: CalendarEntry) => React.ReactNode
  boxRef: React.RefObject<HTMLElement>
  children: (entries: CalendarEntry[]) => React.ReactNode
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const phone = useIsMobile()
  /** The day whose long list is shown whole; another starts cut again. */
  const [whole, setWhole] = useState<string | null>(null)
  const count = entries.length, away = daysFromToday(day)
  const limit = SHOWN[phone ? 'phone' : 'computer']
  // One over is shown rather than a button saying there's one more.
  const cut = count > limit + 1
  const open = whole === day || entries.findIndex(e => e.key === picked) >= limit
  const list = (
    <>
      {children(cut && !open ? entries.slice(0, limit) : entries)}
      {cut && <button type="button" aria-expanded={open} onClick={() => setWhole(open ? null : day)} className={phone ? 'text-btn' : 'gold-link self-start'}>{open ? t('calendar.fewer') : t('calendar.allUndated', { count })}</button>}
    </>
  )
  const say = (day: string, pattern: string) => format(dayDate(day), pattern, { locale })
  const title = (
    <h3 id="calendar-day" className={`font-display first-letter:uppercase font-bold tracking-[-0.015em] text-navy-900 dark:text-white ${phone ? 'text-[1.375rem] leading-7' : 'text-2xl leading-8'}`}>
      <DayAway days={away} /><span className="sr-only">, {say(day, 'EEEE, d MMMM yyyy')}</span>
    </h3>
  )
  const how = <p className="text-sm font-medium">{count ? t('calendar.count', { count }) : t(away ? 'calendar.nothing' : 'calendar.nothingToday')}</p>
  const then = !count && next && (
    <button type="button" className={`gold-link ${phone ? '-mb-2' : ''}`} onClick={next.run}>{t('calendar.nextOne', { date: say(next.day, 'd MMMM') })}</button>
  )
  const strip = ahead && count < 2 && (
    <ul aria-label={t('calendar.ahead')} className={`min-w-0 grid-cols-6 gap-2 xl:max-w-[44rem] ${count ? 'hidden flex-1 xl:grid' : 'grid flex-[2]'}`}>
      {ahead.map(a => (
        <li key={a.day}>
          <button type="button" onClick={a.run}
            className={`flex w-full flex-col items-center rounded-2xl px-1 py-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400 ${a.count ? 'bg-white hover:bg-gold-50 dark:bg-white/15 dark:hover:bg-white/20' : 'bg-white/50 hover:bg-white/80 dark:bg-white/5 dark:hover:bg-white/10'}`}>
            <span className="text-xs font-medium">{say(a.day, 'EEE')}</span>
            <span className="font-display text-2xl font-bold leading-8 tabular-nums">{say(a.day, 'd')}<span className="sr-only"> {say(a.day, 'MMMM')}, {t('calendar.count', { count: a.count })}</span></span>
            <span aria-hidden="true" className={`mt-1 grid h-6 min-w-[1.5rem] place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums ${a.count ? 'bg-navy-900 text-white dark:bg-gold-500 dark:text-navy-950' : ''}`}>{a.count || '–'}</span>
          </button>
        </li>
      ))}
    </ul>
  )
  const beside = phone && count === 1 && one
  return (
    <section ref={boxRef} aria-labelledby="calendar-day" className="fade-up scroll-mt-20 rounded-3xl dock:scroll-mt-4 bg-[#fde7ad] p-3 text-navy-900 dark:bg-gold-500/20 dark:text-gold-50 dock:p-4">
      <div className={`flex ${phone ? 'items-center gap-4' : 'gap-6'}`}>
        <DayLeaf day={day} size={phone ? 'phone' : 'large'} />
        <div className={`min-w-0 flex-1 ${phone ? '' : 'flex flex-col justify-center gap-3 py-1 pr-2'}`}>
          {phone ? <>{title}{beside ? beside(entries[0]) : <>{how}{then}</>}</>
            : count ? (
              <>
                <div className="flex flex-wrap items-baseline gap-x-3">{title}{how}</div>
                {strip ? <div className="flex items-center gap-5"><div className="min-w-0 flex-1">{list}</div>{strip}</div> : list}
              </>
            ) : (
            <div className="flex items-center gap-5">
              <div className="min-w-0 flex-1">{title}{how}{then}</div>
              {strip}
            </div>
          )}
        </div>
      </div>
      {/* A phone's go under the date, the width of the screen. */}
      {phone && count > 0 && !beside && <div className="mt-3 overflow-hidden rounded-2xl bg-white px-4 py-1 dark:bg-navy-900">{list}</div>}
    </section>
  )
}
