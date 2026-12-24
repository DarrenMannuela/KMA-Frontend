import { useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format, differenceInCalendarDays } from 'date-fns'
import { Check, CheckCircle2, Factory, FileText, Plus, Truck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { buktiKasHooks, deliveryHooks, productionHooks, operationHooks, useOrderRemainingItems } from '@/hooks'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { formatRp } from '@/utils/money'
import { useDateLocale } from '@/i18n/dateLocale'
import { sheetParams } from '@/components/finance/ledgerParams'
import { createForOrder } from '@/hooks/useCreateOnArrival'
import { journeySteps, type StepKey, type StepState } from '@/utils/orderJourney'
import type { Invoice } from '@/types'

/** A button that does the step: the first is the main one. */
interface Action { label: string; icon: LucideIcon; run: () => void }
interface Step {
  key: StepKey
  label: string
  state: StepState
  detail: React.ReactNode
  /** What to do when this is the step being waited on. */
  next: string
  actions?: Action[]
}

/** Where an order stands, start to finish: ordered → DP → production →
 *  delivered → Pelunasan. Without a DP there's no DP step: an order not
 *  invoiced yet, or billed in one go (COD), ends in Payment, and one with
 *  only a Pelunasan invoice ends in Pelunasan. Read from what's already recorded: its invoices, the Kas Bon
 *  lines linked to it, and its DO / Surat Jalan. Each step names its
 *  document and links to it; the header says what comes next. */
export function OrderJourney({ orderId, orderDate, itemCount, dpInvoice, pelunasanInvoice, cancelledAt = null, onAddItems, onOpenInvoice, onMarkPaid }: {
  /** When the order was cancelled, if it was: the journey stops where it got to. */
  cancelledAt?: string | null
  /** The step in hand gets a button that does it: these are what the order
   *  page does for each (a new DO or Kas Bon opens on its own page, for
   *  this order). Without them, the journey only says what's next. */
  onAddItems?: () => void
  onOpenInvoice?: (type: 'dp' | 'pelunasan' | 'cod') => void
  onMarkPaid?: (invoice: Invoice) => void
  orderId: string
  orderDate: string | null | undefined
  itemCount: number
  dpInvoice: Invoice | null
  pelunasanInvoice: Invoice | null
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const dateLocale = useDateLocale()
  const { data: allDeliveries = [] } = deliveryHooks.useList()
  const production = productionHooks.useList()
  const operations = operationHooks.useList()
  const { data: cashLines = [] } = buktiKasHooks.useList()
  const byLines = useMemo(() => paidByLines(cashLines), [cashLines])

  const deliveries = useMemo(
    () => allDeliveries.filter(d => d.order_id === orderId).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')),
    [allDeliveries, orderId],
  )
  // How much of the order has shipped, from what its DO / SJ boxes hold.
  const remaining = useOrderRemainingItems(orderId)
  const ordered = remaining.reduce((n, r) => n + r.amount, 0)
  const shipped = remaining.reduce((n, r) => n + Math.min(r.amount, r.delivered), 0)
  const delivered = deliveries.length > 0
  const kasBonLines = useMemo(
    () => production.data.filter(r => r.order_id === orderId).length + operations.data.filter(r => r.order_id === orderId).length,
    [production.data, operations.data, orderId],
  )

  const day = (d: string | null | undefined) => (d ? format(new Date(d), 'dd MMM', { locale: dateLocale }) : '')
  // An invoice's Back comes here again (see InvoicePrintPage). Its 44px tap
  // area reaches into the space round it (-my-3), so a step with a link isn't
  // taller than one without (a phone's list of steps had uneven gaps).
  const link = (text: string, to: string) => (
    <button type="button" className="tap -my-3 font-medium text-navy-600 hover:underline dark:text-navy-200" onClick={() => navigate(to, { state: { backTo: location.pathname } })}>{text}</button>
  )
  const invoiceLink = (inv: Invoice) => link(inv.id, `/invoice/${encodeURIComponent(inv.id)}`)

  // What the step buttons do.
  const act = (label: string, icon: LucideIcon, run?: () => void): Action[] => (run ? [{ label, icon, run }] : [])
  const newDelivery = act(t('delivery.formTitleNew'), Truck, () => navigate('/delivery', { state: createForOrder(orderId) }))
  const newKasBon = act(t('ledger.newKasBon'), Factory, () => navigate('/production', { state: createForOrder(orderId) }))
  // Being paid in instalments through Bukti Kas: what's left instead of
  // "not paid", and no Mark paid (the rest is recorded as a Bukti Kas line;
  // the server refuses marking it by hand).
  const owedInParts = (inv: Invoice) => (byLines.get(inv.id) ?? 0) > 0
    ? stillOwed(inv, [dpInvoice, pelunasanInvoice].filter((i): i is Invoice => !!i), byLines) : null
  const markPaid = (inv: Invoice) => owedInParts(inv) != null ? [] : act(t('invoiceList.markPaid'), CheckCircle2, onMarkPaid && (() => onMarkPaid(inv)))
  const unpaidWords = (inv: Invoice) => {
    const left = owedInParts(inv)
    if (left != null) return <span className="font-medium text-amber-700 dark:text-amber-400">{t('invoiceList.leftToPay', { amount: formatRp(left) })}</span>
    return inv.due_date ? t('orderJourney.due', { date: day(inv.due_date) }) : t('orderJourney.unpaid')
  }
  // Waiting on a DP doesn't hold up the work: production often starts as
  // soon as the order is in, so its next button sits beside Mark paid.
  const meanwhile = (key: string): Action[] =>
    key !== 'dp' ? [] : !kasBonLines ? newKasBon : !deliveries.length ? newDelivery : []

  // The rules (src/utils/orderJourney.ts, shared with the dashboard's to-do
  // list) say which steps there are and where the order stands; here each
  // step gets its words, its document link and its buttons.
  const { steps: plan, current: currentIndex } = journeySteps({
    itemCount, dpInvoice, pelunasanInvoice, deliveryCount: deliveries.length,
    ordered, shipped, kasBonLines, cancelled: !!cancelledAt,
  })
  const invoiceWords: Record<'dp' | 'payment' | 'pelunasan', { label: string; make: string; wait: string; chase: string; makeActions: Action[] }> = {
    dp: {
      label: 'DP', make: t('orderJourney.next.makeDp'), wait: t('orderJourney.next.waitDp'), chase: t('orderJourney.next.chaseDp'),
      makeActions: act(t('orders.detail.generateDpInvoice'), FileText, onOpenInvoice && (() => onOpenInvoice('dp'))),
    },
    // Billing in one go once it's delivered (COD), or a DP after all.
    payment: {
      // Delivered without an invoice: billing in one go (COD) is what's left.
      label: t('orderJourney.steps.payment'), make: t(delivered ? 'orderJourney.next.makeCodInvoice' : 'orderJourney.next.makeInvoice'), wait: t('orderJourney.next.waitPayment'), chase: t('orderJourney.next.chasePayment'),
      makeActions: [...act(t('orders.detail.generateCodInvoice'), FileText, onOpenInvoice && (() => onOpenInvoice('cod'))),
        ...act(t('orders.detail.generateDpInvoice'), FileText, onOpenInvoice && (() => onOpenInvoice('dp')))],
    },
    pelunasan: {
      label: 'Pelunasan', make: t('orderJourney.next.makePelunasan'), wait: t('orderJourney.next.waitPayment'), chase: t('orderJourney.next.chasePayment'),
      makeActions: act(t('orders.detail.generatePelunasanInvoice'), FileText, onOpenInvoice && (() => onOpenInvoice('pelunasan'))),
    },
  }

  const steps: Step[] = plan.map(p => {
    const { key, state } = p
    switch (key) {
      case 'order':
        return { key, state, label: t('orderJourney.steps.order'), detail: <>{day(orderDate)}{orderDate ? ' · ' : ''}{itemCount ? t('orderJourney.items', { count: itemCount }) : t('orderJourney.noItems')}</>, next: t('orderJourney.next.addItems'), actions: act(t('orders.detail.addItem'), Plus, onAddItems) }
      case 'production':
        return {
          key, state, label: t('orderJourney.steps.production'),
          detail: kasBonLines
            ? link(t('orderJourney.kasBon', { count: kasBonLines }), `/production?${new URLSearchParams(sheetParams({ order: orderId, period: 'all' })).toString()}`)
            // Shipped, so made, but with nothing linked: not "not yet" beside a tick.
            : delivered ? t('orderJourney.noKasBonShipped') : t('orderJourney.noKasBon'),
          // Both buttons below are a way on, so the heading names both
          // (it said "record production" while delivery was the real next step).
          next: kasBonLines ? t('orderJourney.next.ship') : t('orderJourney.next.recordOrShip'),
          // Nothing recorded yet: the Kas Bon first, though shipping straight
          // away is fine too (not every order has its costs linked).
          actions: kasBonLines ? newDelivery : [...newKasBon, ...newDelivery],
        }
      case 'delivery':
        return {
          key, state, label: t('orderJourney.steps.delivery'),
          detail: deliveries.length
            ? <>{p.partial && <>{t('orderJourney.partial', { shipped, ordered })} · </>}{link(deliveries[0].id, `/delivery/${encodeURIComponent(deliveries[0].id)}`)} · {day(deliveries[0].date)}{deliveries.length > 1 && <> · {t('orderJourney.more', { count: deliveries.length - 1 })}</>}</>
            : t('orderJourney.noDelivery'),
          next: p.partial ? t('orderJourney.next.shipRest', { count: ordered - shipped }) : t('orderJourney.next.makeDelivery'),
          actions: newDelivery,
        }
      default: {
        // An invoice step: not made yet, waiting, late, cancelled or paid.
        const w = invoiceWords[key]
        const inv = p.invoice ?? null
        if (!inv || p.phase === 'make') return { key, state, label: w.label, detail: t('orderJourney.notInvoiced'), next: w.make, actions: w.makeActions }
        if (p.phase === 'cancelled') return { key, state, label: w.label, detail: <>{invoiceLink(inv)} · {t('orderJourney.invoiceCancelled')}</>, next: '' }
        if (p.phase === 'paid') return { key, state, label: w.label, detail: <>{invoiceLink(inv)}{inv.paid_date && <> · {t('orderJourney.paid', { date: day(inv.paid_date) })}</>}</>, next: '' }
        if (p.phase === 'chase') {
          const days = differenceInCalendarDays(new Date(), new Date(inv.due_date!))
          return { key, state, label: w.label, detail: <>{invoiceLink(inv)} · <span className="font-medium text-red-600 dark:text-red-400">{t('orderJourney.overdue', { count: days })}</span></>, next: w.chase, actions: [...markPaid(inv), ...meanwhile(key)] }
        }
        // Waiting on a DP with nothing made yet: the heading says the work
        // can start anyway ("wait for the DP" read as production waiting).
        const waitWords = key === 'dp' && !kasBonLines && !deliveries.length ? t('orderJourney.next.waitDpMeanwhile') : w.wait
        return { key, state, label: w.label, detail: <>{invoiceLink(inv)} · {unpaidWords(inv)}</>, next: waitWords, actions: [...markPaid(inv), ...meanwhile(key)] }
      }
    }
  })
  const current = currentIndex < 0 ? null : steps[currentIndex]

  const dot: Record<StepState, string> = {
    done: 'bg-green-600 border-green-600 text-white dark:bg-green-500 dark:border-green-500',
    now: 'bg-white border-navy-700 dark:bg-navy-900 dark:border-navy-200',
    late: 'bg-white border-red-500 dark:bg-navy-900',
    todo: 'bg-white border-slate-300 dark:bg-navy-900 dark:border-navy-600',
  }

  return (
    <section className="card p-5" aria-label={t('orderJourney.title')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
          <h2 className="font-semibold text-navy-900 dark:text-slate-50">{t('orderJourney.title')}</h2>
          <p className={`text-sm ${current?.state === 'late' ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
            {cancelledAt ? t('orderJourney.cancelled', { date: format(new Date(cancelledAt), 'd MMM yyyy', { locale: dateLocale }) })
              : current ? t('orderJourney.nextStep', { step: current.next }) : t('orderJourney.allDone')}
          </p>
        </div>
        {/* The step in hand, done from here: beside the heading on a
            computer, a full-width row under it on a phone. */}
        {current?.actions?.length ? (
          <div className="flex gap-2 w-full dock:w-auto dock:ml-auto">
            {current.actions.map((a, i) => (
              <button key={a.label} type="button" onClick={a.run}
                className={`${i === 0 ? 'btn-primary' : 'btn-secondary'} btn-sm justify-center flex-1 dock:flex-none whitespace-nowrap`}>
                <a.icon size={14} aria-hidden /> {a.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {/* A row of steps from dock up; a vertical list on a phone. */}
      <ol className="grid dock:grid-flow-col dock:auto-cols-fr">
        {steps.map((s, i) => {
          const last = i === steps.length - 1
          // The line to the next step is green once this one is done.
          const line = s.state === 'done' ? 'bg-green-600 dark:bg-green-500' : 'bg-slate-200 dark:bg-navy-700'
          return (
            <li key={s.key} aria-current={i === currentIndex ? 'step' : undefined}
              className="relative pl-8 pb-4 last:pb-0 dock:pl-0 dock:pb-0 dock:pt-7 dock:pr-4">
              {!last && <span aria-hidden className={`absolute left-[7px] top-4 bottom-0 w-0.5 dock:left-4 dock:right-0 dock:top-[7px] dock:bottom-auto dock:w-auto dock:h-0.5 ${line}`} />}
              <span aria-hidden className={`absolute left-0 top-0.5 dock:top-0 w-4 h-4 rounded-full border-[3px] flex items-center justify-center ${dot[s.state]}`}>
                {s.state === 'done' && <Check size={9} strokeWidth={4} />}
              </span>
              <div className="text-sm font-semibold text-navy-900 dark:text-slate-50">
                {s.label}
                <span className="sr-only"> · {t(`orderJourney.state.${s.state}`)}</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{s.detail}</div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
