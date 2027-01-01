import { useState, useEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { arrivalOrder } from '@/hooks/useCreateOnArrival'
import { useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Truck, RotateCcw, Printer, Building2, CalendarClock, CalendarDays, Camera, Check, FileText, type LucideIcon } from 'lucide-react'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { CrudPage } from '@/components/ui/CrudPage'
import { ConfirmDialog, Form, FormField, UppercaseField } from '@/components/ui'
import { FilterChips } from '@/components/ui/FilterChips'
import { mostlyOf } from '@/components/ui/garments'
import { PictureTile } from '@/components/ui/PictureTile'
import type { TileLook } from '@/components/ui/tileLook'
import { DayAway } from '@/components/delivery/DeliveryDates'
import { useOrderRemainingItems, deliveryHooks, deliveryItemHooks, orderHooks, clientHooks, clientContactHooks, useDeliveryPhotos, useOrderStandings } from '@/hooks'
import { useDeliveryDate } from '@/hooks/useDeliveryDate'
import { useListView } from '@/hooks/useListView'
import { useListYear } from '@/hooks/useListYear'
import { ShopCalendar } from '@/components/orders/ShopCalendar'
import { ViewSwitch, type ListView } from '@/components/orders/StageBar'
import { invoicesApi } from '@/api'
import { useDateLocale } from '@/i18n/dateLocale'
import type {
  Delivery, CreateDeliveryRequest, Order, Invoice,
} from '@/types'
import { PresenceDots } from '@/components/presence/Presence'
import { CompanyCell } from '@/components/ui/CompanyCell'
import { useIsMobile } from '@/hooks/useIsMobile'
import { daysFromToday, localDay, todayISODate } from '@/utils/MonthUtils'
import { docName } from '@/utils/deliveryDoc'
import { nextDocNumber, recordYear } from '@/utils/docNumber'
import type { CalendarKind } from '@/utils/shopCalendar'
import { DOC_ID_PATTERN } from '@/utils/limits'
import { groupDigits } from '@/utils/NumberFormat'

// ─── Delivery ─────────────────────────────────────────────────────────────────

// Delivery IDs follow "NN/KMA/DO/YY" or "NN/KMA/SJ/YY" (e.g. "01/KMA/DO/26").
// DO and SJ each keep their own sequence, from 01 each year.
const nextDeliveryId = (deliveries: Delivery[], type: 'DO' | 'SJ', date: string) =>
  nextDocNumber(deliveries.map(d => d.id), `/KMA/${type}/`, date, 2)

// The documents an SJ for an order carries: a kwitansi and an invoice per
// invoice raised (DP or PELUNASAN), plus COPY PO if the order has a PO.
function suggestSJDocuments(order: Order | undefined, orderInvoices: Invoice[]): { item_name: string; amount: number }[] {
  if (!order) return []
  const docs: { item_name: string; amount: number }[] = []
  orderInvoices.forEach(inv => {
    // A 0% DP is a full invoice, labelled PELUNASAN.
    const isFullInvoice = inv.type === 'dp' && (inv.down_payment ?? 0) === 0
    const suffix = inv.type === 'pelunasan' || isFullInvoice ? ' (PELUNASAN)' : ' (DP)'
    docs.push({ item_name: `ASLI KWITANSI NO. ${inv.id}`, amount: 1 })
    docs.push({ item_name: `ASLI INVOICE NO. ${inv.id}${suffix}`, amount: 1 })
  })
  if (order.po_number) {
    docs.push({ item_name: 'COPY PO', amount: 1 })
  }
  return docs
}

export function DeliveryForm({ editing, initialOrderId, onPrefilled, onClose }: {
  editing: Delivery | null
  /** Opened from an order's next step: that order is picked, filling
   *  Company, PO and Client from it, as picking it by hand would. */
  initialOrderId?: string | null
  onPrefilled?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const create = deliveryHooks.useCreate()
  const update = deliveryHooks.useUpdate()
  const createItem = deliveryItemHooks.useCreate()
  const navigate = useNavigate() 
  // If this list failed to load, the duplicate-ID check and the suggested number
  // can't be trusted; the form says so.
  const { data: deliveries = [], isError: isDeliveriesError } = deliveryHooks.useList()
  const { data: orders = [] } = orderHooks.useList()
  const { data: clients = [] } = clientHooks.useList()
  // The order's invoices, for the SJ document list.
  const { data: invoices = [] } = useQuery({
    queryKey: ['invoices'],
    queryFn: () => invoicesApi.list(),
  })

  const [type, setType] = useState<'DO' | 'SJ'>(
    editing?.id?.includes('/SJ/') ? 'SJ' : 'DO'
  )

  // Only auto-fill/auto-refresh the ID while the user hasn't typed their
  // own value — same rule as OrdersPage's idTouched, so we never clobber a
  // manually-entered ID.
  const [idTouched, setIdTouched] = useState(false)

  // Company and PO follow the picked order until typed by hand. Editing starts
  // "touched" so saved values are kept.
  const [companyTouched, setCompanyTouched] = useState(!!editing)
  const [poNumberTouched, setPoNumberTouched] = useState(!!editing)
  // Client too: an order's client fills it unless one was picked by hand.
  const [clientTouched, setClientTouched] = useState(!!editing)

  const [form, setForm] = useState<CreateDeliveryRequest>({
    id:                editing?.id                ?? '', 
    type:              editing?.type               ?? type,
    client_id:         editing?.client_id          ?? null,
    client_contact_id: editing?.client_contact_id  ?? null,
    company:           editing?.company            ?? '',
    address:           editing?.address            ?? '',
    po_number:         editing?.po_number          ?? '',
    phone_number:      editing?.phone_number       ?? '',
    contact_person:    editing?.contact_person     ?? '',
    // A new one starts on today, as Kas Bon and Bukti Kas do.
    date:              editing ? (editing.date ? localDay(editing.date) : '') : todayISODate(),
    // Only DO deliveries are tied to an order — a DO's box contents come
    // from that order's Items, capped by what's left to deliver. SJ
    // deliveries (documents) aren't order-item-constrained.
    order_id:          editing?.order_id           ?? null,
  })

  // This client's contacts, for the optional Contact picker below — only
  // fetched once a client is actually linked, same "enabled" gating as
  // ClientDetailPage's POC list.
  const { data: contacts = [], isFetched: contactsFetched } = clientContactHooks.useByClient(form.client_id ?? undefined)

  // For both the DO and SJ order selects: fill the untouched fields from the order.
  const applyOrderSelection = (newOrderId: string | null) => {
    const selectedOrder = orders.find(o => o.id === newOrderId)
    setForm(p => {
      const newClientId = !clientTouched ? (selectedOrder?.client_id ?? p.client_id) : p.client_id
      return {
        ...p,
        order_id: newOrderId,
        company: !companyTouched && selectedOrder?.company ? selectedOrder.company.toUpperCase() : p.company,
        po_number: !poNumberTouched && selectedOrder?.po_number ? selectedOrder.po_number.toUpperCase() : p.po_number,
        client_id: newClientId,
        // A contact belongs to one specific client — if the order swap
        // changed which client we're linked to, any previously-picked
        // contact no longer applies.
        client_contact_id: newClientId !== p.client_id ? null : p.client_contact_id,
      }
    })
  }

  // Picking a client fills Company (unless typed) and clears the old contact.
  const handleClientChange = (idStr: string) => {
    setClientTouched(true)
    const newClientId = idStr ? Number(idStr) : null
    const newClient = clients.find(c => c.id === newClientId)
    setForm(p => ({
      ...p,
      client_id: newClientId,
      client_contact_id: null,
      company: !companyTouched && newClient ? newClient.client_name : p.company,
    }))
  }

  // Picking a contact fills Contact Person, Phone and Address; values the contact
  // doesn't have are kept.
  const handleContactChange = (idStr: string) => {
    const newContactId = idStr ? Number(idStr) : null
    const contact = contacts.find(c => c.id === newContactId)
    setForm(p => ({
      ...p,
      client_contact_id: newContactId,
      contact_person: contact ? contact.name : p.contact_person,
      phone_number: contact?.phone_number ? contact.phone_number : p.phone_number,
      address: contact?.address ? contact.address.toUpperCase() : p.address,
    }))
  }

  // A new delivery usually goes to its client: once one is linked (from the
  // order, or picked), an empty Address takes the client's address, and the
  // client's primary contact is picked if nothing is filled in yet (what
  // is_primary is for). Both stay editable; an address typed by hand is never
  // replaced, and one filled in here follows the client if it changes. In
  // the walk-through Save just said "Alamat wajib diisi" with the client's
  // address on file.
  const autoAddress = useRef<string | null>(null)
  useEffect(() => {
    if (editing) return
    const addr = clients.find(c => c.id === form.client_id)?.address?.trim().toUpperCase() || ''
    setForm(p => {
      if (p.address?.trim() && p.address !== autoAddress.current) return p
      autoAddress.current = addr || null
      return addr === p.address ? p : { ...p, address: addr }
    })
  }, [form.client_id, clients, editing])
  const autoContactFor = useRef<number | null>(null)
  useEffect(() => {
    if (editing || !form.client_id || autoContactFor.current === form.client_id) return
    const primary = contacts.find(c => c.is_primary)
    if (!primary) return
    autoContactFor.current = form.client_id
    setForm(p => (p.client_contact_id || p.contact_person?.trim() || p.phone_number?.trim()) ? p : {
      ...p,
      client_contact_id: primary.id,
      contact_person: primary.name,
      phone_number: primary.phone_number || p.phone_number,
      address: primary.address ? primary.address.toUpperCase() : p.address,
    })
  }, [contacts, form.client_id, editing])

  // No primary contact on file: the person the order's invoice went to
  // (its Untuk) and its phone, as typed there; the contact was typed again
  // on every DO. Only into empty fields, once per order.
  const autoFromInvoice = useRef<string | null>(null)
  useEffect(() => {
    if (editing || !form.order_id || autoFromInvoice.current === form.order_id) return
    if (form.client_id && (!contactsFetched || contacts.some(c => c.is_primary))) return
    const inv = invoices
      .filter(i => i.order_id === form.order_id && i.untuk?.trim())
      .sort((a, b) => String(b.tanggal ?? '').localeCompare(String(a.tanggal ?? '')))[0]
    if (!inv) return
    autoFromInvoice.current = form.order_id
    setForm(p => (p.client_contact_id || p.contact_person?.trim()) ? p : {
      ...p,
      contact_person: inv.untuk!.trim().toUpperCase(),
      phone_number: p.phone_number?.trim() ? p.phone_number : (inv.telp?.trim() || p.phone_number),
    })
  }, [form.order_id, form.client_id, contacts, contactsFetched, invoices, editing])

  // The order it was opened for, once the orders have loaded (only once).
  const prefilled = useRef(false)
  useEffect(() => {
    if (editing || !initialOrderId || prefilled.current || !orders.some(o => o.id === initialOrderId)) return
    prefilled.current = true
    applyOrderSelection(initialOrderId)
    onPrefilled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, initialOrderId, editing])

  // Prefill the suggested ID for brand-new deliveries once the list is
  // available, and re-suggest whenever the type toggle changes (DO and SJ
  // have separate sequences) — as long as the user hasn't typed their own.
  useEffect(() => {
    if (!editing && !idTouched) {
      setForm(p => ({ ...p, id: nextDeliveryId(deliveries, type, p.date) }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveries, editing, type, form.date])

  const resetIdSuggestion = () => {
    setIdTouched(false)
    setForm(p => ({ ...p, id: nextDeliveryId(deliveries, type, p.date) }))
  }

  const idAlreadyExists = deliveries.some(d => d.id === form.id && d.id !== editing?.id)

  // For the plain fields (Date, Phone); the text fields use UppercaseField.
  const setStr = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(p => ({ ...p, [k]: e.target.value }))
  }

  const setCompany = (value: string) => { setCompanyTouched(true); setForm(p => ({ ...p, company: value })) }
  const setPoNumber = (value: string) => { setPoNumberTouched(true); setForm(p => ({ ...p, po_number: value })) }
  const setAddress = (value: string) => setForm(p => ({ ...p, address: value }))
  const setContactPerson = (value: string) => setForm(p => ({ ...p, contact_person: value }))

  const idPlaceholder = type === 'DO' ? '01/KMA/DO/26' : '01/KMA/SJ/26'

  // An order whose items are all on a DO already: said once it's picked, and
  // asked on saving (the second DO was made without a word, and empty).
  const contents = useOrderRemainingItems(!editing && type === 'DO' ? form.order_id : null)
  const allSent = contents.length > 0 && contents.every(i => i.remaining === 0)
  const sentOn = allSent ? deliveries.filter(d => d.order_id === form.order_id && d.type === 'DO').map(d => d.id).join(', ') : ''
  const [askAllSent, setAskAllSent] = useState(false)

  const handleSubmit = (sure = false) => {
      if (!form.id.trim()) return
      if (idAlreadyExists) return
      if (type === 'DO' && !form.order_id) return
      if (!form.company?.trim()) return
      if (!form.address?.trim()) return
      if (!form.date) return
      if (allSent && !sure) { setAskAllSent(true); return }
      const payload = {
        ...form,
        id: form.id.trim(),
        date: new Date(form.date).toISOString()
      }
      if (editing) {
        update.mutate({ id: editing.id, body: payload }, { onSuccess: onClose })
      } else {
        create.mutate(payload, {
          onSuccess: async (newDelivery) => {
            if (type === 'SJ' && form.order_id) {
              const linkedOrder = orders.find(o => o.id === form.order_id)
              const orderInvoices = invoices.filter(inv => inv.order_id === form.order_id)
              const docs = suggestSJDocuments(linkedOrder, orderInvoices)
              let added = 0
              try {
                // One at a time, so the documents keep their Kwitansi → Invoice → PO order.
                for (const doc of docs) {
                  await createItem.mutateAsync({
                    delivery_id: newDelivery.id,
                    item_name: doc.item_name,
                    size: null,
                    amount: doc.amount,
                    box_number: 1,
                  })
                  added++
                }
              } catch {
                toast.error(t('qShell.delivery.partialDocs', { added, total: docs.length, id: newDelivery.id }))
              }
            }
            onClose()
            navigate(`/delivery/${encodeURIComponent(newDelivery.id)}`)
          }
        })
      }
    }

  const busy = create.isPending || update.isPending

  return (<>
    {askAllSent && <ConfirmDialog message={t('nothingLeft.ask', { order: form.order_id, docs: sentOn })} confirmLabel={t('nothingLeft.make')} onConfirm={() => { setAskAllSent(false); handleSubmit(true) }} onCancel={() => setAskAllSent(false)} />}
    <Form onSubmit={() => handleSubmit()} className="space-y-4">
      {/* Type selector */}
      {!editing && (
        // Two cards side by side, each with what it's for: the dropdown's
        // long option ("DO — Delivery Order (pengiriman barang, per dus)")
        // was cut off on a phone.
        <fieldset>
          <legend className="field-label">{t('delivery.form.deliveryType')}<span className="text-red-500 ml-0.5">*</span></legend>
          <div className="grid grid-cols-2 gap-2">
            {(['DO', 'SJ'] as const).map(v => (
              <label key={v} className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy-400 ${type === v
                ? 'border-navy-600 bg-navy-50 dark:border-navy-300 dark:bg-white/10'
                : 'border-slate-200 hover:bg-slate-50 dark:border-navy-700 dark:hover:bg-white/5'}`}>
                <input type="radio" name="delivery-type" value={v} className="sr-only" checked={type === v} onChange={() => {
                  setType(v)
                  setForm(p => ({ ...p, type: v, order_id: v === 'SJ' ? null : p.order_id }))
                }} />
                <span className="text-sm font-semibold text-navy-900 dark:text-slate-50">{v === 'DO' ? 'Delivery Order' : 'Surat Jalan'}</span>
                <span className="text-xs text-slate-600 dark:text-slate-300">{t(v === 'DO' ? 'delivery.form.doFor' : 'delivery.form.sjFor')}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {type === 'DO' && (
        <FormField label={t('delivery.form.order')} required>
          <select
            className="field"
            value={form.order_id ?? ''}
            onChange={e => applyOrderSelection(e.target.value || null)}
          >
            <option value="">{t('delivery.form.selectOrder')}</option>
            {orders.filter(o => !o.cancelled_at || o.id === form.order_id).map(o => <option key={o.id} value={o.id}>{o.id} — {o.company}</option>)}
          </select>
          {allSent ? (
            <p role="status" className="text-sm text-amber-700 mt-1.5 dark:text-amber-400">{t('nothingLeft.note', { docs: sentOn })}</p>
          ) : <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
            {t('delivery.form.doOrderHint')}
          </p>}
        </FormField>
      )}

      {type === 'SJ' && (
        <FormField label={t('delivery.form.orderOptional')}>
          <select
            className="field"
            value={form.order_id ?? ''}
            onChange={e => applyOrderSelection(e.target.value || null)}
          >
            <option value="">{t('delivery.form.noLinkedOrder')}</option>
            {orders.filter(o => !o.cancelled_at || o.id === form.order_id).map(o => <option key={o.id} value={o.id}>{o.id} — {o.company}</option>)}
          </select>
          {form.order_id ? (() => {
            const linkedOrder = orders.find(o => o.id === form.order_id)
            const orderInvoices = invoices.filter(inv => inv.order_id === form.order_id)
            const preview = suggestSJDocuments(linkedOrder, orderInvoices)
            return preview.length > 0 ? (
              <div className="text-xs text-slate-500 mt-1.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 dark:text-slate-400 dark:bg-navy-950 dark:border-navy-700">
                {t('delivery.form.willAutoAdd')}
                <ul className="mt-1 space-y-0.5">
                  {preview.map(doc => <li key={doc.item_name} className="font-mono">· {doc.item_name}</li>)}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-amber-700 mt-1 dark:text-amber-400">
                {t('delivery.form.noInvoicesNoAutoAdd')}
              </p>
            )
          })() : (
            <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
              {t('delivery.form.sjOrderHint')}
            </p>
          )}
        </FormField>
      )}

      {/* The day beside the number: with the order, it's what a delivery is
          about, and it was near the bottom, past the client and address. */}
      <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
        <FormField label={type === 'DO' ? t('delivery.form.doNumber') : t('delivery.form.sjNumber')} required invalid={t('serverErrors.badDocId')}>
          <div className="flex items-center gap-2">
            <UppercaseField
              className="field font-mono"
              placeholder={t('qShell.delivery.idPlaceholder', { id: idPlaceholder })}
              readOnly={!!editing}
              maxLength={40}
              pattern={DOC_ID_PATTERN}
              value={form.id}
              onChange={v => { setIdTouched(true); setForm(p => ({ ...p, id: v })) }}
            />
            {!editing && (
              <button
                type="button"
                className="btn-ghost btn-sm !px-2 shrink-0"
                title={t('delivery.form.resetIdTitle')} aria-label={t('delivery.form.resetIdTitle')}
                onClick={resetIdSuggestion}
              >
                <RotateCcw size={14} />
              </button>
            )}
          </div>
          {isDeliveriesError ? (
            <p className="text-xs text-amber-700 mt-1 dark:text-amber-400">
              {t('delivery.form.idUnverified')}
            </p>
          ) : idAlreadyExists ? (
            <p className="text-xs text-red-500 mt-1">
              {t('delivery.form.idExists')}
            </p>
          ) : !editing ? (
            <p className="hidden text-xs text-slate-500 mt-1 dock:block dark:text-slate-400">
              {t('delivery.form.idSuggested', { type, year: new Date().getFullYear() })}
            </p>
          ) : null}
        </FormField>
        <FormField label={t('delivery.form.deliveryDate')} required>
          <input className="field" type="date" min="2000-01-01" max="2100-12-31"
            value={form.date} onChange={setStr('date')} />
        </FormField>
      </div>

      <FormField label={t('delivery.form.client')}>
        <select className="field" value={form.client_id ?? ''} onChange={e => handleClientChange(e.target.value)}>
          <option value="">{t('delivery.form.noLinkedClient')}</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.client_name}</option>)}
        </select>
        <p className="hidden text-xs text-slate-500 mt-1 dock:block dark:text-slate-400">
          {form.order_id
            ? t('delivery.form.clientHintFromOrder')
            : t('delivery.form.clientHint')}
        </p>
      </FormField>

      {form.client_id && contacts.length > 0 && (
        <FormField label={t('delivery.form.contactOptional')}>
          <select className="field" value={form.client_contact_id ?? ''} onChange={e => handleContactChange(e.target.value)}>
            <option value="">{t('delivery.form.noSpecificContact')}</option>
            {contacts.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}{c.role ? ` — ${c.role}` : ''}{c.is_primary ? ` (${t('delivery.form.primary')})` : ''}
              </option>
            ))}
          </select>
          <p className="hidden text-xs text-slate-500 mt-1 dock:block dark:text-slate-400">
            {t('delivery.form.contactHint')}
          </p>
        </FormField>
      )}

      <FormField label={t('delivery.form.companyLabel')} required>
        <UppercaseField className="field" placeholder={t('delivery.form.companyPlaceholder')}
          value={form.company ?? ''} onChange={setCompany} />
      </FormField>

      <FormField label={t('delivery.form.address')} required>
        <UppercaseField className="field" placeholder={t('delivery.form.addressPlaceholder')}
          value={form.address} onChange={setAddress} />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {type === 'DO' && (
          <FormField label={t('delivery.form.poNumber')}>
            <UppercaseField className="field font-mono" placeholder={t('orders.poPlaceholder')}
              value={form.po_number ?? ''} onChange={setPoNumber} />
          </FormField>
        )}
        <FormField label={t('delivery.form.contactPerson')}>
          <UppercaseField className="field" placeholder={t('delivery.form.contactPersonPlaceholder')}
            value={form.contact_person ?? ''} onChange={setContactPerson} />
        </FormField>
        <FormField label={t('delivery.form.phoneNumber')}>
          <input className="field font-mono" type="tel" inputMode="tel" autoComplete="off" placeholder={t('common.example', { example: '0812 3456 7890' })}
            value={form.phone_number ?? ''} onChange={setStr('phone_number')} />
        </FormField>
      </div>

      {!editing && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {type === 'DO'
            ? t('delivery.form.doNoteAfterCreate')
            : t('delivery.form.sjNoteAfterCreate')}
        </p>
      )}

      {/* Save stays clickable while a required field is empty: the save
          then says which one (see Form). */}
      <div className="form-actions flex gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={busy || idAlreadyExists}>
          {busy ? t('common.saving') : editing ? t('delivery.form.updateDelivery') : (type === 'DO' ? t('delivery.form.createDeliveryOrder') : t('delivery.form.createSuratJalan'))}
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Form>
  </>)
}

const VIEWS: ListView[] = ['list', 'calendar']
// The delivery calendar is of deliveries; Orders' has the deadlines and dues.
const ONLY_DELIVERIES: CalendarKind[] = ['delivery']
const NO_INVOICES: Invoice[] = []
const NO_DELIVERIES: Delivery[] = []

type Near = 'passed' | 'today' | 'coming'
const NEAR: Near[] = ['passed', 'today', 'coming']
const WHEN_LOOK: Record<Near, { look: TileLook; icon: LucideIcon }> = {
  passed: { look: 'gold', icon: CalendarClock },
  today: { look: 'navy', icon: Truck },
  coming: { look: 'sky', icon: CalendarDays },
}

export function DeliveryPage() {
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const { data, isLoading, isError, refetch } = deliveryHooks.useList()
  const del = deliveryHooks.useDelete()
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  // Reached from an order's next step: the new DO is for that order. Read on
  // the first render, before the arrival state is dropped; used once.
  const location = useLocation()
  const [forOrder, setForOrder] = useState(() => arrivalOrder(location.state))
  // Newest first, like Orders: the list came oldest first, so the delivery
  // just made was at the very bottom (past "Show more" once there are 100).
  // What's in each: pieces and boxes, from its lines.
  const { data: lines } = deliveryItemHooks.useList()
  const contents = useMemo(() => {
    const m = new Map<string, { qty: number; boxes: Set<number> }>()
    for (const l of lines ?? []) {
      const c = m.get(l.delivery_id) ?? { qty: 0, boxes: new Set<number>() }
      c.qty += l.amount
      if (l.box_number) c.boxes.add(l.box_number)
      m.set(l.delivery_id, c)
    }
    return m
  }, [lines])
  // Which have a photo of the signed paper: those without are the ones to
  // still ask the driver for.
  const photos = useDeliveryPhotos()
  const signed = (r: Delivery) => {
    const n = photos.get(r.id)?.length
    if (!n) return null
    const label = t('deliveryPhotos.has', { count: n })
    return <span className="ml-1.5 inline-flex align-[-2px] text-green-700 dark:text-green-400" title={label}><Camera size={13} aria-hidden /><span className="sr-only">{label}</span></span>
  }
  const inside = (r: Delivery) => {
    const c = contents.get(r.id)
    return c?.qty ? { pcs: t('delivery.list.pcs', { qty: groupDigits(String(c.qty)) }), boxes: c.boxes.size ? t('delivery.list.boxes', { count: c.boxes.size }) : null } : null
  }
  const moving = useDeliveryDate()
  // Where each stands by its day: today, still to come, or its day has gone
  // by with the order not marked delivered, so either it arrived or the trip
  // moved. Only the order's latest DO, and only once everything is on one:
  // the first of two is meant to be in the past.
  const { standings, ready } = useOrderStandings()
  const { data: orders = [] } = orderHooks.useList()
  const [view, setView] = useListView('/delivery', VIEWS)
  const calendar = view === 'calendar'
  const [when, setWhen] = useState<Near | 'all'>('all')
  const whenOf = (d: Delivery): Near | null => {
    if (!d.date) return null
    const away = daysFromToday(d.date)
    if (away >= 0) return away === 0 ? 'today' : 'coming'
    const s = d.type === 'DO' && d.order_id ? standings.get(d.order_id) : undefined
    return s?.stage === 'delivering' && s.shipped >= s.ordered && s.ordered > 0 && s.shipDay === localDay(d.date) ? 'passed' : null
  }
  const all = useMemo(() => data && [...data].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id.localeCompare(a.id)), [data])
  // This year's, and last year's that are still on their way.
  const { rows: sorted, years } = useListYear(all ?? NO_DELIVERIES, {
    yearOf: d => recordYear(d.date, d.id),
    open: d => whenOf(d) != null || (d.type === 'DO' && !!d.order_id && standings.get(d.order_id)?.stage === 'delivering'),
    carriedName: year => t('years.carried.deliveries', { year }),
  })
  const tally = { today: 0, coming: 0, passed: 0 }
  for (const d of sorted) { const w = whenOf(d); if (w) tally[w]++ }
  const chips = NEAR.filter(w => tally[w] || w === when)
  // What's coming reads soonest first; everything else, newest first.
  const picked = when === 'all' ? sorted : sorted.filter(d => whenOf(d) === when)
  const rows = when === 'coming' ? [...picked].reverse() : picked
  const day = (d: string) => format(new Date(d), 'dd MMM yyyy', { locale: dateLocale })
  /** The date, with how near it is when that matters. */
  const dayCell = (r: Delivery) => {
    if (!r.date) return '—'
    const w = whenOf(r)
    if (!w) return <span className="whitespace-nowrap">{day(r.date)}</span>
    return (
      <span className="inline-block xl:block">
        <span className="whitespace-nowrap">{day(r.date)}</span>
        <span className={`text-xs font-medium xl:block ${w === 'passed' ? 'text-amber-700 dark:text-amber-400' : w === 'today' ? 'text-navy-900 dark:text-slate-50' : 'text-slate-500 dark:text-slate-400'}`}>
          <span className="xl:hidden"> · </span>{w === 'passed' ? t('deliveryDate.notMarked') : <DayAway days={daysFromToday(r.date)} />}
        </span>
      </span>
    )
  }

  // A phone's row: what's in it, blue on its way, green once its order has
  // arrived, amber when its day has gone by with nobody saying so.
  const arrived = new Set(orders.filter(o => o.delivered_at).map(o => o.id))
  const picture = (r: Delivery, size?: number) => {
    const own = (lines ?? []).filter(l => l.delivery_id === r.id)
    const [look, sign] = r.type !== 'DO' ? ['sand', FileText] as const
      : r.order_id && arrived.has(r.order_id) ? ['sage', Check] as const
      : whenOf(r) === 'passed' ? ['gold', CalendarClock] as const : ['sky', Truck] as const
    return <PictureTile name={r.type !== 'DO' ? 'quote' : own.length ? mostlyOf(own) : 'box'} look={look} mark={sign} size={size} />
  }

  return (<>
    <CrudPage<Delivery>
      title={t('delivery.title')}
      icon={Truck}
      phoneCard
      tableLead
      phoneLead={picture}
      phoneGroup={r => r.date ? format(new Date(r.date), 'MMMM yyyy', { locale: dateLocale }) : t('delivery.columns.date')}
      data={calendar ? all : rows}
      years={calendar ? undefined : years}
      isLoading={isLoading || ((calendar || years.options.length > 1) && !ready)}
      isError={isError}
      onRetry={refetch}
      // The number too ("SJ", "05/KMA/DO"): it's what's on the paper.
      searchKeys={['id', 'order_id', 'company', 'address', 'contact_person', 'po_number']}
      switcher={all?.length ? <ViewSwitch compact={isMobile} views={VIEWS} value={view} onChange={setView} /> : undefined}
      subBar={!calendar && chips.length ? (
          <FilterChips label={t('deliveryDate.filter')} value={when} all="all" onChange={setWhen}
            chips={[{ value: 'all', label: t('deliveryDate.all'), count: sorted.length },
              ...chips.map(w => ({ ...WHEN_LOOK[w], value: w, label: t(`deliveryDate.when.${w}`), count: tally[w], title: t(`deliveryDate.whenHints.${w}`), urgent: w === 'passed' }))]} />
        ) : undefined}
      // One looked up by number or name is shown as a row (see Orders).
      searchAsList={calendar}
      view={calendar ? list => <ShopCalendar orders={orders} deliveries={list} invoices={NO_INVOICES} standings={standings} kinds={ONLY_DELIVERIES} /> : undefined}
      emptyFilter={!calendar && when !== 'all' ? { title: t('deliveryDate.noneNow'), action: t('deliveryDate.showAll'), onAction: () => setWhen('all') } : null}
      columns={[
        // The contact sits under the company. Below 1280px the date is left
        // out as a column too, and sits under the number.
        { header: t('delivery.columns.deliveryId'),     key: 'id', card: 'meta',             render: r => <>
            <span className="whitespace-nowrap"><span className="id-chip">{r.id}</span>{signed(r)}<PresenceDots kind="delivery" id={r.id} /></span>
            {!isMobile && r.date && <span className="until-xl text-xs text-slate-500 dark:text-slate-400">{dayCell(r)}</span>}
          </> },
        // Phones only, in search results' sheet: the number says it too.
        { header: t('qShell.delivery.type'), key: 'type', card: 'sheet', mobileOnly: true, render: r => (
            <span className={`badge ${r.type === 'SJ' ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' : 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400'}`}
              title={r.type === 'SJ' ? t('delivery.suratJalan') : t('delivery.deliveryOrder')}>
              {r.type === 'SJ' ? 'SJ' : 'DO'}
            </span>
          ) },
        // The client link sits beside the name, as on Orders, rather than in a
        // column of its own that took width from the address.
        { header: t('delivery.columns.company'),         key: 'company', card: 'title',        cardRender: r => r.company || '—', render: r => <>
            <CompanyCell name={r.company} clientId={isMobile ? null : r.client_id} label={t('delivery.viewClientRecord')} className="xl:min-w-[11rem]" />
            {(r.contact_person || r.phone_number) && <span className="block text-xs text-slate-500 dark:text-slate-400">{[r.contact_person, r.phone_number].filter(Boolean).join(' · ')}</span>}
          </> },
        { header: t('delivery.columns.client'),          key: 'client_id',      secondary: true, mobileOnly: true, sortValue: false, render: r => r.client_id ? (
            <button
              onClick={(e) => { e.stopPropagation(); navigate(`/clients/${r.client_id}`) }}
              // An icon, as on Orders: "View →" on every row made this one
              // of the widest columns, squeezing the address onto three lines.
              className="btn-ghost btn-sm !px-2 text-navy-600 dark:text-navy-300"
              title={t('delivery.viewClientRecord')}
              aria-label={t('delivery.viewClientRecord')}
            >
              <Building2 size={14} />
            </button>
          // A dash, as in the orders list: the words took the narrow
          // column to two lines and the row with it.
          ) : <span className="text-slate-500 dark:text-slate-400" title={t('delivery.notLinked')}><span aria-hidden>—</span><span className="sr-only">{t('delivery.notLinked')}</span></span> },
        // Which order it's for (with its PO), and how much is in it.
        { header: t('delivery.list.order'), key: 'order_id', card: 'sheet', render: r => r.order_id ? (
            <span className="block">
              <Link to={`/orders/${encodeURIComponent(r.order_id)}`} className="id-chip rounded hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 dark:focus-visible:outline-gold-400">{r.order_id}</Link>
              {r.po_number && <span className="block max-w-[8rem] truncate text-xs text-slate-500 dark:text-slate-400" title={r.po_number}>PO {r.po_number}</span>}
            </span>
          ) : r.po_number ? <span className="block max-w-[8rem] truncate text-xs text-slate-500 dark:text-slate-400" title={r.po_number}>PO {r.po_number}</span> : <span className="text-slate-400 dark:text-slate-500">—</span> },
        { header: t('delivery.list.contents'), key: 'contents', card: 'meta', align: 'right', sortValue: r => contents.get(r.id)?.qty ?? 0,
          cardRender: r => inside(r)?.pcs ?? null,
          render: r => { const c = inside(r); return c
            ? <span className="block text-right whitespace-nowrap tabular-nums">{c.pcs}{c.boxes && <span className="block text-xs text-slate-500 dark:text-slate-400">{c.boxes}</span>}</span>
            : <span className="text-xs lg:whitespace-nowrap text-slate-500 dark:text-slate-400">{lines ? t('delivery.list.empty') : ''}</span> } },
        { header: t('delivery.columns.address'),         key: 'address', card: 'sheet', wideOnly: 'lg', render: r => <span className="block text-slate-600 xl:min-w-[10rem] table-clamp-3 dark:text-slate-300" title={r.address}>{r.address}</span> },
        { header: t('delivery.columns.date'),            key: 'date', card: 'badge',           wideOnly: 'xl', render: dayCell,
          // Its day, in amber once it has gone by and nobody has said it arrived.
          cardRender: r => r.date ? <span className={whenOf(r) === 'passed' ? 'font-medium text-amber-700 dark:text-amber-400' : ''}>{format(new Date(r.date), 'EEE, d MMM', { locale: dateLocale })}</span> : null },
      ]}
      formTitle={e => e ? t('delivery.formTitleEdit') : t('delivery.formTitleNew')}
      renderForm={(editing, onClose) => <DeliveryForm editing={editing} initialOrderId={editing ? null : forOrder} onPrefilled={() => setForOrder(null)} onClose={onClose} />}
      onDelete={id => del.mutate(id)}
      deleteMessage={r => t('delivery.deleteConfirm', { id: r.id })}
      undoDeletes
      rowHref={row => `/delivery/${encodeURIComponent(row.id)}`}
      rowActions={row => {
        const doc = docName(row.type)
        return (
          <>
            <button className="btn-ghost btn-sm !px-2" onClick={() => moving.ask(row)}
              title={t('deliveryDate.changeOf', { doc })} aria-label={t('deliveryDate.changeOf', { doc })}>
              <CalendarClock className="w-3.5 h-3.5" />
            </button>
            <button
              className="btn-ghost btn-sm !px-2"
              onClick={() => navigate(`/delivery/${encodeURIComponent(row.id)}/print`)}
              title={t('delivery.printDoc', { doc })} aria-label={t('delivery.printDoc', { doc })}>
              <Printer className="w-3.5 h-3.5" />
            </button>
          </>
        )
      }}
    />
    {moving.dialog}
  </>)
}