import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { useDateLocale } from '@/i18n/dateLocale'
import { STAGES, type OrderStanding } from '@/utils/orderJourney'
import { groupDigits } from '@/utils/NumberFormat'
import { STAGE_LOOK } from '@/components/orders/stageLook'
import { SOLID } from '@/components/ui/tileLook'

/** An order's stage: its sign in its colour (the same as over the list), then
 *  the word over a track of the four moves it makes (started, shipping,
 *  delivered, paid), so a column of them reads without reading a word. */
export function StageTrack({ standing }: { standing: OrderStanding | undefined }) {
  const { t } = useTranslation()
  if (!standing) return <span className="block h-3.5 w-16 rounded bg-slate-100 dark:bg-white/5" aria-hidden />
  const { stage, shipped, ordered } = standing
  const reached = stage === 'cancelled' ? 0 : STAGES.indexOf(stage)
  const { look, icon: Icon } = STAGE_LOOK[stage]
  return (
    <span className="inline-flex items-center gap-2.5" title={t(`orderStage.hints.${stage}`)}>
      <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${SOLID[look]}`}><Icon size={15} strokeWidth={2.25} /></span>
      <span className="block">
      <span className={`block whitespace-nowrap ${stage === 'cancelled' ? 'text-slate-500 dark:text-slate-400' : 'text-navy-900 dark:text-slate-100'}`}>
        {t(`orderStage.stages.${stage}`)}
        {stage === 'delivering' && shipped > 0 && shipped < ordered && <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400"> {groupDigits(String(shipped))}/{groupDigits(String(ordered))}</span>}
      </span>
      {stage !== 'cancelled' && (
        <span aria-hidden className="mt-1 flex gap-0.5 w-[4.5rem]">
          {[1, 2, 3, 4].map(i => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= reached ? SOLID[look] : 'bg-slate-200 dark:bg-white/10'}`} />
          ))}
        </span>
      )}
      </span>
    </span>
  )
}

/** Within this many days, a deadline says how long is left. */
const SOON_DAYS = 7
/** Within this many, it's in amber: time to move. */
const CLOSE_DAYS = 3

/** An order's deadline: the date, and once it's near or past (while there's
 *  still something to ship) how long is left, in words and colour. */
export function DeadlineText({ deadline, daysLeft, stacked = false, label = false, compact = false, plain = false }: {
  deadline: string | null | undefined
  daysLeft: number | null | undefined
  /** The time left on a line of its own under the date (a table column). */
  stacked?: boolean
  /** "Kirim 12 Jan" rather than the bare date, where no heading says it. */
  label?: boolean
  /** Only one of them: the time left once it's near, or else the date. */
  compact?: boolean
  /** In the colour of what it stands on, which already says how near it is. */
  plain?: boolean
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  if (!deadline) return null
  const d = new Date(deadline)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  const date = format(d, sameYear ? 'd MMM' : 'd MMM yyyy', { locale })
  const near = daysLeft != null && daysLeft <= SOON_DAYS
  const words = !near ? null
    : daysLeft < 0 ? t('orderStage.deadline.late', { count: -daysLeft })
    : daysLeft === 0 ? t('orderStage.deadline.today')
    : daysLeft === 1 ? t('orderStage.deadline.tomorrow')
    : t('orderStage.deadline.left', { count: daysLeft })
  const tone = plain ? '' : daysLeft != null && daysLeft < 0 ? 'text-red-600 font-medium dark:text-red-400'
    : daysLeft != null && daysLeft <= CLOSE_DAYS ? 'text-amber-700 font-medium dark:text-amber-400'
    : 'text-slate-500 dark:text-slate-400'
  if (compact && words) return <span className={`whitespace-nowrap ${tone}`} title={date}>{words}</span>
  const shown = label ? t('orderStage.deadline.by', { date }) : date
  return stacked ? (
    <span className="block whitespace-nowrap">
      <span className="block">{shown}</span>
      {words && <span className={`block text-xs ${tone}`}>{words}</span>}
    </span>
  ) : (
    <span className="whitespace-nowrap">{shown}{words && <> · <span className={tone}>{words}</span></>}</span>
  )
}
