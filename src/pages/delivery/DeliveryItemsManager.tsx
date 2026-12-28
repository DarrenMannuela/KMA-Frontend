import { useState, useMemo, useRef, useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Check, X, Copy, Box, Replace, Trash2, PackagePlus } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { ConfirmDialog, Form, FormField } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { markSaved } from '@/utils/markSaved'
import { groupDigits } from '@/utils/NumberFormat'
import { useIsMobile } from '@/hooks/useIsMobile'
import { deliveryHooks, deliveryItemHooks, useOrderRemainingItems } from '@/hooks'
import { refreshIfStale } from '@/hooks/crud'
import { deliveryItemApi } from '@/api'
import { friendlyError } from '@/utils/friendlyError'
import { OrderItemSelect } from './DeliveryOrderItemSelect'
import type { DeliveryItem, CreateDeliveryItemRequest } from '@/types'
import { changedFields } from '@/utils/changedFields'

// Adding, editing and viewing one delivery's items (DeliveryDetailPage):
// fill the boxes with what the client ordered, then print.

// Quantities and box numbers go in a text box that brings up the number pad
// (GOV.UK's advice, over type="number": its value moved when a scroll wheel
// or an arrow key landed on the field, and it took "1e3" and "-2"). Whole
// numbers only, as typed or pasted; the cap on a quantity still applies.
const wholeNumber = (raw: string) => Number(raw.replace(/\D/g, '').slice(0, 7))

// One message at a time about the line being added (it stayed beside the
// "added" toast once fixed).
const ADD_PROBLEM = 'delivery-add-problem'
const emptyQuickAddItem = () => ({ item_name: '', size: '', amount: 1, box_number: null as number | null })

// Alternating badge colors just to make adjacent boxes visually distinct at
// a glance when scrolling a long list — the number itself is still the
// source of truth, this is purely a scan-ability aid. Only the box's number
// disc takes the colour: a whole header band per box in a different tint
// (blue, teal, purple…) stacked down the page read as noisy.
const BOX_BADGE_COLORS_LIGHT = [
  'bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-navy-200',
  'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400',
  'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400',
  'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400',
  'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
  'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400',
]

// A fixed-height hint line under every field, so rows line up whether or not
// a hint shows.
function FieldHint({ children }: { children?: React.ReactNode }) {
  return <p className="text-xs text-slate-500 mt-1 h-4 leading-4 dark:text-slate-400">{children ?? '\u00A0'}</p>
}

interface DeliveryItemsManagerProps {
  deliveryId: string
}

export function DeliveryItemsManager({ deliveryId }: DeliveryItemsManagerProps) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  // A failed fetch blocks the form: otherwise it would quietly lose the order's
  // "max remaining" limits.
  const { data: deliveries = [], isError: isDeliveriesError } = deliveryHooks.useList()
  const { data: allItems = [], isLoading, isError: isItemsError, refetch } = deliveryItemHooks.useList()
  const isError = isDeliveriesError || isItemsError
  const create = deliveryItemHooks.useCreate()
  const del = deliveryItemHooks.useDelete()

  const [open, setOpen] = useState(false)
  const [quickAdd, setQuickAdd] = useState(emptyQuickAddItem())
  const [missing, setMissing] = useState(false)
  const [duplicatingFrom, setDuplicatingFrom] = useState<DeliveryItem | null>(null)
  // Salin on a line with nothing of it left to send splits it instead: the
  // amount typed moves from that line into the new one (another box). It
  // said "Maks 0 tersedia", and splitting 30 into 15 + 15 took five steps.
  const [splitFrom, setSplitFrom] = useState<DeliveryItem | null>(null)
  const update = deliveryItemHooks.useUpdate()
  const [editingItem, setEditingItem] = useState<DeliveryItem | null>(null)
  // Confirm-before-delete for every item row — see DeliveryItemRow's own
  // onRequestDelete comment for why this lives here instead of per-row.
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<DeliveryItem | null>(null)

  const selectedDelivery = deliveries.find(d => d.id === deliveryId)
  const isDO = (selectedDelivery?.type ?? 'DO') === 'DO'
  const orderId = selectedDelivery?.order_id ?? null
  const remainingItems = useOrderRemainingItems(orderId, editingItem?.id)
  const maxAmount = splitFrom ? splitFrom.amount - 1 : orderId
    ? (remainingItems.find(r => r.item_name === quickAdd.item_name && (r.size ?? '') === (quickAdd.size ?? ''))?.remaining ?? null)
    : null

  const items = useMemo(
    () => allItems.filter(i => i.delivery_id === deliveryId),
    [allItems, deliveryId]
  )

  // "Add everything left": what of the order isn't on any of its deliveries
  // yet, one line per item and size (an order can list the same item and
  // size twice; the server counts them together, so this does too).
  const orderRemaining = useOrderRemainingItems(isDO ? orderId : null)
  const leftToSend = useMemo(() => {
    const byKey = new Map<string, { item_name: string; size: string | null; ordered: number; delivered: number }>()
    orderRemaining.forEach(r => {
      const key = `${r.item_name}|${r.size ?? ''}`
      const seen = byKey.get(key)
      if (seen) seen.ordered += r.amount
      else byKey.set(key, { item_name: r.item_name, size: r.size || null, ordered: r.amount, delivered: r.delivered })
    })
    return [...byKey.values()]
      .map(e => ({ item_name: e.item_name, size: e.size, amount: e.ordered - e.delivered }))
      .filter(e => e.amount > 0)
  }, [orderRemaining])
  const leftToSendPcs = leftToSend.reduce((sum, l) => sum + l.amount, 0)
  const [addAllOpen, setAddAllOpen] = useState(false)
  const [addAllBox, setAddAllBox] = useState<number | null>(null)
  const qc = useQueryClient()
  // One line at a time, in order, so a refusal (someone else just sent some
  // of it) stops there and says how far it got; the server checks each
  // against what's left. One mutation, so the history and "editing" marker
  // update once, and one toast instead of one per line.
  const addAll = useMutation({
    mutationFn: async ({ lines, box }: { lines: typeof leftToSend; box: number | null }) => {
      let added = 0
      for (const line of lines) {
        try {
          await deliveryItemApi.create({ delivery_id: deliveryId, item_name: line.item_name, size: line.size, amount: line.amount, box_number: box })
        } catch (error) {
          return { added, total: lines.length, error: error as Error }
        }
        added++
      }
      return { added, total: lines.length, error: null }
    },
    onSuccess: async ({ added, total, error }) => {
      await qc.invalidateQueries({ queryKey: ['delivery-orders'] })
      setAddAllOpen(false)
      if (!error) { toast.success(t('delivery.items.addAllDone', { count: added })); return }
      refreshIfStale(qc, error, ['delivery-orders', 'delivery'])
      toast.error(added
        ? t('delivery.items.addAllPartly', { added, total, message: friendlyError(error) })
        : friendlyError(error))
    },
  })

  const boxGroups = useMemo(() => {
    if (!isDO) return []
    const map = new Map<string, DeliveryItem[]>()
    items.forEach(item => {
      const key = item.box_number != null ? String(item.box_number) : 'unassigned'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(item)
    })
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === 'unassigned') return 1
      if (b === 'unassigned') return -1
      return Number(a) - Number(b)
    })
  }, [items, isDO])

  // Recap — every item/size totaled across ALL boxes, so you can verify
  // "24 Kemeja Server M total" without adding up each box card by hand.
  const recap = useMemo(() => {
    const map = new Map<string, { item_name: string; size: string | null; total: number }>()
    items.forEach(item => {
      const key = `${item.item_name}|${item.size ?? ''}`
      if (!map.has(key)) map.set(key, { item_name: item.item_name, size: item.size, total: 0 })
      map.get(key)!.total += item.amount
    })
    return Array.from(map.values()).sort((a, b) => a.item_name.localeCompare(b.item_name))
  }, [items])

  // On a computer the panel takes the focus when it opens, and again after
  // each add, so line after line is typed without reaching for the mouse
  // (a phone's dialog does this itself). It used to stay on the button.
  const panelRef = useRef<HTMLDivElement>(null)
  const focusPanel = () => panelRef.current?.querySelector<HTMLElement>('select, input:not([type=hidden]), textarea')?.focus()
  useEffect(() => { if (open && !isMobile) focusPanel() }, [open, isMobile, duplicatingFrom])

  const openAdd = () => { setDuplicatingFrom(null); setSplitFrom(null); setQuickAdd(emptyQuickAddItem()); setMissing(false); setOpen(true) }
  const openDuplicate = (item: DeliveryItem) => {
    setDuplicatingFrom(item)
    // No more than is left of it to send: copying a full box offered its
    // whole amount again, more than the order has.
    const left = orderId ? remainingItems.find(r => r.item_name === item.item_name && (r.size ?? '') === (item.size ?? ''))?.remaining : undefined
    const split = isDO && left === 0 && item.amount > 1
    setSplitFrom(split ? item : null)
    setQuickAdd(split
      ? { item_name: item.item_name, size: item.size ?? '', amount: Math.floor(item.amount / 2), box_number: (item.box_number ?? 0) + 1 }
      : { item_name: item.item_name, size: item.size ?? '', amount: left != null ? Math.max(0, Math.min(item.amount, left)) : item.amount, box_number: item.box_number })
    setMissing(false)
    setOpen(true)
  }

  const handleAdd = () => {
    if (!quickAdd.item_name) {
      setMissing(true)
      toast.error(t('delivery.items.itemNameRequired'), { id: ADD_PROBLEM })
      return
    }
    if (maxAmount != null && quickAdd.amount > maxAmount) {
      toast.error(splitFrom ? t('delivery.items.splitMax', { max: maxAmount }) : t('delivery.items.onlyMaxLeft', { max: maxAmount }), { id: ADD_PROBLEM })
      return
    }
    setMissing(false)
    const payload: CreateDeliveryItemRequest = {
      delivery_id: deliveryId,
      item_name:   quickAdd.item_name,
      size:        quickAdd.size || null,
      amount:      quickAdd.amount || 1,
      box_number:   quickAdd.box_number,
    }
    const add = () => create.mutate(payload, {
      onSuccess: () => {
        // The problem it had before is fixed: its message goes.
        toast.dismiss(ADD_PROBLEM)
        setSplitFrom(null)
        markSaved(panelRef.current ?? document.activeElement)
        // Only the item-level fields reset — the delivery itself is fixed
        // by the page, so the next box/item can be typed straight away
        // without reopening the panel.
        setDuplicatingFrom(null)
        setQuickAdd(emptyQuickAddItem())
        if (!isMobile) requestAnimationFrame(focusPanel)
      },
    })
    // A split takes the amount off its line first, so the order's count
    // has room for the new one.
    if (splitFrom) update.mutate({ id: splitFrom.id, body: { amount: splitFrom.amount - payload.amount } }, { onSuccess: add })
    else add()
  }

  if (!deliveryId) {
    return (
      <div className="card p-10 text-center text-slate-500 text-sm dark:text-slate-400">
        {t('delivery.items.deliveryNotFound')}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-semibold text-navy-900 text-sm dark:text-slate-50">
          {isDO ? t('delivery.items.boxContents', { count: items.length }) : t('delivery.items.documents', { count: items.length })}
        </h2>
        {/* Opens the add panel and, while it's open on a computer, closes it:
            it said "Add Item" both ways, beside the panel's own Add Item. */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Only while something of the order is still to send. */}
          {isDO && orderId && leftToSend.length > 0 && !isError && (
            <button className="btn-secondary flex items-center gap-1 !py-1.5 text-sm" onClick={() => { setAddAllBox(null); setAddAllOpen(true) }}>
              <PackagePlus size={14} aria-hidden /> {t('delivery.items.addAllLeft')}
            </button>
          )}
          <button className={`${open && !isMobile ? 'btn-secondary' : 'btn-primary'} flex items-center gap-1 !py-1.5 text-sm`} onClick={open ? () => { setOpen(false); setSplitFrom(null) } : openAdd} aria-expanded={open}>
            {open && !isMobile
              ? <><X size={14} /> {t('common.close')}</>
              : <><Plus size={14} /> {isDO ? t('delivery.items.addItem') : t('delivery.items.addDocument')}</>}
          </button>
        </div>
      </div>

      {addAllOpen && (
        <Modal title={t('delivery.items.addAllTitle')} onClose={() => setAddAllOpen(false)}>
          <Form onSubmit={() => addAll.mutate({ lines: leftToSend, box: addAllBox })} className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('delivery.items.addAllIntro', { id: deliveryId })}</p>
            <div>
              <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100 max-h-64 overflow-auto text-sm dark:border-navy-700 dark:divide-navy-800">
                {leftToSend.map(l => (
                  <li key={`${l.item_name}|${l.size ?? ''}`} className="flex items-start justify-between gap-3 px-3 py-2">
                    <span className="font-medium min-w-0 break-words">{l.item_name}{l.size ? ` · ${l.size}` : ''}</span>
                    <span className="font-mono font-semibold shrink-0">{l.amount}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500 mt-1.5 text-right dark:text-slate-400">
                {t('delivery.items.itemCount', { count: leftToSend.length })} · {t('common.pcs', { count: leftToSendPcs })}
              </p>
            </div>
            <FormField label={t('delivery.items.boxNumber')}>
              <input className="field" type="text" inputMode="numeric" pattern="[0-9]*" value={addAllBox ?? ''}
                placeholder={t('delivery.items.boxNumberExample')}
                onChange={e => setAddAllBox(wholeNumber(e.target.value) || null)} />
              <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">{t('delivery.items.addAllBoxHint')}</p>
            </FormField>
            <div className="form-actions flex flex-wrap gap-2">
              <button type="submit" className="btn-primary" disabled={addAll.isPending}>
                {addAll.isPending ? t('delivery.items.adding') : t('delivery.items.addAllConfirm', { count: leftToSend.length })}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setAddAllOpen(false)}>{t('delivery.items.cancel')}</button>
            </div>
          </Form>
        </Modal>
      )}

      {/* On phones the form opens as a popup instead of pushing the lists down. */}
      {open && isMobile && (
        <Modal
          title={splitFrom ? t('delivery.items.splitTitle') : isDO ? (duplicatingFrom ? t('delivery.items.duplicateItem') : t('delivery.items.addItem')) : (duplicatingFrom ? t('delivery.items.duplicateDocument') : t('delivery.items.addDocument'))}
          onClose={() => { setOpen(false); setSplitFrom(null) }}
        >
          <Form onSubmit={handleAdd} className="space-y-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs bg-navy-50 text-navy-700 border border-navy-100 rounded-full px-2.5 py-1 dark:bg-navy-800 dark:text-navy-200 dark:border-navy-700">
                {t('delivery.items.addingTo')} <span className="font-mono font-semibold">{deliveryId}</span>
                {selectedDelivery && (
                  <span className="text-navy-400 font-normal"> · {isDO ? t('delivery.deliveryOrder') : t('delivery.suratJalan')}</span>
                )}
              </span>
              {duplicatingFrom && (
                <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-xs text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400">
                  {splitFrom
                    ? t('delivery.items.splitFrom', { name: `${splitFrom.item_name}${splitFrom.size ? ` · ${splitFrom.size}` : ''}`, amount: splitFrom.amount, box: splitFrom.box_number ?? '—' })
                    : t('delivery.items.duplicatedFrom', { name: duplicatingFrom.item_name })}
                </div>
              )}
            </div>

            {isDO && orderId ? (
              <OrderItemSelect
                items={remainingItems}
                value={quickAdd.item_name ? { item_name: quickAdd.item_name, size: quickAdd.size || null } : null}
                onSelect={match => setQuickAdd(p => ({
                  ...p,
                  item_name: match?.item_name ?? '',
                  size: match?.size ?? '',
                  amount: match ? Math.min(p.amount || 1, match.remaining) || 1 : p.amount,
                }))}
                missing={missing}
                label={t('delivery.items.itemName')}
              />
            ) : (
              <FormField label={isDO ? t('delivery.items.itemName') : t('delivery.items.documentName')} required>
                <input
                  className={`field ${missing ? '!border-red-400 !ring-red-100 dark:!border-red-500 dark:!ring-red-500/20' : ''}`}
                  placeholder={isDO ? t('delivery.items.itemNamePlaceholder') : t('delivery.items.documentNamePlaceholder')}
                  value={quickAdd.item_name}
                  onChange={e => setQuickAdd(p => ({ ...p, item_name: e.target.value.toUpperCase() }))}
                />
              </FormField>
            )}

            {isDO && !orderId && (
              <FormField label={t('delivery.items.size')}>
                <input className="field" placeholder={t('delivery.items.sizePlaceholder')} value={quickAdd.size}
                  onChange={e => setQuickAdd(p => ({ ...p, size: e.target.value.toUpperCase() }))} />
              </FormField>
            )}

            <FormField label={t('delivery.items.amount')} required>
              <input className="field" type="text" inputMode="numeric" pattern="[0-9]*" value={quickAdd.amount || ''}
                onChange={e => {
                  const val = wholeNumber(e.target.value)
                  setQuickAdd(p => ({ ...p, amount: maxAmount != null ? Math.min(val, maxAmount) : val }))
                }} />
              {maxAmount != null && <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">{t('delivery.items.maxAvailable', { max: maxAmount })}</p>}
            </FormField>

            <FormField label={isDO ? t('delivery.items.boxNumber') : t('delivery.items.packageCode')}>
              <input className="field" type="text" inputMode="numeric" pattern="[0-9]*" value={quickAdd.box_number ?? ''}
                placeholder={t('delivery.items.boxNumberExample')}
                onChange={e => setQuickAdd(p => ({ ...p, box_number: wholeNumber(e.target.value) || null }))} />
            </FormField>

            <p className="text-xs text-slate-500 text-center dark:text-slate-400">
              {t('delivery.items.stayOpenHint', { thing: isDO ? t('delivery.items.item') : t('delivery.items.document') })}
            </p>
            <div className="form-actions flex">
              <button type="submit" className="btn-primary w-full justify-center" disabled={create.isPending}>
                {create.isPending ? t('delivery.items.adding') : isDO ? t('delivery.items.addItem') : t('delivery.items.addDocument')}
              </button>
            </div>
          </Form>
        </Modal>
      )}

      {open && !isMobile && (
        <div ref={panelRef}>
        <Form onSubmit={handleAdd} className="card p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 dark:bg-navy-950">
          <div className="col-span-1 sm:col-span-2 md:col-span-4 -mb-1 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('delivery.items.addingToThisDeliveryStayOpenHint', { thing: isDO ? t('delivery.items.item') : t('delivery.items.document') })}
            </p>
            <span className="inline-flex items-center gap-1.5 text-xs bg-navy-50 text-navy-700 border border-navy-100 rounded-full px-2.5 py-1 dark:bg-navy-800 dark:text-navy-200 dark:border-navy-700">
              {t('delivery.items.addingTo')} <span className="font-mono font-semibold">{deliveryId}</span>
              {selectedDelivery && (
                <span className="text-navy-400 font-normal"> · {isDO ? t('delivery.deliveryOrder') : t('delivery.suratJalan')}</span>
              )}
            </span>
            {duplicatingFrom && (
              <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-xs text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400">
                {splitFrom
                    ? t('delivery.items.splitFrom', { name: `${splitFrom.item_name}${splitFrom.size ? ` · ${splitFrom.size}` : ''}`, amount: splitFrom.amount, box: splitFrom.box_number ?? '—' })
                    : t('delivery.items.duplicatedFrom', { name: duplicatingFrom.item_name })}
              </div>
            )}
          </div>

          {isDO && orderId ? (
            <div>
              <OrderItemSelect
                items={remainingItems}
                value={quickAdd.item_name ? { item_name: quickAdd.item_name, size: quickAdd.size || null } : null}
                onSelect={match => setQuickAdd(p => ({
                  ...p,
                  item_name: match?.item_name ?? '',
                  size: match?.size ?? '',
                  amount: match ? Math.min(p.amount || 1, match.remaining) || 1 : p.amount,
                }))}
                missing={missing}
                label={t('delivery.items.itemName')}
              />
              <FieldHint />
            </div>
          ) : (
            <FormField label={isDO ? t('delivery.items.itemName') : t('delivery.items.documentName')} required>
              <input
                className={`field ${missing ? '!border-red-400 !ring-red-100 dark:!border-red-500 dark:!ring-red-500/20' : ''}`}
                placeholder={isDO ? t('delivery.items.itemNamePlaceholder') : t('delivery.items.documentNamePlaceholder')}
                value={quickAdd.item_name}
                onChange={e => setQuickAdd(p => ({ ...p, item_name: e.target.value.toUpperCase() }))}
              />
              <FieldHint />
            </FormField>
          )}

          {isDO && !orderId && (
            <FormField label={t('delivery.items.size')}>
              <input className="field" placeholder={t('delivery.items.sizePlaceholder')} value={quickAdd.size}
                onChange={e => setQuickAdd(p => ({ ...p, size: e.target.value.toUpperCase() }))} />
              <FieldHint />
            </FormField>
          )}

          <FormField label={t('delivery.items.amount')} required>
            <input className="field" type="text" inputMode="numeric" pattern="[0-9]*" value={quickAdd.amount || ''}
              onChange={e => {
                const val = wholeNumber(e.target.value)
                setQuickAdd(p => ({ ...p, amount: maxAmount != null ? Math.min(val, maxAmount) : val }))
              }} />
            <FieldHint>{maxAmount != null ? t('delivery.items.maxAvailable', { max: maxAmount }) : undefined}</FieldHint>
          </FormField>

          <FormField label={isDO ? t('delivery.items.boxNumber') : t('delivery.items.packageCode')}>
            <input className="field" type="text" inputMode="numeric" pattern="[0-9]*" value={quickAdd.box_number ?? ''}
              placeholder={t('delivery.items.boxNumberExample')}
              onChange={e => setQuickAdd(p => ({ ...p, box_number: wholeNumber(e.target.value) || null }))} />
            <FieldHint />
          </FormField>

          <div className="flex flex-col justify-end">
            <button type="submit" className="btn-primary w-full" disabled={create.isPending}>
              {create.isPending ? t('delivery.items.adding') : isDO ? t('delivery.items.addItem') : t('delivery.items.addDocument')}
            </button>
            <FieldHint />
          </div>
        </Form>
        </div>
      )}

      {isLoading ? (
        <div className="p-8 text-slate-500 text-sm dark:text-slate-400">{t('common.loading')}</div>
      ) : isError ? (
        // A failed fetch shows Retry, not "nothing here".
        <div className="card p-10 text-center text-sm">
          <p className="text-red-400 mb-3">{t('common.couldntLoad', { what: isDO ? t('delivery.items.itemsPlural') : t('delivery.items.documentsPlural') })}</p>
          <button onClick={() => refetch()} className="btn-secondary">{t('common.retry')}</button>
        </div>
      ) : (
        <>
          {items.length === 0 && (
            <div className="card p-10 text-center text-slate-500 text-sm dark:text-slate-400">
              {isDO
                ? t('delivery.items.noItemsYet', { id: deliveryId })
                : t('delivery.items.noDocumentsYet', { id: deliveryId })}
            </div>
          )}

          {isDO && recap.length > 0 && (
            <div className="card overflow-hidden border-navy-100 dark:border-navy-700">
              <div className="flex items-center justify-between px-4 py-3 bg-navy-50 border-b border-navy-100 gap-2 flex-wrap dark:bg-navy-800 dark:border-navy-700">
                <h3 className="font-semibold text-navy-900 text-sm dark:text-slate-50">{t('delivery.items.recapAllBoxes')}</h3>
                <span className="text-xs text-navy-600 dark:text-navy-300">{t('delivery.items.boxCount', { count: boxGroups.length })} · {t('common.pcs', { count: recap.reduce((s, r) => s + r.total, 0) })}</span>
              </div>
              {isMobile ? (
                // Phone width: label: value cards instead of a 3-column table.
                <div className="divide-y divide-slate-50 dark:divide-navy-800/60">
                  {recap.map(r => (
                    <div key={`${r.item_name}|${r.size ?? ''}`} className="flex items-center justify-between gap-3 p-4">
                      <span className="font-medium">{r.item_name}{r.size ? ` · ${r.size}` : ''}</span>
                      <span className="font-mono font-semibold shrink-0">{r.total}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[420px]">
                    <thead>
                      <tr className="text-xs text-slate-500 border-b border-slate-100 dark:text-slate-400 dark:border-navy-800">
                        <th className="text-left p-3">{t('delivery.items.itemHeader')}</th>
                        <th className="text-left p-3">{t('delivery.items.sizeHeader')}</th>
                        <th className="text-right p-3">{t('delivery.items.totalQty')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recap.map(r => (
                        <tr key={`${r.item_name}|${r.size ?? ''}`} className="border-b border-slate-50 last:border-0 dark:border-navy-800/60">
                          <td className="p-3 font-medium">{r.item_name}</td>
                          <td className="p-3">{r.size ?? '—'}</td>
                          <td className="p-3 text-right font-mono font-semibold">{r.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {isDO ? (
            boxGroups.map(([boxKey, boxItems], i) => {
              const boxTotal = boxItems.reduce((s, it) => s + it.amount, 0)
              const badgeColorLight = boxKey === 'unassigned' ? 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300' : BOX_BADGE_COLORS_LIGHT[i % BOX_BADGE_COLORS_LIGHT.length]
              return (
                <div key={boxKey} className="rounded-xl overflow-hidden border border-slate-200 dark:border-navy-700">
                  <div className="flex items-center justify-between px-4 py-3 gap-2 flex-wrap bg-slate-50 border-b border-slate-100 dark:bg-navy-950/50 dark:border-navy-800">
                    <div className="flex items-center gap-2.5">
                      <span className={`flex items-center justify-center w-7 h-7 rounded-full font-bold text-xs shrink-0 ${badgeColorLight}`}>
                        {boxKey === 'unassigned' ? <Box size={14} /> : boxKey}
                      </span>
                      <h3 className="font-semibold text-sm text-navy-900 dark:text-slate-50">
                        {boxKey === 'unassigned' ? t('delivery.items.noBoxAssigned') : t('delivery.items.box', { number: boxKey })}
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t('delivery.items.itemCount', { count: boxItems.length })} · {t('common.pcs', { count: boxTotal })}</span>
                  </div>
                  {isMobile ? (
                    <div className="divide-y divide-slate-50 dark:divide-navy-800/60">
                      {boxItems.map(item => (
                        <DeliveryItemRow
                          key={item.id}
                          item={item}
                          isDO={isDO}
                          isMobile
                          orderId={orderId}
                          onFullEdit={setEditingItem}
                          onDuplicate={openDuplicate}
                          onRequestDelete={setConfirmDeleteItem}
                        />
                      ))}
                    </div>
                  ) : (
                    // Only the table scrolls, so the action buttons stay reachable on phones.
                    <div className="overflow-x-auto">
                      {/* Fixed widths, so the columns line up from one box to the next
                          (each table sized itself to its own contents). */}
                      <table className="w-full text-sm min-w-[560px] table-fixed">
                        <colgroup><col /><col className="w-[16%]" /><col className="w-[12%]" /><col className="w-[10%]" /><col className="w-[12rem] lg:w-[22rem]" /></colgroup>
                        <thead>
                          <tr className="text-xs text-slate-500 border-b border-slate-100 dark:text-slate-400 dark:border-navy-800">
                            <th className="text-left p-3">{t('delivery.items.itemHeader')}</th>
                            <th className="text-left p-3">{t('delivery.items.sizeHeader')}</th>
                            <th className="text-right p-3">{t('delivery.items.amountHeader')}</th>
                            <th className="text-right p-3">{t('delivery.items.boxHeader')}</th>
                            <th className="p-3"><span className="sr-only">{t('qShell.delivery.actions')}</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {boxItems.map(item => (
                            <DeliveryItemRow
                              key={item.id}
                              item={item}
                              isDO={isDO}
                              orderId={orderId}
                              onFullEdit={setEditingItem}
                              onDuplicate={openDuplicate}
                              onRequestDelete={setConfirmDeleteItem}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            })
          ) : items.length > 0 && (
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-slate-100 bg-slate-50 gap-2 flex-wrap dark:border-navy-800 dark:bg-navy-950">
                <h3 className="font-semibold text-navy-900 text-sm dark:text-slate-50">{t('delivery.items.documentsHeader')}</h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">{t('delivery.items.documentsCount', { count: items.length })}</span>
              </div>
              {isMobile ? (
                <div className="divide-y divide-slate-50 dark:divide-navy-800/60">
                  {items.map(item => (
                    <DeliveryItemRow
                      key={item.id}
                      item={item}
                      isDO={isDO}
                      isMobile
                      orderId={orderId}
                      onFullEdit={setEditingItem}
                      onDuplicate={openDuplicate}
                      onRequestDelete={setConfirmDeleteItem}
                    />
                  ))}
                </div>
              ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[480px] table-fixed">
                  <colgroup><col /><col className="w-[12%]" /><col className="w-[10%]" /><col className="w-[12rem] lg:w-[22rem]" /></colgroup>
                  <thead>
                    <tr className="text-xs text-slate-500 border-b border-slate-100 dark:text-slate-400 dark:border-navy-800">
                      <th className="text-left p-3">{t('delivery.items.documentHeader')}</th>
                      <th className="text-right p-3">{t('delivery.items.amountHeader')}</th>
                      <th className="text-right p-3">{t('delivery.items.packageHeader')}</th>
                      <th className="p-3"><span className="sr-only">{t('qShell.delivery.actions')}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => (
                      <DeliveryItemRow
                        key={item.id}
                        item={item}
                        isDO={isDO}
                        orderId={orderId}
                        onFullEdit={setEditingItem}
                        onDuplicate={openDuplicate}
                        onRequestDelete={setConfirmDeleteItem}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}
        </>
      )}

      {editingItem && (
        <Modal title={t('delivery.items.changeItemModalTitle')} onClose={() => setEditingItem(null)}>
          <DeliveryOrderForm editing={editingItem} onClose={() => setEditingItem(null)} />
        </Modal>
      )}

      {confirmDeleteItem && (
        <ConfirmDialog
          // Which of the item's lines: the same item sits in several boxes,
          // and the name alone didn't say which one was going.
          message={confirmDeleteItem.box_number
            ? t('delivery.items.deleteLineConfirm', {
              name: `${confirmDeleteItem.item_name}${confirmDeleteItem.size ? ` (${confirmDeleteItem.size})` : ''}`,
              qty: groupDigits(String(confirmDeleteItem.amount)), box: confirmDeleteItem.box_number,
              context: isDO ? t('delivery.items.deliveryContext') : t('delivery.items.documentListContext'),
            })
            : t('delivery.items.deleteConfirm', {
              name: `${confirmDeleteItem.item_name}${confirmDeleteItem.size ? ` (${confirmDeleteItem.size})` : ''} × ${groupDigits(String(confirmDeleteItem.amount))}`,
              context: isDO ? t('delivery.items.deliveryContext') : t('delivery.items.documentListContext'),
            })}
          onConfirm={() => { del.mutate(confirmDeleteItem.id); setConfirmDeleteItem(null) }}
          onCancel={() => setConfirmDeleteItem(null)}
        />
      )}
    </div>
  )
}

// One item row. Amount and box number edit inline; changing the item opens
// the full form; Duplicate prefills the quick-add panel.
function DeliveryItemRow({
  item,
  isDO,
  isMobile = false,
  orderId,
  onFullEdit,
  onDuplicate,
  onRequestDelete,
}: {
  item: DeliveryItem
  isDO: boolean
  isMobile?: boolean
  orderId: string | null
  onFullEdit: (item: DeliveryItem) => void
  onDuplicate: (item: DeliveryItem) => void
  // The parent owns the confirm dialog (a dialog can't sit next to a <tr>).
  onRequestDelete: (item: DeliveryItem) => void
}) {
  const { t } = useTranslation()
  const update = deliveryItemHooks.useUpdate()
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState(item.amount)
  const [box_number, setBoxnumber] = useState(item.box_number)
  // Excludes this item's own current amount so editing it doesn't count
  // against its own headroom.
  const remainingItems = useOrderRemainingItems(orderId, item.id)
  const maxAmount = orderId
    ? (remainingItems.find(r => r.item_name === item.item_name && (r.size ?? '') === (item.size ?? ''))?.remaining ?? null)
    : null

  const startEdit = () => { setAmount(item.amount); setBoxnumber(item.box_number); setEditing(true) }
  // A refused save's notice goes once the line is saved or left (it stayed
  // under the "updated" one, over the page's buttons).
  const cancelEdit = () => { toast.dismiss(ADD_PROBLEM); setEditing(false) }
  const save = () => {
    if (!(amount >= 1)) {
      toast.error(t('serverErrors.badQty'), { id: ADD_PROBLEM })
      return
    }
    if (maxAmount != null && amount > maxAmount) {
      toast.error(t('delivery.items.onlyMaxLeft', { max: maxAmount }), { id: ADD_PROBLEM })
      return
    }
    // Only what changed, so someone else's edit to the other field stands.
    const body = changedFields({ amount, box_number }, { amount: item.amount, box_number: item.box_number ?? null })
    if (!Object.keys(body).length) { cancelEdit(); return }
    update.mutate({ id: item.id, body }, { onSuccess: cancelEdit })
  }

  if (editing) {
    if (isMobile) {
      // Labeled fields on the card, instead of the table's bare inputs.
      return (
        <Form onSubmit={save} className="p-4 bg-navy-50/40 dark:bg-navy-800/40">
          <div className="font-medium mb-3">{item.item_name}{isDO && item.size ? ` · ${item.size}` : ''}</div>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <FormField label={t('delivery.items.amount')} required invalid={t('formCheck.moreThanZero', { field: t('delivery.items.amount') })}>
              <input
                type="text" inputMode="numeric" pattern="[1-9][0-9]*" autoFocus
                className="field"
                value={amount}
                onChange={e => setAmount(wholeNumber(e.target.value))}
              />
              {/* Says what's left instead of quietly turning 40 into 35. */}
              {maxAmount != null && (
                <p className={`text-xs mt-1 ${amount > maxAmount ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                  {t('delivery.items.maxAvailable', { max: maxAmount })}
                </p>
              )}
            </FormField>
            <FormField label={isDO ? t('delivery.items.boxLabel') : t('delivery.items.packageLabel')}>
              <input
                type="text" inputMode="numeric" pattern="[0-9]*"
                className="field"
                placeholder="—"
                value={box_number ?? ''}
                onChange={e => setBoxnumber(wholeNumber(e.target.value) || null)}
              />
            </FormField>
          </div>
          <div className="form-actions flex items-center gap-3">
            <button type="submit" className="btn-primary btn-sm flex items-center gap-1" disabled={update.isPending}>
              <Check size={14} /> {t('delivery.items.save')}
            </button>
            <button type="button" className="btn-secondary btn-sm flex items-center gap-1" onClick={cancelEdit}>
              <X size={14} /> {t('delivery.items.cancel')}
            </button>
          </div>
        </Form>
      )
    }
    return (
      // A table row can't hold a <form>, so Enter and Esc are handled here.
      <tr className="border-b border-slate-50 bg-navy-50/40 dark:border-navy-800/60 dark:bg-navy-800/40"
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); save() }
          else if (e.key === 'Escape') { e.preventDefault(); cancelEdit() }
        }}>
        <td className="p-3 font-medium">{item.item_name}</td>
        {isDO && <td className="p-3">{item.size ?? '—'}</td>}
        <td className="p-2 text-right">
          <input
            type="text" inputMode="numeric" pattern="[0-9]*" autoFocus
            className="field text-right w-20 ml-auto"
            value={amount}
            aria-label={`${t('delivery.items.amount')} · ${item.item_name}${item.size ? ` ${item.size}` : ''}`}
            aria-invalid={maxAmount != null && amount > maxAmount ? true : undefined}
            title={maxAmount != null ? t('delivery.items.maxAvailable', { max: maxAmount }) : undefined}
            onChange={e => setAmount(wholeNumber(e.target.value))}
          />
          {maxAmount != null && amount > maxAmount && (
            <p className="text-xs mt-1 font-medium text-red-600 dark:text-red-400">{t('delivery.items.maxAvailable', { max: maxAmount })}</p>
          )}
        </td>
        <td className="p-2 text-right">
          <input
            type="text" inputMode="numeric" pattern="[0-9]*"
            className="field text-right w-20 ml-auto"
            placeholder="—"
            aria-label={`${isDO ? t('delivery.items.boxLabel') : t('delivery.items.packageLabel')} · ${item.item_name}${item.size ? ` ${item.size}` : ''}`}
            value={box_number ?? ''}
            onChange={e => setBoxnumber(wholeNumber(e.target.value) || null)}
          />
        </td>
        <td className="p-3 text-right">
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="text-green-600 hover:text-green-700 dark:text-green-400" title={t('delivery.items.save')} aria-label={t('delivery.items.save')} disabled={update.isPending} onClick={save}>
              <Check size={16} />
            </button>
            <button type="button" className="text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400" title={t('delivery.items.cancel')} aria-label={t('delivery.items.cancel')} onClick={cancelEdit}>
              <X size={16} />
            </button>
          </div>
        </td>
      </tr>
    )
  }

  // Each button names its line for a screen reader ("Ubah APRON · L"), the
  // visible word first; a list of bare "Ubah" didn't say which.
  const named = (verb: string) => `${verb} ${item.item_name}${isDO && item.size ? ` · ${item.size}` : ''}`
  // Text buttons with an icon, quiet until pointed at (red for Delete).
  const ACTION = 'inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-slate-500 transition-colors dark:text-slate-400'
  if (isMobile) {
    return (
      <div className="pl-4 pr-2 pt-3 pb-1">
        <div className="flex items-start justify-between gap-3 pr-2">
          <span className="font-medium min-w-0 break-words">{item.item_name}{isDO && item.size ? ` · ${item.size}` : ''}</span>
          <span className="font-mono font-semibold shrink-0">{item.amount}</span>
        </div>
        {/* A DO's rows sit under their box's own heading, so only a
            document's package code needs a line of its own. */}
        {!isDO && (
          <div className="text-xs text-slate-500 mt-1 dark:text-slate-400">
            {t('delivery.items.packageColon', { number: item.box_number ?? '—' })}
          </div>
        )}
        {/* Finger-sized (44px tall) and readable: these were 12px grey words.
            Tight padding and icon gap so all four fit one line on a 360px
            phone
            (Hapus used to drop onto a line of its own). */}
        <div className="flex items-center -ml-2 mt-1 flex-wrap">
          <button className={`${ACTION} tap px-1.5 !gap-1 active:bg-slate-100 dark:active:bg-white/5`} title={t('delivery.items.duplicateTooltip')}
            aria-label={named(t('delivery.items.copy'))} onClick={() => onDuplicate(item)}>
            <Copy size={14} aria-hidden /> {t('delivery.items.copy')}
          </button>
          <button className={`${ACTION} tap px-1.5 !gap-1 active:bg-slate-100 dark:active:bg-white/5`} title={t('delivery.items.editTooltip')}
            aria-label={named(t('delivery.items.edit'))} onClick={startEdit}>
            <Pencil size={14} aria-hidden /> {t('delivery.items.edit')}
          </button>
          <button className={`${ACTION} tap px-1.5 !gap-1 active:bg-slate-100 dark:active:bg-white/5`} title={t('delivery.items.changeItemTooltip')}
            aria-label={named(t('delivery.items.changeItem'))} onClick={() => onFullEdit(item)}>
            <Replace size={14} aria-hidden /> {t('delivery.items.changeItem')}
          </button>
          <button className={`${ACTION} tap px-1.5 !gap-1 ml-auto text-red-600 active:bg-red-50 dark:text-red-400 dark:active:bg-red-500/10`}
            aria-label={named(t('delivery.items.delete'))} onClick={() => onRequestDelete(item)}>
            <Trash2 size={14} aria-hidden /> {t('delivery.items.delete')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <tr className="border-b border-slate-50 hover:bg-slate-50 dark:border-navy-800/60 dark:hover:bg-white/5">
      <td className="p-3 font-medium">{item.item_name}</td>
      {isDO && <td className="p-3">{item.size ?? '—'}</td>}
      <td className="p-3 text-right">{item.amount}</td>
      <td className="p-3 text-right font-mono text-slate-500 dark:text-slate-400">{item.box_number ?? '—'}</td>
      <td className="p-3 text-right">
        {/* Icons alone on an upright tablet: with their names the item's own
            name was left a column four letters wide. */}
        <div className="flex items-center justify-end gap-0.5">
          <button className={`${ACTION} px-1.5 py-1 hover:text-navy-800 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-white/5`} title={t('delivery.items.duplicateTooltip')}
            aria-label={named(t('delivery.items.copy'))} onClick={() => onDuplicate(item)}>
            <Copy size={12} aria-hidden /> <span className="hidden lg:inline">{t('delivery.items.copy')}</span>
          </button>
          <button className={`${ACTION} px-1.5 py-1 hover:text-navy-800 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-white/5`} title={t('delivery.items.editTooltip')}
            aria-label={named(t('delivery.items.edit'))} onClick={startEdit}>
            <Pencil size={12} aria-hidden /> <span className="hidden lg:inline">{t('delivery.items.edit')}</span>
          </button>
          <button className={`${ACTION} px-1.5 py-1 hover:text-navy-800 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-white/5`} title={t('delivery.items.changeItemTooltip')}
            aria-label={named(t('delivery.items.changeItem'))} onClick={() => onFullEdit(item)}>
            <Replace size={12} aria-hidden /> <span className="hidden lg:inline">{t('delivery.items.changeItem')}</span>
          </button>
          <button className={`${ACTION} px-1.5 py-1 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-500/10`} title={t('delivery.items.delete')}
            aria-label={named(t('delivery.items.delete'))} onClick={() => onRequestDelete(item)}>
            <Trash2 size={12} aria-hidden /> <span className="hidden lg:inline">{t('delivery.items.delete')}</span>
          </button>
        </div>
      </td>
    </tr>
  )
}

// Edit-only form, used inside the "Change Item" modal above. Delivery ID is
// fixed once an item exists (you don't move an item to a different
// delivery from here).
function DeliveryOrderForm({ editing, onClose }: { editing: DeliveryItem; onClose: () => void }) {
  const { t } = useTranslation()
  const update = deliveryItemHooks.useUpdate()
  const { data: deliveries = [] } = deliveryHooks.useList()
  const delivery = deliveries.find(d => d.id === editing.delivery_id)
  const isDO = (delivery?.type ?? 'DO') === 'DO'
  const orderId = delivery?.order_id ?? null
  // Excludes this item's own amount from "already delivered" so editing it
  // doesn't count against its own headroom.
  const remainingItems = useOrderRemainingItems(orderId, editing.id)

  const [form, setForm] = useState<CreateDeliveryItemRequest>({
    delivery_id: editing.delivery_id,
    item_name:   editing.item_name,
    size:        editing.size ?? '',
    amount:      editing.amount,
    box_number:   editing.box_number ?? null,
  })

  const selectedOrderItem = orderId
    ? remainingItems.find(r => r.item_name === form.item_name && (r.size ?? '') === (form.size ?? ''))
    : undefined
  const maxAmount = selectedOrderItem ? selectedOrderItem.remaining : null

  const handleSubmit = () => {
    if (maxAmount != null && form.amount > maxAmount) {
      toast.error(t('delivery.items.onlyMaxLeft', { max: maxAmount }), { id: ADD_PROBLEM })
      return
    }
    const payload = { ...form, size: form.size || null }
    update.mutate({ id: editing.id, body: payload }, { onSuccess: () => { toast.dismiss(ADD_PROBLEM); onClose() } })
  }

  return (
    <Form onSubmit={handleSubmit} className="space-y-4">
      <FormField label={t('delivery.items.deliveryReadOnly')}>
        <input className="field font-mono bg-slate-50 dark:bg-navy-950" readOnly value={form.delivery_id} />
      </FormField>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {isDO && orderId ? (
          <div className="col-span-1 sm:col-span-2">
            <OrderItemSelect
              items={remainingItems}
              value={{ item_name: form.item_name, size: form.size || null }}
              onSelect={match => setForm(p => ({
                ...p,
                item_name: match?.item_name ?? '',
                size: match?.size ?? '',
              }))}
              label={t('delivery.items.itemName')}
            />
          </div>
        ) : (
          <>
            <FormField label={isDO ? t('delivery.items.itemName') : t('delivery.items.documentName')} required>
              <input className="field" value={form.item_name}
                onChange={e => setForm(p => ({ ...p, item_name: e.target.value.toUpperCase() }))} />
            </FormField>
            {isDO && (
              <FormField label={t('delivery.items.size')}>
                <input className="field" placeholder={t('delivery.items.sizePlaceholder')} value={form.size ?? ''}
                  onChange={e => setForm(p => ({ ...p, size: e.target.value.toUpperCase() }))} />
              </FormField>
            )}
          </>
        )}
        <FormField label={t('delivery.items.amount')} required invalid={t('formCheck.moreThanZero', { field: t('delivery.items.amount') })}>
          <input className="field" type="text" inputMode="numeric" pattern="[1-9][0-9]*" value={form.amount}
            onChange={e => {
              const val = wholeNumber(e.target.value)
              setForm(p => ({ ...p, amount: maxAmount != null ? Math.min(val, maxAmount) : val }))
            }} />
          {maxAmount != null && (
            <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">{t('delivery.items.maxAvailable', { max: maxAmount })}</p>
          )}
        </FormField>
        <FormField label={isDO ? t('delivery.items.boxNumber') : t('delivery.items.packageCode')}>
          <input className="field" type="text" inputMode="numeric" pattern="[0-9]*" value={form.box_number ?? ''}
            onChange={e => setForm(p => ({ ...p, box_number: wholeNumber(e.target.value) || null }))} />
        </FormField>
      </div>
      <div className="form-actions flex gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={update.isPending}>
          {update.isPending ? t('common.saving') : t('delivery.items.update')}
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('delivery.items.cancel')}</button>
      </div>
    </Form>
  )
}