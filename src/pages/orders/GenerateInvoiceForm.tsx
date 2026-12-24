import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Trans, useTranslation } from 'react-i18next'
import { RotateCcw, Building2 } from 'lucide-react'
import { ConfirmDialog, Form, FormField, UppercaseField } from '@/components/ui'
import { formatRp } from '@/utils/money'
import { invoiceAmount } from '@/utils/invoiceAmount'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { invoicesApi, ApiError } from '@/api'
import { invoiceHooks, clientHooks, clientContactHooks, buktiKasHooks } from '@/hooks'
import { useIsDirty, useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import type { Order, Item, Invoice, CreateInvoiceRequest, UpdateInvoiceRequest } from '@/types'
import { useGroupedNumberField } from '@/hooks/useGroupedNumberField'
import { friendlyError } from '@/utils/friendlyError'
import { todayISODate, localDay } from '@/utils/MonthUtils'
import { DOC_ID_PATTERN } from '@/utils/limits'

// "NNN/KMA/YY" for this year. Older invoices may carry a ".N" suffix
// ("076.1/KMA/26"); the scan allows it, new suggestions never use it.
function suggestNextInvoiceId(invoices: Invoice[]): string {
  const yy = new Date().getFullYear().toString().slice(-2)
  const pattern = new RegExp(`^(\\d+)(?:\\.\\d+)?\\/KMA\\/${yy}$`)
  const usedNumbers = invoices
    .map(inv => inv.id.match(pattern))
    .filter((m): m is RegExpMatchArray => !!m)
    .map(m => parseInt(m[1], 10))
  const next = usedNumbers.length ? Math.max(...usedNumbers) + 1 : 1
  return `${String(next).padStart(3, '0')}/KMA/${yy}`
}

interface Props {
  order: Order
  items: Item[]
  existingInvoice: Invoice | null
  // Which invoice this is, from the button clicked on the order. 'cod' is saved
  // as a 'dp' invoice with a 0% down payment: the app's "full invoice".
  forcedType: 'dp' | 'pelunasan' | 'cod'
  // A new Pelunasan copies the client and production details from the DP invoice.
  prefillFrom?: Invoice | null
  // The order's client, if linked: fills Alamat and offers its contacts.
  clientId: number | null
  onClose: () => void
}

// MULAI PRODUKSI's default: after the D/P for a DP invoice, after the PO
// for one paid in one go (COD).
const START_AFTER_DP = 'Setelah D/P sudah di terima'
const START_AFTER_PO = 'Setelah PO di terima'

export function GenerateInvoiceForm({ order, items, existingInvoice, forcedType, prefillFrom, clientId, onClose }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  // If this list failed to load, the duplicate-ID check and the suggested number
  // can't be trusted; the form says so (the backend still rejects duplicates).
  const { data: invoices = [], isError: isInvoicesError, refetch: refetchInvoices } = invoiceHooks.useList()

  // Only fetched for a linked client (0 never matches, and disables the query).
  const { data: client } = clientHooks.useGet(clientId ?? 0)
  const { data: contacts = [] } = clientContactHooks.useByClient(clientId ?? undefined)

  const total = items.reduce((s, i) => s + i.sub_total, 0)
  // Paid by a Bukti Kas line: its paid date follows that Bukti Kas.
  const { data: buktiKas = [] } = buktiKasHooks.useList()
  const paidVia = existingInvoice ? buktiKas.find(b => b.invoice_id === existingInvoice.id)?.header_id ?? null : null
  // Lines paying it but not all of it yet: an instalment, not "paid by".
  const leftAfterLines = paidVia && existingInvoice?.status === 'unpaid' ? stillOwed(existingInvoice, invoices, paidByLines(buktiKas)) : null

  // A string while editing, so the field can be emptied. COD starts at 0%,
  // a DP at 50%.
  const [dpPercent, setDpPercent] = useState(() => {
    if (existingInvoice && existingInvoice.total > 0) {
      return String(Math.round(((existingInvoice.down_payment ?? 0) / existingInvoice.total) * 100))
    }
    return forcedType === 'cod' ? '0' : '50'
  })
  const dpPercentNum = Math.min(100, Number(dpPercent) || 0)

  const [form, setForm] = useState({
    id:             existingInvoice?.id             ?? '',
    order_id:       order.id,
    // 'cod' is saved as 'dp'.
    type:           forcedType === 'cod' ? 'dp' : forcedType,
    kepada_yth:     existingInvoice?.kepada_yth     ?? prefillFrom?.kepada_yth     ?? order.company ?? '',
    untuk:          existingInvoice?.untuk          ?? prefillFrom?.untuk          ?? '',
    alamat:         existingInvoice?.alamat         ?? prefillFrom?.alamat         ?? '',
    email:          existingInvoice?.email          ?? prefillFrom?.email          ?? '',
    telp:           existingInvoice?.telp           ?? prefillFrom?.telp           ?? '',
    // A COD invoice has no D/P to wait for: production starts on the PO.
    start_produksi: existingInvoice?.start_produksi ?? prefillFrom?.start_produksi ?? (forcedType === 'cod' ? START_AFTER_PO : START_AFTER_DP),
    lama_produksi:  existingInvoice?.lama_produksi  ?? prefillFrom?.lama_produksi  ?? '2 - 3 Minggu Hari Kerja (Senin - Jumat)',
    total:          total,
    // A new Pelunasan takes its DP invoice's discount: the DP's paper
    // already printed PELUNASAN less it, and the Pelunasan billed it all.
    discount:       existingInvoice?.discount       ?? prefillFrom?.discount       ?? 0,
    tanggal:        existingInvoice?.tanggal
                      ? localDay(existingInvoice.tanggal)
                      : todayISODate(),
    due_date:       existingInvoice?.due_date
                      ? localDay(existingInvoice.due_date)
                      : '',
    paid_date:      existingInvoice?.paid_date
                      ? localDay(existingInvoice.paid_date)
                      : '',
    status:         existingInvoice?.status         ?? 'unpaid',
  })

  const [idTouched, setIdTouched] = useState(false)
  // The picked contact, only to keep the select controlled.
  const [contactId, setContactId] = useState<number | ''>('')

  // A new invoice with an empty Alamat takes the client's address once it loads.
  useEffect(() => {
    if (!existingInvoice && !prefillFrom && !form.alamat && client?.address) {
      setForm(p => (p.alamat ? p : { ...p, alamat: client.address!.toUpperCase() }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, existingInvoice, prefillFrom])

  // Picking a contact fills Untuk, Telp, Email and (the contact's own) Alamat;
  // fields the contact has no value for are kept.
  const handleContactChange = (idStr: string) => {
    const id = idStr ? Number(idStr) : ''
    setContactId(id)
    const contact = contacts.find(c => c.id === id)
    if (!contact) return
    setForm(p => ({
      ...p,
      untuk: contact.name,
      telp: contact.phone_number ?? p.telp,
      email: contact.email ?? p.email,
      alamat: contact.address ? contact.address.toUpperCase() : p.alamat,
    }))
  }

  // A new invoice starts with the client's primary contact picked (Untuk,
  // Telp, Email), as a new delivery does; Untuk was required yet empty.
  const primaryPicked = useRef(false)
  useEffect(() => {
    if (existingInvoice || prefillFrom || primaryPicked.current || form.untuk.trim() || contactId) return
    const primary = contacts.find(c => c.is_primary)
    if (!primary) return
    primaryPicked.current = true
    handleContactChange(String(primary.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, existingInvoice, prefillFrom])

  // A Pelunasan takes what the DP invoice collected — prefillFrom is always
  // the current DP invoice (see OrderDetailPage), so this stays live even when
  // editing an existing Pelunasan whose own stored down_payment is a snapshot
  // from when it was created or last saved and may have since gone stale if
  // the DP invoice was corrected afterwards. Only falls back to the Pelunasan's
  // own value if its DP invoice can't be found at all.
  const alreadyPaidAmount = forcedType === 'pelunasan'
    ? (prefillFrom?.down_payment ?? existingInvoice?.down_payment ?? 0)
    : 0

  const downPayment = forcedType === 'pelunasan'
    ? Math.min(alreadyPaidAmount, form.total)
    : Math.round(form.total * (dpPercentNum / 100))
  const remaining = form.total - downPayment
  // Never negative: a discount bigger than what's left floors it at 0, with a warning.
  // form.discount is always a clean number here: useFormattedNumberField's onChange
  // already sanitizes it (Number(...) || 0) before it ever reaches form state.
  const arRaw = remaining - form.discount
  const ar = Math.max(0, arRaw)
  const discountExceedsRemaining = arRaw < 0

  // The total is always the order's items' sum: the server sets it so on
  // every save and every item change (syncOrderInvoices), so a number typed
  // here was replaced, quietly. It follows items that change while the form
  // is open, too.
  useEffect(() => {
    setForm(p => (p.total === total ? p : { ...p, total }))
  }, [total])

  // Suggest the next number for a new invoice, until the user types one.
  useEffect(() => {
    if (!existingInvoice && !idTouched) {
      setForm(p => ({ ...p, id: suggestNextInvoiceId(invoices) }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, existingInvoice])

  // Refetch first: after a 409 the cached list may not have the invoice that took it.
  const resetIdSuggestion = async () => {
    setIdTouched(false)
    const { data: freshInvoices } = await refetchInvoices()
    setForm(p => ({ ...p, id: suggestNextInvoiceId(freshInvoices ?? invoices) }))
  }

  const idAlreadyExists = invoices.some(inv => inv.id === form.id && inv.id !== existingInvoice?.id)
  const idChanged = !!existingInvoice && form.id !== existingInvoice.id

  // For the plain fields; the text fields use UppercaseField (email stays as typed).
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm(p => ({ ...p, [k]: e.target.value }))
  }

  const setId = (value: string) => {
    setIdTouched(true)
    setForm(p => ({ ...p, id: value }))
  }

  // Discount is grouped as you type (e.g. "1.500.000") while the state
  // stays a plain number, same hook as the item forms' Unit Price.
  const discountField = useGroupedNumberField(form.discount, discount => {
    setForm(p => ({ ...p, discount }))
  })

  // Warns (native beforeunload, plus the Cancel button below) before losing
  // what's typed here — this form's own close button is the only exit it
  // controls; the Modal around it (in OrderDetailPage) closes on its own
  // backdrop/Escape without going through here, so the browser-level warning
  // on `isDirty` is still the real safety net for those.
  const isDirty = useIsDirty({ form, dpPercent, contactId })
  const { guardClose } = useUnsavedChanges(isDirty)

  // ── Switching between a DP and a full invoice ──
  // At 0% this invoice covers the whole order, so a Pelunasan the order
  // already has would ask for the same money again (and the order page no
  // longer shows it). An unpaid one is removed on save (to the bin, so it
  // can be undone); a paid one blocks the switch: that money came in
  // against it, and has to be sorted out first.
  const becomesFull = form.type === 'dp' && downPayment === 0
  const leftoverPelunasan = becomesFull
    ? invoices.find(i => i.order_id === order.id && i.type === 'pelunasan' && i.id !== existingInvoice?.id) ?? null
    : null
  const blockedByPaidPelunasan = leftoverPelunasan?.status === 'paid'
  const removePelunasan = invoiceHooks.useDelete()
  // A paid invoice whose amount is about to change (its percentage moved,
  // either way): what's recorded as received changes with it, so that's
  // confirmed with both amounts spelled out.
  const paidBefore = existingInvoice?.status === 'paid' ? invoiceAmount(existingInvoice, invoices) : null
  const paidAfter = downPayment > 0 && form.type === 'dp' ? downPayment : ar
  const changesPaidAmount = forcedType !== 'pelunasan' && paidBefore != null && paidBefore !== paidAfter
  const [confirmPaidChange, setConfirmPaidChange] = useState(false)

  // Once the full invoice is saved, its order's unpaid Pelunasan goes.
  const dropLeftover = () => {
    if (!leftoverPelunasan || blockedByPaidPelunasan) return
    // mutateAsync: the form closes right after saving, and a promise still
    // settles then (a per-call onSuccess wouldn't run once it's unmounted).
    removePelunasan.mutateAsync(leftoverPelunasan.id)
      .then(() => qc.invalidateQueries({ queryKey: ['invoices'] }))
      .catch(() => { /* the hook has already shown why */ })
  }

  const create = useMutation({
    mutationFn: (body: CreateInvoiceRequest) => invoicesApi.create(body),
    onSuccess: (inv) => {
      qc.invalidateQueries({ queryKey: ['invoices'] })
      toast.success(t('invoiceForm.created'))
      dropLeftover()
      onClose()
      navigate(`/invoice/${encodeURIComponent(inv.id)}`, { state: { backTo: location.pathname } })
    },
    onError: (e: Error) => {
      // Someone else took this number first: say so and offer the next free one.
      if (e instanceof ApiError && e.status === 409 && e.serverMessage === 'An invoice with this ID already exists') {
        toast.error(t('invoiceForm.idTakenRetry'))
        resetIdSuggestion()
        return
      }
      // Another refusal (the order got its DP from someone else, or was
      // cancelled, meanwhile): the server's reason, and the lists refreshed
      // so the order page shows what's there now.
      if (e instanceof ApiError && e.status === 409) {
        qc.invalidateQueries({ queryKey: ['invoices'] })
        qc.invalidateQueries({ queryKey: ['orders'] })
      }
      toast.error(friendlyError(e))
    },
  })

  const update = useMutation({
    mutationFn: (body: UpdateInvoiceRequest) => invoicesApi.update(existingInvoice!.id, body),
    onSuccess: (inv) => {
      qc.invalidateQueries({ queryKey: ['invoices'] })
      toast.success(t('invoiceForm.updated'))
      dropLeftover()
      onClose()
      navigate(`/invoice/${encodeURIComponent(inv.id)}`, { state: { backTo: location.pathname } })
    },
    onError: (e: Error) => {
      if (e instanceof ApiError && e.status === 409) {
        qc.invalidateQueries({ queryKey: ['invoices'] })
        qc.invalidateQueries({ queryKey: ['orders'] })
      }
      toast.error(friendlyError(e))
    },
  })

  const buildPayload = () => {
    // A paid date means paid, and none means unpaid (a cancelled invoice
    // stays cancelled; one paid by Bukti Kas is left to it).
    const status = form.status === 'cancelled' || paidVia ? form.status : form.paid_date ? 'paid' : 'unpaid'
    return {
      ...form,
      status,
      down_payment:  downPayment,
      remaining,
      ar_receivable: ar,
      email:     form.email || null,
      telp:      form.telp  || null,
      tanggal:   new Date(form.tanggal).toISOString(),
      due_date:  form.due_date  ? new Date(form.due_date).toISOString()  : null,
      paid_date: form.paid_date ? new Date(form.paid_date).toISOString() : null,
    }
  }
  // The form as it opened: an edit sends only what differs from it.
  const [openedWith] = useState(buildPayload)

  // An order with no items yet: the invoice would be for Rp 0 (one could be
  // made and printed that way).
  const noItems = !existingInvoice && total <= 0
  // Or one a discount takes down to Rp 0 (a DP asks its down payment; a COD
  // or Pelunasan what's left after the discount): it saved, and printed
  // PELUNASAN 0, with a warning only once the discount was bigger still.
  const asks = downPayment > 0 && forcedType !== 'pelunasan' ? downPayment : ar
  // Editing one too, when it's the discount that does it (a Pelunasan left
  // at 0 by a 100% DP, with no discount, can still be saved as it is).
  // On a DP invoice it's the Pelunasan the discount empties: the DP was still
  // asked for, on an order that came to nothing after it.
  const discountTakesAll = form.discount > 0 && ar <= 0
  const zeroInvoice = !noItems && (asks <= 0 || discountTakesAll) && (!existingInvoice || form.discount > 0)

  const handleSubmit = (confirmed = false) => {
    if (noItems) { toast.error(t('invoiceForm.noItems')); return }
    if (zeroInvoice) { toast.error(asks > 0 ? t('invoiceForm.discountTakesRest', { amount: formatRp(remaining) }) : t('invoiceForm.zeroAmount')); return }
    if (blockedByPaidPelunasan) { toast.error(t('invoiceForm.switch.blocked', { id: leftoverPelunasan!.id })); return }
    if (changesPaidAmount && !confirmed) { setConfirmPaidChange(true); return }
    if (!form.id) { toast.error(t('invoiceForm.idRequired')); return }
    if (idAlreadyExists) { toast.error(t('invoiceForm.idExistsToast')); return }
    if (!form.kepada_yth) { toast.error(t('invoiceForm.kepadaRequired')); return }
    if (!form.untuk) { toast.error(t('invoiceForm.untukRequired')); return }
    if (!form.alamat) { toast.error(t('invoiceForm.alamatRequired')); return }

    const payload = buildPayload()
    if (existingInvoice) {
      // Only what this person changed since opening the form: someone else
      // may have marked it paid, or edited its items, meanwhile, and the
      // form's copies of those would put the old values back.
      const changed = Object.fromEntries(Object.entries(payload).filter(
        ([k, v]) => JSON.stringify(v) !== JSON.stringify(openedWith[k as keyof typeof payload]),
      ))
      update.mutate(changed as UpdateInvoiceRequest)
    } else {
      create.mutate(payload as CreateInvoiceRequest)
    }
  }

  const busy = create.isPending || update.isPending

  return (
    // The window around it scrolls (one scroll, not one inside another), so
    // the Save row can stay pinned to its bottom edge (see Modal).
    <Form onSubmit={() => handleSubmit()} className="space-y-5">

      {noItems && (
        <p role="alert" className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 text-sm text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-400">
          {t('invoiceForm.noItems')}
        </p>
      )}

      {existingInvoice && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 text-sm text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-400">
          <Trans i18nKey="invoiceForm.updatingExisting" values={{ id: existingInvoice.id }} components={{ mono: <span className="font-mono font-semibold" /> }} />
        </div>
      )}
      {!existingInvoice && prefillFrom && (
        <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-2 text-sm text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400">
          <Trans i18nKey="invoiceForm.copiedFromDp" values={{ id: prefillFrom.id }} components={{ mono: <span className="font-mono font-semibold" /> }} />
        </div>
      )}

      {/* One column on phones: fixed columns left fields too narrow. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label={t('common.invoiceNo')} required invalid={t('serverErrors.badDocId')}>
          <div className="flex items-center gap-2">
            <UppercaseField className="field font-mono" placeholder={t('common.example', { example: '076/KMA/26' })} maxLength={40} pattern={DOC_ID_PATTERN}
              value={form.id} onChange={setId} />
            {!existingInvoice && (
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
          {isInvoicesError ? (
            <p className="text-xs text-amber-700 mt-1 dark:text-amber-400">
              {t('invoiceForm.idUnverified')}
            </p>
          ) : idAlreadyExists ? (
            <p className="text-xs text-red-500 mt-1">
              {t('invoiceForm.idExists')}
            </p>
          ) : idChanged ? (
            <p className="text-xs text-amber-700 mt-1 dark:text-amber-400">
              {t('invoiceForm.renaming', { id: existingInvoice!.id })}
            </p>
          ) : !existingInvoice ? (
            <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
              {t('invoiceForm.idSuggested', { year: new Date().getFullYear() })}
            </p>
          ) : null}
        </FormField>
        {forcedType === 'dp' ? (
          <FormField label={t('invoiceForm.dpPercent')}>
            <div className="flex items-center gap-2">
              <input
                className="field font-mono"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={dpPercent}
                onChange={e => {
                  const v = e.target.value.replace(/[^\d]/g, '')
                  setDpPercent(v)
                  // Going to 0% (paid in one go) or back: the untouched default start follows.
                  setForm(p => p.start_produksi === START_AFTER_DP && !Number(v) ? { ...p, start_produksi: START_AFTER_PO }
                    : p.start_produksi === START_AFTER_PO && Number(v) ? { ...p, start_produksi: START_AFTER_DP } : p)
                }}
                onBlur={() => setDpPercent(String(dpPercentNum))}
              />
              <span className="text-slate-500 text-sm shrink-0 dark:text-slate-400">%</span>
            </div>
            {dpPercentNum === 0 && (
              <p className="text-xs text-amber-700 mt-1 dark:text-amber-400">
                {t('invoiceForm.zeroPercentHint')}
              </p>
            )}
            {leftoverPelunasan && (
              <p role="alert" className={`text-xs mt-1 font-medium ${blockedByPaidPelunasan ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {t(blockedByPaidPelunasan ? 'invoiceForm.switch.blocked' : 'invoiceForm.switch.willRemove', { id: leftoverPelunasan.id })}
              </p>
            )}
          </FormField>
        ) : forcedType === 'cod' ? (
          // COD collects the whole amount; nothing to choose.
          <FormField label={t('invoiceForm.amountCod')}>
            <input className="field font-mono bg-slate-50 text-slate-500 cursor-not-allowed dark:bg-navy-950 dark:text-slate-400" readOnly
              value={formatRp(remaining)} />
            <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
              {t('invoiceForm.codHint')}
            </p>
          </FormField>
        ) : (
          <FormField label={t('invoiceForm.remainingToCollect')}>
            <input className="field font-mono bg-slate-50 text-slate-500 cursor-not-allowed dark:bg-navy-950 dark:text-slate-400" readOnly
              value={formatRp(remaining)} />
            <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
              {alreadyPaidAmount > 0
                ? t('invoiceForm.alreadyCollectedHint', { amount: formatRp(alreadyPaidAmount) })
                : t('invoiceForm.noDpHint')}
            </p>
          </FormField>
        )}
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-navy-800">
        {/* The client's link goes under the heading when they don't fit on
            one line (a phone), instead of squeezing the heading onto two. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 mb-3">
          <p className="text-sm font-semibold text-slate-700 whitespace-nowrap dark:text-slate-200">{t('invoiceForm.clientDetails')}</p>
          {client && (
            <button
              type="button"
              className="tap min-w-0 inline-flex items-center gap-1 text-left text-xs font-medium text-navy-600 hover:text-navy-800 dark:text-navy-200 dark:hover:text-white"
              onClick={() => navigate(`/clients/${client.id}`)}
            >
              <Building2 size={12} aria-hidden /> {t('invoiceForm.viewRecord', { name: client.client_name })}
            </button>
          )}
        </div>
        <div className="space-y-3">
          <FormField label={t('invoiceForm.kepadaYth')} required>
            <UppercaseField className="field" placeholder={t('orders.companyPlaceholder')}
              value={form.kepada_yth} onChange={v => setForm(p => ({ ...p, kepada_yth: v }))} />
          </FormField>
          {clientId && contacts.length > 0 && (
            <FormField label={t('delivery.form.contactOptional')}>
              <select className="field" value={contactId} onChange={e => handleContactChange(e.target.value)}>
                <option value="">{t('invoiceForm.selectContact')}</option>
                {contacts.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.role ? ` — ${c.role}` : ''}{c.is_primary ? ` (${t('delivery.form.primary')})` : ''}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
                {t('invoiceForm.contactHint')}
              </p>
            </FormField>
          )}
          <FormField label={t('invoiceForm.untuk')} required>
            <UppercaseField className="field" placeholder={t('delivery.form.contactPersonPlaceholder')}
              value={form.untuk} onChange={v => setForm(p => ({ ...p, untuk: v }))} />
          </FormField>
          <FormField label={t('invoiceForm.alamat')} required>
            <UppercaseField as="textarea" className="field" rows={2} placeholder={t('delivery.form.addressPlaceholder')}
              value={form.alamat}
              onChange={v => setForm(p => ({ ...p, alamat: v }))} />
            {/* A saved invoice keeps its Alamat; this offers the client's newer address. */}
            {client?.address && client.address.toUpperCase() !== form.alamat && (
              <button
                type="button"
                className="tap text-left text-xs text-navy-600 hover:underline mt-1 dark:text-navy-200"
                onClick={() => setForm(p => ({ ...p, alamat: client.address!.toUpperCase() }))}
              >
                {t('invoiceForm.useClientAddress', { address: client.address.toUpperCase() })}
              </button>
            )}
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Email">
              <input className="field" type="email" value={form.email ?? ''} onChange={set('email')} />
            </FormField>
            <FormField label={t('invoiceForm.telp')}>
              <UppercaseField className="field" value={form.telp ?? ''}
                onChange={v => setForm(p => ({ ...p, telp: v }))} />
            </FormField>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-navy-800">
        <p className="text-sm font-semibold text-slate-700 mb-3 dark:text-slate-200">{t('invoiceForm.productionInfo')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label={t('invoiceForm.startProduksi')}>
            <UppercaseField className="field" value={form.start_produksi ?? ''}
              onChange={v => setForm(p => ({ ...p, start_produksi: v }))} />
          </FormField>
          <FormField label={t('invoiceForm.lamaProduksi')}>
            <UppercaseField className="field" value={form.lama_produksi ?? ''}
              onChange={v => setForm(p => ({ ...p, lama_produksi: v }))} />
          </FormField>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-navy-800">
        <p className="text-sm font-semibold text-slate-700 mb-3 dark:text-slate-200">{t('invoiceForm.financials')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Total (Rp)">
            <input className="field font-mono bg-slate-50 text-slate-700 cursor-not-allowed dark:bg-navy-950 dark:text-slate-200" readOnly
              value={formatRp(form.total)} />
            <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">{t('invoiceForm.totalFromItems')}</p>
          </FormField>
          <FormField label={t('invoiceForm.discount')}>
            <input className="field font-mono" type="text" inputMode="numeric"
              ref={discountField.ref} value={discountField.display} onChange={discountField.onChange} onPaste={discountField.onPaste} onBlur={discountField.onBlur} />
            {zeroInvoice ? (
              <p role="alert" className="text-xs font-medium text-red-600 mt-1 dark:text-red-400">
                {asks > 0 ? t('invoiceForm.discountTakesRest', { amount: formatRp(remaining) }) : t('invoiceForm.zeroAmount')}
              </p>
            ) : discountExceedsRemaining && (
              <p className="text-xs text-red-500 mt-1">
                {t('invoiceForm.discountExceeds', { amount: formatRp(remaining) })}
              </p>
            )}
          </FormField>
        </div>
        <div className="bg-slate-50 rounded-lg px-4 py-3 mt-3 space-y-1.5 text-sm dark:bg-navy-950">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">{t('orders.detail.total')}</span>
            <span className="font-mono">{formatRp(form.total)}</span>
          </div>
          {/* Only the lines that say something: no "DP Rp 0" on a COD, and
              no Sisa repeating the last line when there's no discount. */}
          {downPayment > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                {forcedType === 'dp' ? `D/P (${dpPercentNum}%)` : t('invoiceForm.alreadyPaidDp')}
              </span>
              <span className="font-mono text-green-700 dark:text-green-400">{formatRp(downPayment)}</span>
            </div>
          )}
          {form.discount > 0 && (
            <>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">{t('invoiceForm.remaining')}</span>
                <span className="font-mono">{formatRp(remaining)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">{t('invoiceForm.discount')}</span>
                <span className="font-mono">({formatRp(form.discount)})</span>
              </div>
            </>
          )}
          <div className="flex justify-between font-semibold border-t border-slate-200 pt-1.5 dark:border-navy-700">
            {/* A DP form shows the balance to come; the others what this bills. */}
            <span>{forcedType === 'dp' ? 'Pelunasan' : t('invoiceForm.remainingToCollect')}</span>
            <span className="font-mono text-navy-900 dark:text-slate-100">{formatRp(ar)}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-navy-800">
        <p className="text-sm font-semibold text-slate-700 mb-3 dark:text-slate-200">{t('invoiceForm.dates')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField label={t('invoiceForm.tanggalInvoice')} required>
            <input className="field" type="date" value={form.tanggal} onChange={set('tanggal')} />
          </FormField>
          <FormField label={t('invoiceForm.dueDate')}>
            <input className="field" type="date" value={form.due_date ?? ''} onChange={set('due_date')} />
            {/* Overdue lists, the red journey step and the bell all go by this
                date; an unpaid invoice without one was never flagged. */}
            {!form.due_date && !form.paid_date && form.status !== 'cancelled' && (
              <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">{t('invoiceForm.noDueDateHint')}</p>
            )}
          </FormField>
          <FormField label={t('invoiceForm.paidDate')}>
            <input className="field" type="date" value={form.paid_date ?? ''} onChange={set('paid_date')} max={todayISODate()}
              disabled={!!paidVia || form.status === 'cancelled'} />
            <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
              {leftAfterLines != null ? t('invoiceForm.paidInPartsVia', { amount: formatRp(leftAfterLines) })
                : paidVia ? t('invoiceForm.paidViaBuktiKas', { id: paidVia }) : t('invoiceForm.paidDateHint')}
            </p>
          </FormField>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-navy-800">
        <p className="text-sm font-semibold text-slate-700 mb-2 dark:text-slate-200">
          {t('invoiceForm.itemsOnInvoice', { count: items.length })}
        </p>
        {/* overflow-x-auto, not overflow-hidden: a long item name at phone
           width was pushing Qty/Subtotal past the edge and clipping them
           off entirely with no way to reach them — scroll instead of hide. */}
        <div className="rounded-lg border border-slate-100 overflow-x-auto text-xs dark:border-navy-800">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-navy-950">
              <tr className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="text-left p-2">{t('orders.detail.item')}</th>
                <th className="text-center p-2">{t('orders.detail.size')}</th>
                <th className="text-right p-2">{t('orders.detail.qty')}</th>
                <th className="text-right p-2">{t('orders.detail.subtotal')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(item => (
                <tr key={item.id} className="border-t border-slate-50 dark:border-navy-800/60">
                  <td className="p-2">{item.item_name}</td>
                  <td className="p-2 text-center">{item.size ?? '—'}</td>
                  <td className="p-2 text-right">{item.amount}</td>
                  <td className="p-2 text-right font-mono">{formatRp(item.sub_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Empty required fields are said under each field on save (see Form);
          a taken number and a paid Pelunasan are said above already. */}
      <div className="form-actions flex gap-2 pt-2 border-t border-slate-100 dark:border-navy-800">
        <button type="submit" className="btn-primary" disabled={busy || idAlreadyExists || blockedByPaidPelunasan || noItems || zeroInvoice}>
          {busy ? t('common.saving') : existingInvoice ? t('orders.detail.updateInvoice') : t('invoiceForm.generateInvoice')}
        </button>
        <button type="button" className="btn-secondary" onClick={() => guardClose(onClose)}>{t('common.cancel')}</button>
      </div>
      {confirmPaidChange && existingInvoice && paidBefore != null && (
        <ConfirmDialog
          // Paid by Bukti Kas lines: what they add up to is what was
          // received, so a bigger amount makes it unpaid again (the server
          // re-checks it), rather than counting the new amount as received.
          message={paidVia
            ? t('invoiceForm.switch.confirmPaidByLines', { id: existingInvoice.id, before: formatRp(paidBefore), after: formatRp(paidAfter) })
            : t('invoiceForm.switch.confirmPaid', { id: existingInvoice.id, before: formatRp(paidBefore), after: formatRp(paidAfter) })}
          confirmLabel={t('invoiceForm.switch.confirmPaidLabel')}
          onConfirm={() => { setConfirmPaidChange(false); handleSubmit(true) }}
          onCancel={() => setConfirmPaidChange(false)}
        />
      )}
    </Form>
  )
}
