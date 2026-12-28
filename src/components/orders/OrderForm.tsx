import { useState, useEffect, useMemo } from 'react'
import { RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/api'
import { Form, FormField, UppercaseField } from '@/components/ui'
import { orderHooks, clientHooks, clientItemHooks, clientItemPriceHooks } from '@/hooks'
import type { Client, ClientItem, Item, Order, Quotation } from '@/types'
import { todayISODate, localDay } from '@/utils/MonthUtils'
import { groupDigits } from '@/utils/NumberFormat'
import { DOC_ID_PATTERN } from '@/utils/limits'
import { formatRp } from '@/utils/money'
import { priceForYear } from '@/utils/PriceHistory'

// ─── ID auto-numbering ────────────────────────────────────────────────────
// Order IDs are "NNN/KMA/YY", numbered from 001 each year.
function suggestNextOrderId(orders: Order[]): string {
  const yy = new Date().getFullYear().toString().slice(-2)
  const pattern = new RegExp(`^(\\d+)\\/KMA\\/${yy}$`)
  const usedNumbers = orders
    .map(o => o.id.match(pattern))
    .filter((m): m is RegExpMatchArray => !!m)
    .map(m => parseInt(m[1], 10))
  const next = usedNumbers.length ? Math.max(...usedNumbers) + 1 : 1
  return `${String(next).padStart(3, '0')}/KMA/${yy}`
}

/** What a repeat order starts from: the order it repeats, and its items. */
export interface RepeatOf { order: Order; items: Item[] }

/** The items of an order, ready for a new one: each at its price in the
 *  client's catalogue for this year where that has changed, or as it was. */
function useRepeatItems(repeat: RepeatOf | null, clientId: number | null) {
  const { data: catalogue = NO_ITEMS } = clientItemHooks.useByClient(repeat ? clientId ?? undefined : undefined)
  const { data: prices } = clientItemPriceHooks.useGrouped()
  return useMemo(() => {
    if (!repeat) return { lines: [], changed: 0 }
    const year = new Date().getFullYear()
    const norm = (v: string | null) => (v ?? '').trim().toUpperCase()
    let changed = 0
    const lines = repeat.items.map(it => {
      const entry = catalogue.find(c => norm(c.item_name) === norm(it.item_name) && norm(c.size) === norm(it.size))
      const now = entry ? priceForYear(prices?.[String(entry.id)] ?? [], year)?.price : undefined
      const newPrice = now && now > 0 ? now : it.price
      if (newPrice !== it.price) changed += 1
      return { item_name: it.item_name, size: it.size ?? '', amount: it.amount, price: it.price, newPrice }
    })
    return { lines, changed }
  }, [repeat, catalogue, prices])
}
const NO_ITEMS: ClientItem[] = []
// The server's words for a number that's taken (its OrdersHandler.go).
const ORDER_EXISTS = 'An order with this ID already exists'

/** The order itself (number, client, PO, dates), for a new one, a change to
 *  one, or one whose items are saved with it: made again from an earlier
 *  order (`repeat`), or from a price offer the client agreed to. */
export function OrderForm({ editing, repeat = null, quotation = null, client, onClose, onSaved }: {
  editing: Order | null
  repeat?: RepeatOf | null
  /** The price offer it comes from, which is marked as having become it. */
  quotation?: Quotation | null
  /** A new order started from a client's page: that client, filled in. */
  client?: Client
  onClose: () => void
  /** After a change is saved, with the order as it is now (its number can
   *  have changed). */
  onSaved?: (order: Order) => void
}) {
  const { t } = useTranslation()
  const create = orderHooks.useCreate()
  const update = orderHooks.useUpdate()
  const navigate = useNavigate()
  const { data: orders = [], refetch: refetchOrders } = orderHooks.useList()
  const { data: clients = [] } = clientHooks.useList()

  // Only auto-fill/auto-refresh the ID while the user hasn't typed their
  // own value into that field — once they touch it, we back off completely
  // so we never clobber a manually-entered ID (e.g. a corrected number).
  const [idTouched, setIdTouched] = useState(false)

  // A repeat has the same client; its PO is the client's next one.
  const from = editing ?? repeat?.order ?? quotation
  const [form, setForm] = useState<Order>({
    id :        editing?.id ?? '',
    client_id:  from?.client_id ?? client?.id ?? null,
    company:    from?.company   ?? client?.client_name ?? '',
    po_number:  editing?.po_number ?? '',
    // Default new orders to today (local date: the UTC one is yesterday
    // before 07:00 in Jakarta), still editable.
    date:       editing?.date ? localDay(editing.date) : todayISODate(),
    deadline:   editing?.deadline ? localDay(editing.deadline) : '',
  })
  const { lines, changed } = useRepeatItems(repeat, form.client_id)
  const [newPrices, setNewPrices] = useState(true)
  // An offer's lines go in as agreed; a repeat's at the prices picked below.
  const priced = quotation
    ? quotation.items.map(l => ({ item_name: l.item_name.toUpperCase(), size: l.size.toUpperCase(), amount: l.amount, price: l.price }))
    : lines.map(l => ({ item_name: l.item_name, size: l.size, amount: l.amount, price: newPrices ? l.newPrice : l.price }))
  const withItems = !!(repeat || quotation)

  // Picking a client fills Company, unless it was typed by hand.
  const handleClientChange = (idStr: string) => {
    const newClientId = idStr ? Number(idStr) : null
    const newClient = clients.find(c => c.id === newClientId)
    const prevClient = clients.find(c => c.id === form.client_id)
    setForm(p => {
      const companyMatchesPrevClient = !p.company || (prevClient && p.company === prevClient.client_name)
      return {
        ...p,
        client_id: newClientId,
        company: newClient && companyMatchesPrevClient ? newClient.client_name : p.company,
      }
    })
  }

  // Suggest the next ID once orders load, until the user types one.
  useEffect(() => {
    if (!editing && !idTouched) {
      setForm(p => ({ ...p, id: suggestNextOrderId(orders) }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, editing])

  // For the plain fields (the dates); the codes use UppercaseField.
  const set = (k: keyof Order) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(prev => ({ ...prev, [k]: e.target.value }))
  }

  const setId = (value: string) => {
    setIdTouched(true)
    setForm(prev => ({ ...prev, id: value }))
  }

  // Refetch first: after a 409 the cached list may not have the order that took it.
  const resetIdSuggestion = async () => {
    setIdTouched(false)
    const { data: freshOrders } = await refetchOrders()
    setForm(p => ({ ...p, id: suggestNextOrderId(freshOrders ?? orders) }))
  }

  const idAlreadyExists = orders.some(o => o.id === form.id && o.id !== editing?.id)
  const idChanged = !!editing && form.id !== editing.id

  const handleSubmit = () => {
    if (!form.id.trim()) return
    if (!form.company?.trim()) return
    if (idAlreadyExists) return

    const payload = {
      ...form,
      id: form.id.trim(),
      date: form.date ? new Date(form.date).toISOString() : new Date().toISOString(),
      deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
    }
    if (editing) {
      update.mutate({ id: editing.id, body: payload }, { onSuccess: saved => { onClose(); onSaved?.(saved) } })
    } else {
      create.mutate({
        ...payload,
        ...(withItems ? { items: priced } : {}),
        ...(quotation ? { quotation_id: quotation.id } : {}),
        // What the workshop was told last time holds for the same goods.
        ...(repeat ? { work_notes: repeat.order.work_notes ?? null, work_designs: repeat.order.work_designs ?? null } : {}),
      }, {
        onSuccess: (newOrder) => {
          onClose()
          navigate(`/orders/${encodeURIComponent(newOrder.id)}`)
        },
        onError: (err) => {
          // Someone else took this ID first: say so and offer the next free one.
          // (Any other clash, like the offer having become an order by now,
          // is told in the server's own words by the hook.)
          if (err instanceof ApiError && err.status === 409) {
            if (err.serverMessage !== ORDER_EXISTS) return
            toast.error(t('orders.idTakenRetry'))
            resetIdSuggestion()
            return
          }
          toast.error(t('orders.createFailed'))
        },
      })
    }
  }

  const busy = create.isPending || update.isPending

  return (
    <Form onSubmit={handleSubmit} className="space-y-4">
      {withItems && (
        <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm dark:bg-navy-950">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-navy-900 dark:text-slate-50">
            <span>{t('repeatOrder.items', { count: priced.length, qty: groupDigits(String(priced.reduce((n, l) => n + l.amount, 0))) })}</span>
            <span className="font-mono font-medium tabular-nums whitespace-nowrap">{formatRp(priced.reduce((n, l) => n + l.amount * l.price, 0))}</span>
          </p>
          {changed > 0 && (
            <label className="mt-2 flex items-start gap-2 text-slate-700 dark:text-slate-300">
              <input type="checkbox" className="mt-1" checked={newPrices} onChange={e => setNewPrices(e.target.checked)} />
              <span>{t('repeatOrder.newPrices', { year: new Date().getFullYear() })}
                <span className="block text-xs text-slate-500 dark:text-slate-400">{t('repeatOrder.newPricesHint', { count: changed })}</span>
              </span>
            </label>
          )}
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{quotation ? t('quotations.convert.note', { id: quotation.id }) : t('repeatOrder.note')}</p>
        </div>
      )}
      <FormField label={t('orders.id')} required invalid={t('serverErrors.badDocId')}>
        <div className="flex items-center gap-2">
          <UppercaseField
            className="field font-mono"
            placeholder={t('orders.idPlaceholder')}
            maxLength={40}
            pattern={DOC_ID_PATTERN}
            value={form.id ?? ''}
            onChange={setId}
          />
          {!editing && (
            <button
              type="button"
              className="btn-ghost btn-sm !px-2 shrink-0"
              title={t('orders.resetIdTitle')} aria-label={t('orders.resetIdTitle')}
              onClick={resetIdSuggestion}
            >
              <RotateCcw size={14} />
            </button>
          )}
        </div>
        {idAlreadyExists ? (
          <p className="text-xs text-red-500 mt-1 dark:text-red-400">
            {t('orders.idExists')}
          </p>
        ) : idChanged ? (
          <p className="text-xs text-amber-700 mt-1 dark:text-amber-400">
            {t('orders.idRenaming', { id: editing!.id })}
          </p>
        ) : !editing ? (
          <p className="hidden text-xs text-slate-500 mt-1 dock:block dark:text-slate-400">
            {t('orders.idSuggested', { year: new Date().getFullYear() })}
          </p>
        ) : null}
      </FormField>
      <FormField label={t('orders.client')}>
        <select className="field" value={form.client_id ?? ''} onChange={e => handleClientChange(e.target.value)}>
          <option value="">{t('orders.noLinkedClient')}</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.client_name}</option>)}
        </select>
        <p className="hidden text-xs text-slate-500 mt-1 dock:block dark:text-slate-400">
          {t('orders.clientHint')}
        </p>
      </FormField>
      <FormField label={t('orders.company')} required>
        <UppercaseField className="field" placeholder={t('orders.companyPlaceholder')} value={form.company ?? ''}
          onChange={v => setForm(p => ({ ...p, company: v }))} />
      </FormField>
      <FormField label={t('orders.poNumber')}>
        <UppercaseField className="field font-mono" placeholder={t('orders.poPlaceholder')} value={form.po_number ?? ''}
          onChange={v => setForm(p => ({ ...p, po_number: v }))} />
      </FormField>
      <FormField label={t('orders.orderDate')} required>
        <input className="field" type="date" value={form.date} onChange={set('date')} />
      </FormField>
      <FormField label={t('orderStage.deadline.label')}>
        <input className="field" type="date" value={form.deadline ?? ''} onChange={set('deadline')} />
        {form.deadline && form.date && form.deadline < form.date ? (
          <p role="status" className="text-xs text-amber-700 mt-1 dark:text-amber-400">{t('orderStage.deadline.beforeOrder')}</p>
        ) : (
          <p className="hidden text-xs text-slate-500 mt-1 dock:block dark:text-slate-400">{t('orderStage.deadline.hint')}</p>
        )}
      </FormField>
      {/* Save stays clickable while a required field is empty: the save
          then says which one (see Form). A taken ID is said above already. */}
      <div className="form-actions flex gap-2 pt-2">
        <button type="submit" className="btn-primary" disabled={busy || idAlreadyExists}>
          {busy ? t('common.saving') : editing ? t('orders.updateOrder') : t('orders.createOrder')}
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Form>
  )
}
