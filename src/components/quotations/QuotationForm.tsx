import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addDays, differenceInCalendarDays } from 'date-fns'
import { PackageSearch, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { ApiError } from '@/api'
import { Form, FormField, UppercaseField } from '@/components/ui'
import { clientContactHooks, clientHooks, clientItemHooks, clientItemPriceHooks, quotationHooks } from '@/hooks'
import { useGroupedNumberField } from '@/hooks/useGroupedNumberField'
import type { ClientItem, Quotation } from '@/types'
import { localDay, todayISODate } from '@/utils/MonthUtils'
import { groupDigits, onAmountPaste } from '@/utils/NumberFormat'
import { priceForYear } from '@/utils/PriceHistory'
import { DOC_ID_PATTERN, itemNumbersProblem } from '@/utils/limits'
import { formatRp } from '@/utils/money'
import { newestQuotations, nextQuotationId } from '@/utils/quotation'

interface Line { key: number; item_name: string; size: string; amount: number; price: number }
const NO_ITEMS: ClientItem[] = []
const same = (a: string | null, b: string | null) => (a ?? '').trim().toUpperCase() === (b ?? '').trim().toUpperCase()
const isBlank = (l: Line) => !l.item_name.trim() && !l.size.trim() && !l.price

/** A price offer: who it's for, the lines and their prices, and the terms
 *  under them. A new one starts with the terms of the latest, and stays
 *  valid for as many days as that one did. */
export function QuotationForm({ editing, onClose, onSaved }: {
  editing: Quotation | null
  onClose: () => void
  /** With the quotation as saved (its number can have changed). */
  onSaved?: (q: Quotation) => void
}) {
  const { t } = useTranslation()
  const listId = useId()
  const create = quotationHooks.useCreate()
  const update = quotationHooks.useUpdate()
  const { data: quotations, refetch } = quotationHooks.useList()
  const { data: clients = [] } = clientHooks.useList()
  const nextKey = useRef(1)
  const blank = (): Line => ({ key: nextKey.current++, item_name: '', size: '', amount: 1, price: 0 })

  const [form, setForm] = useState({
    id: editing?.id ?? '',
    client_id: editing?.client_id ?? null as number | null,
    company: editing?.company ?? '',
    attention: editing?.attention ?? '',
    date: editing?.date ? localDay(editing.date) : todayISODate(),
    valid_until: editing?.valid_until ? localDay(editing.valid_until) : '',
    notes: editing?.notes ?? '',
  })
  // As it was when the form opened: `editing` keeps up with everyone else's
  // changes, and a save over one of those has to be refused.
  const [readAt] = useState(editing?.updated_at)
  const set = (p: Partial<typeof form>) => setForm(f => ({ ...f, ...p }))
  const [lines, setLines] = useState<Line[]>(() => editing?.items.length ? editing.items.map(l => ({ ...l, key: nextKey.current++ })) : [blank()])
  const setLine = (key: number, p: Partial<Line>) => setLines(ls => ls.map(l => l.key === key ? { ...l, ...p } : l))

  // The number, terms and validity of a new one, once the others are here
  // and until they're typed by hand.
  const idTouched = useRef(!!editing)
  const filled = useRef(!!editing)
  useEffect(() => {
    if (!quotations || editing) return
    if (!idTouched.current) setForm(f => ({ ...f, id: nextQuotationId(quotations, f.date) }))
    if (filled.current) return
    filled.current = true
    const last = newestQuotations(quotations)[0]
    if (!last) return
    const days = last.valid_until ? differenceInCalendarDays(new Date(last.valid_until), new Date(last.date)) : 0
    setForm(f => ({
      ...f,
      notes: f.notes || (last.notes ?? ''),
      valid_until: f.valid_until || (days > 0 ? localDay(addDays(new Date(), days).toISOString()) : ''),
    }))
  }, [quotations, editing, form.date])
  const resetId = async () => {
    idTouched.current = false
    const { data } = await refetch()
    set({ id: nextQuotationId(data ?? quotations ?? [], form.date) })
  }

  const { data: contacts = [] } = clientContactHooks.useByClient(form.client_id ?? undefined)
  const { data: catalogue = NO_ITEMS } = clientItemHooks.useByClient(form.client_id ?? undefined)
  const { data: prices } = clientItemPriceHooks.useGrouped()
  const year = form.date ? new Date(form.date).getFullYear() : new Date().getFullYear()
  const priceOf = (c: ClientItem | undefined) => (c && priceForYear(prices?.[String(c.id)] ?? [], year)?.price) || 0

  // Picking a client fills the company and who it's addressed to, unless
  // those were typed by hand.
  const autoAttention = useRef<string | null>(null)
  const pickClient = (value: string) => {
    const id = value ? Number(value) : null
    const next = clients.find(c => c.id === id)
    const before = clients.find(c => c.id === form.client_id)
    set({ client_id: id, company: next && (!form.company || form.company === before?.client_name) ? next.client_name : form.company })
  }
  useEffect(() => {
    if (editing) return
    const name = (contacts.find(c => c.is_primary) ?? contacts[0])?.name ?? ''
    setForm(f => {
      if (f.attention && f.attention !== autoAttention.current) return f
      autoAttention.current = name
      return f.attention === name ? f : { ...f, attention: name }
    })
  }, [contacts, editing])

  const addFromCatalogue = (value: string) => {
    const c = catalogue.find(x => x.id === Number(value))
    if (!c) return
    const line = { ...blank(), item_name: c.item_name.toUpperCase(), size: (c.size ?? '').toUpperCase(), price: priceOf(c) }
    setLines(ls => isBlank(ls[ls.length - 1]) ? [...ls.slice(0, -1), line] : [...ls, line])
  }
  // A line typed by hand that names a catalogue item takes its price, until
  // it has one of its own.
  const fillPrice = (l: Line) => {
    if (l.price || !l.item_name.trim()) return
    const price = priceOf(catalogue.find(c => same(c.item_name, l.item_name) && same(c.size, l.size)))
    if (price) setLine(l.key, { price })
  }
  // A new line takes the item of the one above: usually the next size.
  const listRef = useRef<HTMLDivElement>(null)
  const addLine = () => {
    const above = lines[lines.length - 1]
    setLines(ls => [...ls, above && !isBlank(above) ? { ...blank(), item_name: above.item_name, amount: above.amount, price: above.price } : blank()])
    requestAnimationFrame(() => {
      const row = listRef.current?.lastElementChild
      row?.querySelector<HTMLElement>(above && !isBlank(above) ? '[data-size]' : '[data-name]')?.focus()
    })
  }

  const names = useMemo(() => [...new Set(catalogue.map(c => c.item_name.toUpperCase()))].sort(), [catalogue])
  const kept = lines.filter(l => !isBlank(l))
  const total = kept.reduce((n, l) => n + l.amount * l.price, 0)
  const taken = !!quotations?.some(q => q.id === form.id.trim() && q.id !== editing?.id)
  const wrong = kept.some(l => !l.item_name.trim() || itemNumbersProblem(l.amount, l.price))
  const busy = create.isPending || update.isPending
  const [askLines, setAskLines] = useState(false)

  const submit = () => {
    if (taken) return
    if (!kept.length || wrong) { setAskLines(true); return }
    const body = {
      id: form.id.trim(), client_id: form.client_id, company: form.company.trim(), attention: form.attention.trim() || null,
      date: new Date(form.date || todayISODate()).toISOString(),
      valid_until: form.valid_until ? new Date(form.valid_until).toISOString() : null,
      notes: form.notes.trim() || null,
      items: kept.map(l => ({ item_name: l.item_name.trim(), size: l.size.trim(), amount: l.amount, price: l.price })),
    }
    const done = (q: Quotation) => { onClose(); onSaved?.(q) }
    if (editing) update.mutate({ id: editing.id, body: { ...body, updated_at: readAt } }, { onSuccess: done })
    else create.mutate(body, {
      onSuccess: done,
      // Someone took the number first: the next free one is filled in.
      onError: e => { if (e instanceof ApiError && e.status === 409) void resetId() },
    })
  }

  return (
    <Form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t('orders.client')}>
          <select className="field" value={form.client_id ?? ''} onChange={e => pickClient(e.target.value)}>
            <option value="">{t('orders.noLinkedClient')}</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.client_name}</option>)}
          </select>
        </FormField>
        <FormField label={t('quotations.form.number')} required invalid={t('serverErrors.badDocId')}>
          <div className="flex items-center gap-2">
            <UppercaseField className="field font-mono" maxLength={40} pattern={DOC_ID_PATTERN} value={form.id}
              onChange={v => { idTouched.current = true; set({ id: v }) }} />
            {!editing && (
              <button type="button" className="btn-ghost btn-sm !px-2 shrink-0" onClick={() => void resetId()} title={t('orders.resetIdTitle')} aria-label={t('orders.resetIdTitle')}><RotateCcw size={14} aria-hidden /></button>
            )}
          </div>
          {taken && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{t('quotations.form.numberTaken')}</p>}
        </FormField>
        <FormField label={t('orders.company')} required>
          <UppercaseField className="field" placeholder={t('orders.companyPlaceholder')} value={form.company} onChange={v => set({ company: v })} />
        </FormField>
        <FormField label={t('quotations.form.attention')}>
          <UppercaseField className="field" list={contacts.length ? `${listId}-people` : undefined} autoComplete="off" value={form.attention} onChange={v => set({ attention: v })} />
          <datalist id={`${listId}-people`}>{contacts.map(c => <option key={c.id} value={c.name.toUpperCase()}>{c.role}</option>)}</datalist>
        </FormField>
        <FormField label={t('common.date')} required>
          <input className="field" type="date" value={form.date} onChange={e => set({ date: e.target.value })} />
        </FormField>
        <FormField label={t('quotations.form.validUntil')}>
          <input className="field" type="date" value={form.valid_until} onChange={e => set({ valid_until: e.target.value })} />
          {form.valid_until && form.date && form.valid_until < form.date && <p role="status" className="mt-1 text-xs text-amber-700 dark:text-amber-400">{t('quotations.form.validBeforeDate')}</p>}
        </FormField>
      </div>

      <fieldset className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <legend className="float-left text-sm font-semibold text-navy-900 dark:text-slate-50">{t('quotations.form.items')}</legend>
          {catalogue.length > 0 && (
            <div className="relative w-full sm:w-64">
              <PackageSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden />
              <select className="field !pl-8" value="" aria-label={t('quotations.form.fromCatalogue')} onChange={e => addFromCatalogue(e.target.value)}>
                <option value="">{t('quotations.form.fromCatalogue')}</option>
                {catalogue.map(c => <option key={c.id} value={c.id}>{c.item_name}{c.size ? ` (${c.size})` : ''}{priceOf(c) ? ` · ${formatRp(priceOf(c))}` : ''}</option>)}
              </select>
            </div>
          )}
        </div>
        <datalist id={`${listId}-items`}>{names.map(n => <option key={n} value={n} />)}</datalist>
        <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_5rem_5.5rem_8.5rem_7.5rem_2.25rem] gap-2 px-0.5 pb-1 text-xs font-medium text-slate-500 dark:text-slate-400 sm:grid">
          <span>{t('orders.itemForm.itemName')}</span><span>{t('orders.itemForm.size')}</span><span className="text-right">{t('orders.itemForm.qty')}</span><span className="text-right">{t('quotations.form.price')}</span><span className="text-right">{t('orders.itemForm.subtotal')}</span><span />
        </div>
        <div ref={listRef} className="divide-y divide-slate-100 dark:divide-navy-800 sm:divide-y-0">
          {lines.map((l, i) => (
            <LineRow key={l.key} line={l} n={i + 1} names={`${listId}-items`} checked={askLines && !isBlank(l)}
              onChange={p => setLine(l.key, p)} onLeave={() => fillPrice(l)}
              onRemove={lines.length > 1 || !isBlank(l) ? () => setLines(ls => ls.length > 1 ? ls.filter(x => x.key !== l.key) : [blank()]) : undefined} />
          ))}
        </div>
        {askLines && !kept.length && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{t('quotations.form.needsItem')}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn-secondary btn-sm" onClick={addLine}><Plus size={14} aria-hidden /> {t('quotations.form.addLine')}</button>
          <span className="text-sm text-slate-500 dark:text-slate-400">{t('orders.detail.total')} <span className="ml-2 font-mono text-base font-semibold tabular-nums text-navy-900 dark:text-slate-50">{formatRp(total)}</span></span>
        </div>
      </fieldset>

      <FormField label={t('quotations.form.terms')}>
        <textarea className="field" rows={3} maxLength={5000} value={form.notes} onChange={e => set({ notes: e.target.value })} />
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('quotations.form.termsHint')}</p>
      </FormField>

      <div className="form-actions flex gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={busy || taken}>{busy ? t('common.saving') : editing ? t('quotations.form.update') : t('quotations.form.create')}</button>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Form>
  )
}

/** One offered line: a row on a computer, two rows on a phone. */
function LineRow({ line: l, n, names, checked, onChange, onLeave, onRemove }: {
  line: Line
  n: number
  names: string
  /** A save was tried: say what's missing. */
  checked: boolean
  onChange: (p: Partial<Line>) => void
  onLeave: () => void
  onRemove?: () => void
}) {
  const { t } = useTranslation()
  const price = useGroupedNumberField(l.price, p => onChange({ price: p }))
  const problem = !checked ? null : !l.item_name.trim() ? t('formCheck.required', { field: t('orders.itemForm.itemName') }) : itemNumbersProblem(l.amount, l.price)
  const name = (field: string) => `${field}, ${t('quotations.form.line', { n })}`
  return (
    <div className="py-3 first:pt-0 sm:py-1">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_5.5rem_8.5rem_7.5rem_2.25rem]" onBlur={onLeave}>
        <div className="col-span-3 flex items-center gap-1 sm:col-span-1">
          <UppercaseField data-name="" className="field" list={names} autoComplete="off" placeholder={t('orders.itemForm.itemNamePlaceholder')} aria-label={name(t('orders.itemForm.itemName'))} value={l.item_name} onChange={v => onChange({ item_name: v })} />
          {onRemove && <button type="button" className="btn-ghost shrink-0 sm:hidden" onClick={onRemove} aria-label={name(t('common.delete'))}><Trash2 size={16} aria-hidden /></button>}
        </div>
        <UppercaseField data-size="" className="field" placeholder={t('orders.itemForm.size')} aria-label={name(t('orders.itemForm.size'))} value={l.size} onChange={v => onChange({ size: v })} />
        <input className="field text-right tabular-nums" type="text" inputMode="numeric" placeholder={t('orders.itemForm.qty')} aria-label={name(t('orders.itemForm.qty'))}
          value={l.amount ? groupDigits(String(l.amount)) : ''}
          onChange={e => onChange({ amount: Number(e.target.value.replace(/\D/g, '').slice(0, 7)) })}
          onPaste={onAmountPaste(d => onChange({ amount: Number(d.slice(0, 7)) }))} />
        <input className="field text-right font-mono" type="text" inputMode="numeric" placeholder="0" aria-label={name(t('quotations.form.price'))}
          ref={price.ref} value={price.display} onChange={price.onChange} onPaste={price.onPaste} onBlur={price.onBlur} />
        <span className="hidden text-right font-mono text-sm tabular-nums text-slate-700 dark:text-slate-300 sm:block">{groupDigits(String(l.amount * l.price)) || '0'}</span>
        <span className="hidden sm:block">{onRemove && <button type="button" className="btn-ghost btn-sm !px-2" onClick={onRemove} aria-label={name(t('common.delete'))} title={t('common.delete')}><Trash2 size={14} aria-hidden /></button>}</span>
      </div>
      {problem && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{problem}</p>}
    </div>
  )
}
