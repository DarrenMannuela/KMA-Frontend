import { useMemo, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format, differenceInCalendarDays } from 'date-fns'
import { Banknote, CalendarClock, Check, CheckCircle2, ChevronDown, Factory, FileText, HandCoins, PackageCheck, Plus, Scissors, ShoppingBag, Truck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { buktiKasHooks, deliveryHooks, productionHooks, operationHooks, useOrderRemainingItems } from '@/hooks'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { formatRp } from '@/utils/money'
import { useDeliveryDate } from '@/hooks/useDeliveryDate'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDateLocale } from '@/i18n/dateLocale'
import { sheetParams } from '@/components/finance/ledgerParams'
import { createForOrder } from '@/hooks/useCreateOnArrival'
import { journeySteps, type StepKey, type StepState } from '@/utils/orderJourney'
import type { Invoice } from '@/types'

/** Each step's sign, and how it looks by where it stands. */
const STEP_ICON: Record<StepKey, LucideIcon> = { order: ShoppingBag, dp: HandCoins, production: Scissors, delivery: Truck, payment: Banknote, pelunasan: Banknote }
const STEP_LOOK: Record<StepState, string> = {
  done: 'bg-navy-900 text-white dark:bg-slate-200 dark:text-navy-950',
  now: 'bg-gold-500 text-navy-950',
  late: 'bg-red-600 text-white',
  todo: 'bg-slate-100 text-slate-500 dark:bg-navy-800 dark:text-slate-400',
}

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
 *  lines linked to it, its DO, and the day staff marked it delivered. Each
 *  step names its document and links to it; the header says what comes next. */
export function OrderJourney({ orderId, orderDate, itemCount, dpInvoice, pelunasanInvoice, cancelledAt = null, deliveredAt = null, onAddItems, onOpenInvoice, onMarkPaid, onMarkDelivered }: {
  /** When the order was cancelled, if it was: the journey stops where it got to. */
  cancelledAt?: string | null
  /** The day it was marked delivered, if it was. */
  deliveredAt?: string | null
  /** The step in hand gets a button that does it: these are what the order
   *  page does for each (a new DO or Kas Bon opens on its own page, for
   *  this order). Without them, the journey only says what's next. */
  onAddItems?: () => void
  onOpenInvoice?: (type: 'dp' | 'pelunasan' | 'cod') => void
  onMarkPaid?: (invoice: Invoice) => void
  /** Marks it delivered, or changes that. Offered at any point, with or
   *  without a DO: only staff know when the goods arrived. */
  onMarkDelivered?: () => void
  orderId: string
  orderDate: string | null | undefined
  itemCount: number
  dpInvoice: Invoice | null
  pelunasanInvoice: Invoice | null
}) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const [shown, setShown] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const dateLocale = useDateLocale()
  const { data: allDeliveries = [] } = deliveryHooks.useList()
  const production = productionHooks.useList()
  const operations = operationHooks.useList()
  const { data: cashLines = [] } = buktiKasHooks.useList()
  const byLines = useMemo(() => paidByLines(cashLines), [cashLines])

  const deliveries = useMemo(
    // The DO first: it's the goods, where a Surat Jalan may be only papers.
    () => allDeliveries.filter(d => d.order_id === orderId).sort((a, b) => Number(a.type !== 'DO') - Number(b.type !== 'DO') || (a.date ?? '').localeCompare(b.date ?? '')),
    [allDeliveries, orderId],
  )
  // How much of the order has shipped, from what its DO / SJ boxes hold.
  const remaining = useOrderRemainingItems(orderId)
  const ordered = remaining.reduce((n, r) => n + r.amount, 0)
  const shipped = remaining.reduce((n, r) => n + Math.min(r.amount, r.delivered), 0)
  const delivered = !!deliveredAt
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
  const markDelivered = act(t('delivered.mark'), PackageCheck, onMarkDelivered)
  // On a DO, it either arrived or the day moved: both are a button. The
  // latest trip's paper, whose dialog brings the others of that day along.
  const moving = useDeliveryDate()
  const latest = deliveries.filter(d => d.type === 'DO').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0]
  const moveDate = act(t('deliveryDate.change'), CalendarClock, latest && (() => moving.ask(latest)))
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
    key !== 'dp' || delivered ? [] : onDo ? markDelivered : !kasBonLines ? newKasBon : newDelivery

  // The rules (src/utils/orderJourney.ts, shared with the dashboard's to-do
  // list) say which steps there are and where the order stands; here each
  // step gets its words, its document link and its buttons.
  const { steps: plan, current: currentIndex } = journeySteps({
    itemCount, dpInvoice, pelunasanInvoice, doCount: deliveries.filter(d => d.type === 'DO').length,
    ordered, shipped, delivered, kasBonLines, cancelled: !!cancelledAt,
  })
  const onDo = !!plan.find(s => s.key === 'delivery')!.onDo
  // Mark delivered sits in its step too, unless it's already the button above.
  const deliveredAbove = currentIndex >= 0 && (plan[currentIndex].key === 'delivery' || (plan[currentIndex].key === 'dp' && onDo && !delivered))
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
            : delivered || onDo ? t('orderJourney.noKasBonShipped') : t('orderJourney.noKasBon'),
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
          detail: (
            <>
              {/* Marked: the day it arrived. Not yet: its DO's own day. */}
              {delivered && <>{day(deliveredAt)} · </>}
              {p.partial && <>{t('orderJourney.partial', { shipped, ordered })} · </>}
              {deliveries.length
                ? <>{link(deliveries[0].id, `/delivery/${encodeURIComponent(deliveries[0].id)}`)}{!delivered && <> · {day(deliveries[0].date)}</>}{deliveries.length > 1 && <> · {t('orderJourney.more', { count: deliveries.length - 1 })}</>}</>
                : t('orderJourney.noDelivery')}
              {onMarkDelivered && !cancelledAt && itemCount > 0 && !deliveredAbove && (
                <button type="button" onClick={onMarkDelivered} title={delivered ? t('delivered.change') : undefined}
                  className="tap -mb-3 -mt-2 dock:mb-0 dock:mt-1 flex w-fit items-center gap-1 font-medium text-navy-600 hover:underline dark:text-navy-200">
                  <PackageCheck size={13} aria-hidden /> {t(delivered ? 'delivered.change' : 'delivered.mark')}
                </button>
              )}
            </>
          ),
          next: p.partial ? t('orderJourney.next.shipRest', { count: ordered - shipped }) : onDo ? t('orderJourney.next.markDelivered') : t('orderJourney.next.makeDelivery'),
          // Some still to go: the next DO first, though what's on the papers
          // may be all there is.
          actions: p.partial ? [...newDelivery, ...markDelivered] : onDo ? [...markDelivered, ...moveDate] : [...newDelivery, ...markDelivered],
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
        const waitWords = key === 'dp' && !kasBonLines && !onDo && !delivered ? t('orderJourney.next.waitDpMeanwhile') : w.wait
        return { key, state, label: w.label, detail: <>{invoiceLink(inv)} · {unpaidWords(inv)}</>, next: waitWords, actions: [...markPaid(inv), ...meanwhile(key)] }
      }
    }
  })
  const current = currentIndex < 0 ? null : steps[currentIndex]
  const bar: Record<StepState, string> = {
    done: 'bg-navy-900 dark:bg-slate-200',
    now: 'bg-gold-500',
    late: 'bg-red-600 dark:bg-red-500',
    todo: 'bg-slate-200 dark:bg-white/15',
  }

  // The steps one under another, each with its document: a phone's, once
  // opened.
  const list = (
    <ol id="journey-steps" className="pt-4">
      {steps.map((s, i) => (
        <li key={s.key} aria-current={i === currentIndex ? 'step' : undefined} className="relative pb-4 pl-7 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className={`absolute bottom-0 left-[5px] top-4 w-0.5 ${s.state === 'done' ? 'bg-navy-900 dark:bg-slate-200' : 'bg-slate-200 dark:bg-white/15'}`} />}
          <span aria-hidden className={`absolute left-0 top-[5px] h-3 w-3 rounded-full ${bar[s.state]}`} />
          <div className="text-base font-medium text-navy-900 dark:text-slate-50">{s.label}<span className="sr-only"> · {t(`orderJourney.state.${s.state}`)}</span></div>
          <div className="text-sm text-slate-500 dark:text-slate-400">{s.detail}</div>
        </li>
      ))}
    </ol>
  )
  // A phone: the steps as signs along a line, filled in as far as it has
  // come; the one thing to do next, and a button that does it. The steps'
  // details open from it. The card stands over the edge of the page's head.
  if (isMobile) {
    const heading = cancelledAt ? t('orderJourney.title') : current ? current.next : t('orderJourney.allDone')
    const stateOf = (s: Step): StepState => (cancelledAt && s.state !== 'done' ? 'todo' : s.state)
    return (
      <section className={`soft-card relative px-4 pb-4 pt-4 ${cancelledAt ? 'mt-4' : '-mt-9'}`} aria-label={t('orderJourney.title')}>
        <button type="button" aria-expanded={shown} aria-controls="journey-steps" title={t('orderJourney.allSteps')} onClick={() => setShown(v => !v)}
          className="-mx-2 -mt-1 block w-[calc(100%+1rem)] rounded-2xl px-2 pb-1 pt-1.5 text-left outline-none active:bg-slate-50 focus-visible:ring-2 focus-visible:ring-navy-400 dark:active:bg-white/5">
          <span aria-hidden className="grid auto-cols-fr grid-flow-col">
            {steps.map((s, i) => {
              const Icon = STEP_ICON[s.key], state = stateOf(s)
              const line = (done: boolean) => (done ? 'bg-navy-900 dark:bg-slate-300' : 'bg-slate-200 dark:bg-white/15')
              return (
                <span key={s.key} data-step={state} className="relative flex flex-col items-center">
                  {/* Half a line to each neighbour, dark up to where it is. */}
                  {i > 0 && <span className={`absolute left-0 right-1/2 top-[1.1875rem] h-[3px] ${line(stateOf(steps[i - 1]) === 'done')}`} />}
                  {i < steps.length - 1 && <span className={`absolute left-1/2 right-0 top-[1.1875rem] h-[3px] ${line(state === 'done')}`} />}
                  <span className={`relative grid h-10 w-10 place-items-center rounded-full ${STEP_LOOK[state]} ${i === currentIndex && state !== 'late' ? 'step-pulse' : ''}`}>
                    <Icon size={18} strokeWidth={2.25} />
                    {state === 'done' && <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-emerald-600 text-white ring-2 ring-white dark:ring-navy-900"><Check size={9} strokeWidth={4} /></span>}
                  </span>
                  <span className={`mt-1.5 whitespace-nowrap text-xs ${i === currentIndex ? 'font-semibold text-navy-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'} ${steps.length > 4 ? '[@media(max-width:374px)]:hidden' : ''}`}>{s.label}</span>
                </span>
              )
            })}
          </span>
          <span className="mt-3.5 flex items-start gap-3">
            <span className="block min-w-0 flex-1 text-[1.0625rem] font-bold leading-6 text-navy-900 first-letter:uppercase dark:text-slate-50">{heading}</span>
            <span className="sr-only">{t('orderJourney.allSteps')}</span>
            <ChevronDown size={18} aria-hidden className={`mt-1 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none dark:text-slate-500 ${shown ? 'rotate-180' : ''}`} />
          </span>
        </button>
        {current && !shown && <p className="text-sm text-slate-600 dark:text-slate-300"><span className="font-medium text-navy-900 dark:text-slate-100">{current.label}</span> · {current.detail}</p>}
        {shown && list}
        {current?.actions?.length ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {current.actions.map((a, i) => (
              <button key={a.label} type="button" onClick={a.run} className={`${i === 0 ? 'btn-primary basis-full' : 'btn-secondary flex-1'} justify-center`}><a.icon size={17} aria-hidden /> {a.label}</button>
            ))}
          </div>
        ) : null}
        {moving.dialog}
      </section>
    )
  }

  return (
    <section className="card p-5" aria-label={t('orderJourney.title')}>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="section-title">{t('orderJourney.title')}</h2>
          <p className={`text-sm ${current?.state === 'late' ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
            {cancelledAt ? t('orderJourney.cancelled', { date: format(new Date(cancelledAt), 'd MMM yyyy', { locale: dateLocale }) })
              : current ? t('orderJourney.nextStep', { step: current.next }) : t('orderJourney.allDone')}
          </p>
        </div>
        {/* The step in hand, done from here. */}
        {current?.actions?.length ? (
          <div className="ml-auto flex flex-wrap gap-2">
            {current.actions.map((a, i) => (
              <button key={a.label} type="button" onClick={a.run}
                className={`${i === 0 ? 'btn-primary' : 'btn-secondary'} btn-sm whitespace-nowrap`}>
                <a.icon size={14} aria-hidden /> {a.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <ol id="journey-steps" className="grid auto-cols-fr grid-flow-col">
        {steps.map((s, i) => {
          const last = i === steps.length - 1
          const Icon = STEP_ICON[s.key]
          const state: StepState = cancelledAt && s.state !== 'done' ? 'todo' : s.state
          // The line to the next step is dark once this one is done.
          const line = s.state === 'done' ? 'bg-navy-900 dark:bg-slate-300' : 'bg-slate-200 dark:bg-white/15'
          return (
            <li key={s.key} aria-current={i === currentIndex ? 'step' : undefined}
              className="relative pr-4 pt-[3.25rem]">
              {!last && <span aria-hidden className={`absolute left-10 right-0 top-[1.125rem] h-[3px] ${line}`} />}
              <span aria-hidden className={`absolute left-0 top-0 grid h-10 w-10 place-items-center rounded-full ${STEP_LOOK[state]}`}>
                <Icon size={18} strokeWidth={2.25} />
                {state === 'done' && <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-emerald-600 text-white ring-2 ring-white dark:ring-navy-900"><Check size={9} strokeWidth={4} /></span>}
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
      {moving.dialog}
    </section>
  )
}
