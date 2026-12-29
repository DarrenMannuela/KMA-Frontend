import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ScrollX } from '@/components/ui/ScrollX'
import { STAGES, type OrderStanding } from '@/utils/orderJourney'
import { groupDigits } from '@/utils/NumberFormat'
import { formatRp } from '@/utils/money'
import type { OrderStatus } from '@/utils/orderStatus'
import type { Order } from '@/types'
import { SOLID } from '@/components/ui/tileLook'
import { DeadlineText } from './OrderStage'
import { STAGE_LOOK } from './stageLook'

/** Finished orders shown before "See all": the board is for what's running. */
const DONE_SHOWN = 6

/** Payment words on a card, coloured only when it's a problem or done: a
 *  pill on every card was the loudest thing on the board. */
const PAY_TONE: Partial<Record<OrderStatus['tone'], string>> = {
  problem: 'text-red-600 dark:text-red-400',
  done: 'text-green-700 dark:text-green-400',
}

/** The running orders, a column per stage, soonest deadline first. Nothing
 *  is dragged: a card moves when its Kas Bon, DO or payment is recorded or
 *  it's marked delivered, so the board can't disagree with the books. */
export function OrderBoard({ orders, standings, value, payment, onShowDone }: {
  orders: Order[]
  standings: Map<string, OrderStanding>
  value: (id: string) => number
  payment: (o: Order) => OrderStatus
  /** Goes to the list, narrowed to the finished orders. */
  onShowDone: () => void
}) {
  const { t } = useTranslation()
  const columns = useMemo(() => {
    const by = new Map<string, Order[]>(STAGES.map(s => [s, []]))
    for (const o of orders) by.get(standings.get(o.id)?.stage ?? '')?.push(o)
    // Soonest deadline first, then the ones without, oldest first: they've
    // waited longest. Finished ones: newest first.
    for (const [stage, list] of by) {
      if (stage === 'done') { list.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')); continue }
      const due = (o: Order) => (stage === 'billing' ? '' : o.deadline) || '9999'
      list.sort((a, b) => due(a).localeCompare(due(b)) || (a.date ?? '').localeCompare(b.date ?? ''))
    }
    return by
  }, [orders, standings])

  return (
    <div className="fade-up">
      <ScrollX className="-mx-4 px-4 md:-mx-6 md:px-6 pb-2">
        <div className="grid grid-flow-col auto-cols-[minmax(13.5rem,1fr)] gap-3 min-w-full w-max xl:w-full items-start">
          {STAGES.map(stage => {
            const { look, icon: Icon } = STAGE_LOOK[stage]
            const all = columns.get(stage)!
            const list = stage === 'done' ? all.slice(0, DONE_SHOWN) : all
            return (
              <section key={stage} aria-labelledby={`board-${stage}`} className="min-w-0 rounded-3xl bg-[#e6ebf5] p-2.5 dark:bg-white/[0.04]">
                <h3 id={`board-${stage}`} title={t(`orderStage.hints.${stage}`)} className="section-title flex items-center gap-2.5 px-1.5 pb-2.5 pt-1">
                  <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${SOLID[look]}`}><Icon size={16} strokeWidth={2.25} /></span>
                  <span className="min-w-0 flex-1 truncate">{t(`orderStage.stages.${stage}`)}</span>
                  <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{all.length}</span>
                </h3>
                {all.length === 0 ? (
                  <p className="px-2 pb-3 pt-1 text-xs text-slate-600 dark:text-slate-300">{t('orderStage.columnEmpty')}</p>
                ) : (
                  <ul className="space-y-2">
                    {list.map(o => <li key={o.id}><BoardCard order={o} standing={standings.get(o.id)!} value={value(o.id)} payment={payment(o)} /></li>)}
                  </ul>
                )}
                {all.length > list.length && (
                  <button type="button" onClick={onShowDone} className="mt-1.5 w-full rounded-xl px-2 py-2 text-xs font-semibold text-navy-700 hover:bg-white hover:text-navy-900 dark:text-navy-200 dark:hover:bg-white/5">
                    {t('orderStage.showAllDone', { count: all.length })}
                  </button>
                )}
              </section>
            )
          })}
        </div>
      </ScrollX>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{t('orderStage.boardHint')}</p>
    </div>
  )
}

function BoardCard({ order, standing, value, payment }: { order: Order; standing: OrderStanding; value: number; payment: OrderStatus }) {
  const { t } = useTranslation()
  const { shipped, ordered, daysLeft, stage } = standing
  return (
    <Link to={`/orders/${encodeURIComponent(order.id)}`}
      className="block rounded-2xl bg-white p-3.5 shadow-soft transition-shadow hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 dark:bg-navy-900 dark:shadow-none dark:hover:bg-navy-800 dark:focus-visible:outline-gold-400">
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="id-chip">{order.id}</span>
        {/* Once it's delivered, the deadline has done its job. */}
        {daysLeft != null && <span className="text-xs text-slate-600 dark:text-slate-300"><DeadlineText deadline={order.deadline} daysLeft={daysLeft} compact /></span>}
      </span>
      <span className="mt-1 block text-sm font-semibold leading-snug text-navy-900 line-clamp-2 dark:text-slate-50" title={order.company ?? undefined}>{order.company ?? '—'}</span>
      {stage === 'delivering' && (shipped >= ordered || !shipped) && (
        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{t('delivered.notYet')}</span>
      )}
      {stage === 'delivering' && shipped > 0 && shipped < ordered && (
        <span className="mt-2 block">
          <span className="block h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" aria-hidden>
            <span className="block h-full rounded-full bg-navy-600 dark:bg-navy-300" style={{ width: `${Math.round((shipped / ordered) * 100)}%` }} />
          </span>
          <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{t('orderStage.shippedOf', { shipped: groupDigits(String(shipped)), ordered: groupDigits(String(ordered)) })}</span>
        </span>
      )}
      <span className="mt-1.5 block text-xs">
        <span className="block font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">{value ? formatRp(value) : <span className="font-sans text-slate-500 dark:text-slate-400">{t('orders.noItems')}</span>}</span>
        <span className={`block ${PAY_TONE[payment.tone] ?? 'text-slate-500 dark:text-slate-400'}`}>{payment.label}</span>
      </span>
    </Link>
  )
}
