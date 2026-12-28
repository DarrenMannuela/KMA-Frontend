import { format } from 'date-fns'
import { currentDateLocale } from '@/i18n/dateLocale'
import i18n from '@/i18n/config'

/** A stored date as the calendar day it is where the app is used, "2026-02-01".
 *  Older records were saved as Jakarta midnight in
 *  UTC ("2026-01-31T17:00:00Z"), so their first ten characters read a day
 *  early: Finance put a payment made on the 1st in the month before, overdue
 *  counts were a day out, and an edit form showed (and saved back) the day
 *  before. Newer ones are UTC midnight of the day itself. Both come out right
 *  read as a local date, as every page that shows a date already does; a
 *  plain "2026-02-01" is returned as it is. */
export function localDay(s: string | null | undefined): string {
  if (!s) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(s) ? s.replace(' ', 'T') : s)
  if (isNaN(d.getTime())) return s.slice(0, 10)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function isInMonth(dateStr: string | null | undefined, year: number, month: number): boolean {
  if (!dateStr) return false
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return false
  return d.getFullYear() === year && d.getMonth() === month
}

/** Same idea as isInMonth, one level up — used by the Yearly Report page,
 *  which buckets by year+month together rather than filtering to one
 *  month at a time. */
export function isInYear(dateStr: string | null | undefined, year: number): boolean {
  if (!dateStr) return false
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return false
  return d.getFullYear() === year
}

// Reads the language straight off the i18next singleton rather than taking
// a param — every call site is inside a component that already renders
// through useTranslation() for its own strings, so it re-renders (and this
// re-evaluates) whenever the language toggle changes, with no extra wiring.
export function monthLabel(year: number, month: number): string {
  const locale = i18n.resolvedLanguage?.startsWith('id') ? 'id-ID' : 'en-US'
  return new Date(year, month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
}

/** Short 3-letter month name for chart axis labels, e.g. "Jan". Separate
 *  from the all-caps MONTH_NAMES below (used for date formatting), since
 *  chart labels read better in normal case, not shouty-caps. */
export function shortMonthLabel(month: number): string {
  // date-fns, like the dashboard's charts, so both say Agt / Okt in Indonesian.
  return format(new Date(2000, month, 1), 'MMM', { locale: currentDateLocale() })
}

/** Today as yyyy-mm-dd, by the device's own clock and time zone. Not
 *  toISOString(), which is UTC: in Jakarta (UTC+7) that said "yesterday"
 *  until 07:00, so an early Kas Bon got the wrong date and a paid date of
 *  today was refused as being in the future. */
export function todayISODate(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A plain yyyy-mm-dd as a count of days, for subtracting two of them. */
const dayNumber = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86400000

/** How many days from today a stored date is: 0 today, 1 tomorrow, -3 three
 *  days ago. By the calendar, not by hours. */
export function daysFromToday(date: string): number {
  return dayNumber(localDay(date)) - dayNumber(todayISODate())
}

const MONTH_NAMES = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
]
// The same in Indonesian, as the rest of the app says Mei / Agt / Okt / Des.
const MONTH_NAMES_ID = [
  'JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN',
  'JUL', 'AGT', 'SEP', 'OKT', 'NOV', 'DES',
]

/** "3 Des 2026", as a phone's lists write a day; "3 Des" under a heading that
 *  has the year already. */
export function formatDay(dateStr: string | null | undefined, withYear = true): string {
  const d = dateStr ? new Date(`${localDay(dateStr)}T00:00`) : null
  return d && !Number.isNaN(d.getTime()) ? format(d, withYear ? 'd MMM yyyy' : 'd MMM', { locale: currentDateLocale() }) : '—'
}

/** "17/OCT/26" (Indonesian: "17/OKT/26"). Display only: exports and prints
 *  format their own dates. */
export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const match = localDay(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return '—'
  const [, year, month, day] = match
  const names = i18n.resolvedLanguage?.startsWith('id') ? MONTH_NAMES_ID : MONTH_NAMES
  const monthName = names[Number(month) - 1]
  if (!monthName) return '—'
  return `${day}/${monthName}/${year.slice(-2)}`
}