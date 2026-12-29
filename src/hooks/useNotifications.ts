import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { useDateLocale } from '@/i18n/dateLocale'
import { orderHooks, itemHooks, invoiceHooks, billable, clientHooks, productionHooks, operationHooks, useBudgets, useRecurringCosts, buktiKasHooks, quotationHooks, reminderHooks, useOrderStandings } from '@/hooks'
import { receivables, budgetUsage, monthKey, dueOn } from '@/components/finance/financeStats'
import { fromProduction, fromOperation } from '@/components/finance/ledgerModel'
import { invoiceAmount } from '@/utils/invoiceAmount'
import { formatRp } from '@/utils/money'
import type { Invoice } from '@/types'
import { localDay } from '@/utils/MonthUtils'
import { quotationDaysLeft, quotationTotal } from '@/utils/quotation'

/** What needs attention, worked out from data the app already has — no
 *  server of its own. Each has an id for the situation it's about (an
 *  invoice being overdue, a budget passing 80% or 100% this month…), so
 *  reading it hides it from the count until something new happens. */
export interface AppNotification {
  id: string
  kind: 'deadline' | 'overdue' | 'dueSoon' | 'notInvoiced' | 'quotation' | 'budget' | 'recurring' | 'reminder'
  tone: 'danger' | 'warning' | 'info'
  title: string
  detail: string
  /** Kept apart from `detail` so a long client name is the part cut short,
   *  never the amount ("PT SINAR JAYA ABADI … · R…"). */
  amount?: string
  href: string
}

/** An order with items and no invoice after this many days gets a nudge. */
const NOT_INVOICED_AFTER_DAYS = 3
/** An unpaid invoice due within this many days is "due soon". */
const DUE_SOON_DAYS = 3
/** An order not marked delivered with this many days or fewer to its deadline. */
const DEADLINE_SOON_DAYS = 3

/** A price offer still unanswered with this many days or fewer left. */
const QUOTATION_SOON_DAYS = 3

const READ_KEY = 'kma-notifications-read'
const loadRead = (): Set<string> => {
  try { return new Set(JSON.parse(localStorage.getItem(READ_KEY) ?? '[]') as string[]) } catch { return new Set() }
}
const saveRead = (ids: Set<string>) => {
  try { localStorage.setItem(READ_KEY, JSON.stringify([...ids])) } catch { /* storage blocked: read state lasts until reload */ }
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysBetween = (from: string, to: string) => Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000)

export function useNotifications() {
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const { data: orders = [], isSuccess: ordersReady } = orderHooks.useList()
  const { data: items = [] } = itemHooks.useList()
  const { data: invoicesRaw = [], isSuccess: invoicesReady } = invoiceHooks.useList()
  const { data: clients = [] } = clientHooks.useList()
  const { data: production = [] } = productionHooks.useList()
  const { data: operations = [] } = operationHooks.useList()
  const { data: budgets = [] } = useBudgets()
  const { data: recurring = [] } = useRecurringCosts()
  const { data: buktiKas = [] } = buktiKasHooks.useList()
  const { data: quotations = [] } = quotationHooks.useList()
  const { data: reminders = [] } = reminderHooks.useList()
  const { standings } = useOrderStandings()
  const [read, setRead] = useState<Set<string>>(loadRead)

  const list = useMemo<AppNotification[]>(() => {
    const invoices = billable(invoicesRaw as Invoice[])
    const now = new Date()
    const today = isoDay(now)
    const thisMonth = monthKey(now.getFullYear(), now.getMonth())
    const monthName = format(now, 'MMMM', { locale: dateLocale })
    const out: AppNotification[] = []

    // Reminders whose day is today, or past. Moving the day makes a new one.
    for (const r of reminders) {
      if (r.done_at || !r.due || r.due > today) continue
      const late = daysBetween(r.due, today)
      out.push({
        id: `reminder:${r.id}:${r.due}:${late ? 'late' : 'today'}`, kind: 'reminder', tone: late ? 'danger' : 'warning',
        title: r.text,
        detail: late ? t('notifications.reminderLate', { count: late }) : t('notifications.reminderToday'),
        href: '/#pengingat',
      })
    }

    // Orders near or past their deadline, not marked delivered yet. The
    // deadline is part of the id: moving it makes a new situation.
    for (const o of [...orders].sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))) {
      const left = standings.get(o.id)?.daysLeft
      if (left == null || left > DEADLINE_SOON_DAYS) continue
      out.push({
        id: `order-deadline:${o.id}:${localDay(o.deadline)}:${left < 0 ? 'late' : 'soon'}`, kind: 'deadline', tone: left < 0 ? 'danger' : 'warning',
        title: left < 0 ? t('notifications.deadlineLate', { id: o.id, count: -left })
          : left === 0 ? t('notifications.deadlineToday', { id: o.id })
          : t('notifications.deadlineSoon', { id: o.id, count: left }),
        detail: o.company ?? '',
        href: `/orders/${encodeURIComponent(o.id)}`,
      })
    }
    // Overdue invoices, most overdue first.
    // What's still owed, less instalments paid through Bukti Kas.
    for (const r of receivables(invoices, orders, clients, now, buktiKas)) {
      if (r.daysLate <= 0) continue
      out.push({
        id: `inv-overdue:${r.invoice.id}`, kind: 'overdue', tone: 'danger',
        title: t('notifications.overdue', { id: r.invoice.id, count: r.daysLate }),
        detail: r.client, amount: formatRp(r.amount),
        href: `/invoice/${encodeURIComponent(r.invoice.id)}`,
      })
    }
    // Due within a few days.
    for (const inv of invoices) {
      if (inv.status === 'paid') continue
      const due = dueOn(inv)
      if (!due || due < today) continue
      const days = daysBetween(today, due)
      if (days > DUE_SOON_DAYS) continue
      out.push({
        id: `inv-due:${inv.id}`, kind: 'dueSoon', tone: 'warning',
        title: days === 0 ? t('notifications.dueToday', { id: inv.id }) : t('notifications.dueSoon', { id: inv.id, count: days }),
        detail: inv.kepada_yth, amount: formatRp(invoiceAmount(inv, invoices)),
        href: `/invoice/${encodeURIComponent(inv.id)}`,
      })
    }
    // Orders with items but no invoice yet.
    const withItems = new Set(items.map(i => i.order_id))
    for (const o of orders) {
      // A cancelled order isn't waiting to be invoiced.
      if (!withItems.has(o.id) || !o.date || o.cancelled_at) continue
      const age = daysBetween(localDay(o.date), today)
      if (age < NOT_INVOICED_AFTER_DAYS) continue
      if (invoices.some(i => i.order_id === o.id)) continue
      out.push({
        id: `order-uninvoiced:${o.id}`, kind: 'notInvoiced', tone: 'info',
        title: t('notifications.notInvoiced', { id: o.id, count: age }),
        detail: o.company ?? '',
        href: `/orders/${encodeURIComponent(o.id)}`,
      })
    }
    // Price offers about to lapse with no answer yet: time to ask. One that
    // has lapsed is left to the list, rather than nagging for good.
    for (const q of quotations) {
      const left = quotationDaysLeft(q, now)
      if (left == null || left < 0 || left > QUOTATION_SOON_DAYS) continue
      out.push({
        id: `quotation:${q.id}:${localDay(q.valid_until)}`, kind: 'quotation', tone: 'info',
        title: left === 0 ? t('notifications.quotationToday', { id: q.id }) : t('notifications.quotationSoon', { id: q.id, count: left }),
        detail: q.company, amount: formatRp(quotationTotal(q)),
        href: `/quotations/${encodeURIComponent(q.id)}`,
      })
    }
    // Budgets past 80% or 100% this month.
    const costs = [...production.map(fromProduction), ...operations.map(fromOperation)]
    for (const u of budgetUsage(budgets, costs, thisMonth)) {
      if (u.share < 0.8) continue
      const over = u.share > 1
      const label = u.budget.category || (u.budget.scope === 'production' ? t('finance.budgets.allProduction') : t('finance.budgets.allOperations'))
      out.push({
        id: `budget:${thisMonth}:${u.budget.scope}:${u.budget.category}:${over ? 'over' : '80'}`, kind: 'budget', tone: over ? 'danger' : 'warning',
        title: over ? t('notifications.budgetOver', { label }) : t('notifications.budgetNear', { label, percent: Math.round(u.share * 100) }),
        detail: t('notifications.budgetDetail', { spent: formatRp(u.spent), budget: formatRp(u.budget.amount) }),
        href: '/finance/budgets',
      })
    }
    // Recurring costs not yet posted this month.
    const due = recurring.filter(c => c.active && (!c.last_posted || c.last_posted < thisMonth))
    if (due.length) {
      out.push({
        id: `recurring:${thisMonth}`, kind: 'recurring', tone: 'info',
        title: t('notifications.recurring', { count: due.length, month: monthName }),
        detail: formatRp(due.reduce((n, c) => n + c.price, 0)),
        href: '/finance/budgets',
      })
    }
    return out
  }, [invoicesRaw, orders, clients, items, production, operations, budgets, recurring, buktiKas, standings, t, dateLocale, quotations, reminders])

  const unread = list.filter(n => !read.has(n.id))
  const markRead = useCallback((ids: string[]) => {
    setRead(prev => {
      const next = new Set(prev)
      ids.forEach(id => next.add(id))
      // Forget ids for situations that are over (paid, posted…), once the
      // data is in, so the stored list doesn't grow forever.
      if (ordersReady && invoicesReady) {
        const live = new Set(list.map(n => n.id))
        for (const id of next) if (!live.has(id)) next.delete(id)
      }
      saveRead(next)
      return next
    })
  }, [list, ordersReady, invoicesReady])

  return { list, unread, isRead: (id: string) => read.has(id), markRead }
}
