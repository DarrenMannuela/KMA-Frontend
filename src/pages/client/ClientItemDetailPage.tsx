import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, Link, Navigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Image as ImageIcon, Pencil, X, Check, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { EditableCell, Form, FormField, UppercaseField, YearInput } from '@/components/ui'
import { formatRp } from '@/utils/money'
import { Card, ErrorState, LoadingState } from '@/components/ui/Page'
import { Modal } from '@/components/ui/Modal'
import { PhoneList, PhoneRow, PhoneSection } from '@/components/ui/phone'
import { PhoneBar } from '@/components/layout/PhoneBar'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useName } from '@/hooks/useName'
import { niceName } from '@/utils/niceName'
import { clientHooks, clientItemHooks, clientItemPriceHooks } from '@/hooks'
import { useCatalogueBatch, undoCatalogue, useClientSales } from '@/hooks/catalogue'
import { groupDigits, onAmountPaste, stripCommas } from '@/utils/NumberFormat'
import { MAX_UNIT_PRICE } from '@/utils/limits'
import { priceForYear } from '@/utils/PriceHistory'
import { formatDateShort, formatDay, localDay } from '@/utils/MonthUtils'
import { isTyping } from '@/utils/isTyping'
import type { Client, ClientItem, ClientItemPrice, UpdateClientItemRequest } from '@/types'
import { adjustPrice, compareSizes, itemKey, itemLabel, pctChange, yearStart } from './catalogue/catalogueModel'

// The item's photo: upload, replace, remove.
function ItemPhotoPanel({ item }: { item: ClientItem }) {
  const { t } = useTranslation()
  const upload = clientItemHooks.useUploadPhoto()
  const remove = clientItemHooks.useDeletePhoto()
  const inputRef = useRef<HTMLInputElement>(null)
  const [imgFailed, setImgFailed] = useState(false)
  // Remove asks for a second click.
  const [confirmingRemove, setConfirmingRemove] = useState(false)

  const handleRemove = () => {
    if (!confirmingRemove) { setConfirmingRemove(true); return }
    setConfirmingRemove(false)
    remove.mutate(item.id, { onError: () => toast.error(t('catalogue.item.removePhotoFailed')) })
  }

  return (
    <div className="flex flex-col items-center gap-2 sm:gap-3">
      {item.photo_path && !imgFailed ? (
        <a href={item.photo_path} target="_blank" rel="noopener noreferrer" title={t('catalogue.item.viewFullSize')} className="w-full">
          <img
            src={item.photo_path}
            alt={item.item_name}
            className="w-full aspect-square rounded-xl object-cover border border-slate-200 dark:border-navy-700"
            onError={() => setImgFailed(true)}
          />
        </a>
      ) : item.photo_path && imgFailed ? (
        <div className="w-full aspect-square rounded-xl bg-red-50 flex items-center justify-center text-red-300 border border-red-100 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-500" title={t('catalogue.item.imageFailed')}>
          <ImageIcon size={40} aria-hidden />
        </div>
      ) : (
        <div className="w-full aspect-square rounded-xl bg-slate-100 flex items-center justify-center text-slate-300 dark:bg-white/10 dark:text-slate-600">
          <ImageIcon size={40} aria-hidden />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-x-3">
        <button
          onClick={() => inputRef.current?.click()}
          disabled={upload.isPending}
          className="tap text-sm font-medium text-navy-600 hover:underline disabled:opacity-40 disabled:no-underline dark:text-navy-200"
        >
          {upload.isPending ? t('catalogue.item.uploading') : item.photo_path ? t('catalogue.item.replacePhoto') : t('catalogue.item.uploadPhoto')}
        </button>
        {item.photo_path && (
          <button
            onClick={handleRemove}
            onBlur={() => setConfirmingRemove(false)}
            disabled={remove.isPending}
            className={`tap text-sm hover:underline disabled:opacity-40 disabled:no-underline ${confirmingRemove ? 'text-red-700 font-medium dark:text-red-300' : 'text-red-500 dark:text-red-400'}`}
          >
            {remove.isPending ? t('catalogue.item.removing') : confirmingRemove ? t('catalogue.item.clickAgain') : t('catalogue.item.remove')}
          </button>
        )}
      </div>
      <input
        ref={inputRef} type="file" accept="image/jpeg,image/png" className="hidden"
        onChange={e => {
          const file = e.target.files?.[0]
          if (file) {
            upload.mutate({ id: item.id, file }, { onError: () => toast.error(t('catalogue.item.uploadPhotoFailed')) })
            setImgFailed(false)
          }
          e.target.value = ''
        }}
      />
    </div>
  )
}

// Name, size and notes, edited in place.
function ItemDetailsPanel({ item }: { item: ClientItem }) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const nameOf = useName()
  const update = clientItemHooks.useUpdate()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<UpdateClientItemRequest>({
    item_name: item.item_name, size: item.size, notes: item.notes,
  })

  const startEdit = () => {
    setForm({ item_name: item.item_name, size: item.size, notes: item.notes })
    setEditing(true)
  }
  const save = () => update.mutate({ id: item.id, body: form }, {
    onSuccess: () => setEditing(false),
    onError: () => toast.error(t('catalogue.item.saveFailed')),
  })

  const fields = (
    <Form onSubmit={save} className="flex-1 min-w-0 space-y-3">
      <FormField label={t('orders.itemForm.itemName')} required>
        <UppercaseField className="field" value={form.item_name ?? ''}
          onChange={v => setForm(p => ({ ...p, item_name: v }))} />
      </FormField>
      <FormField label={t('orders.itemForm.size')}>
        <UppercaseField className="field" value={form.size ?? ''}
          onChange={v => setForm(p => ({ ...p, size: v || null }))} />
      </FormField>
      <FormField label={t('catalogue.item.notes')}>
        <UppercaseField as="textarea" className="field resize-none" rows={2} value={form.notes ?? ''}
          onChange={v => setForm(p => ({ ...p, notes: v || null }))} />
      </FormField>
      <div className="form-actions flex gap-2">
        <button type="submit" className="btn-primary !py-1.5 !px-3 text-sm inline-flex items-center gap-1.5" disabled={update.isPending}>
          <Check size={14} /> {update.isPending ? t('common.saving') : t('common.save')}
        </button>
        <button type="button" className="btn-secondary !py-1.5 !px-3 text-sm inline-flex items-center gap-1.5" onClick={() => setEditing(false)}>
          <X size={14} /> {t('common.cancel')}
        </button>
      </div>
    </Form>
  )

  if (!editing || isMobile) {
    return (
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-navy-900 break-words dark:text-slate-50">{nameOf(item.item_name)}</h2>
            <p className="text-sm text-slate-500 mt-0.5 dark:text-slate-400">{item.size ?? t('catalogue.item.noSize')}</p>
          </div>
          <button onClick={startEdit} className={isMobile ? 'bar-btn -mr-2.5 -mt-2' : 'btn-ghost btn-sm !px-2'} title={t('catalogue.item.editItem')} aria-label={t('catalogue.item.editItem')}>
            <Pencil size={isMobile ? 18 : 14} />
          </button>
        </div>
        <p className="text-sm text-slate-500 mt-3 whitespace-pre-wrap dark:text-slate-400">{nameOf(item.notes) || t('catalogue.item.noNotes')}</p>
        {editing && <Modal title={t('catalogue.item.editItem')} onClose={() => setEditing(false)}>{fields}</Modal>}
      </div>
    )
  }

  return fields
}

/** The item's price for each year, newest first: edit in place, add a year,
 *  remove one. Saved through the catalogue batch, so Ctrl+Z undoes it. */
function ItemPrices({ item, prices }: { item: ClientItem; prices: ClientItemPrice[] }) {
  const { t } = useTranslation()
  const save = useCatalogueBatch()
  const rows = [...prices].sort((a, b) => b.year - a.year)
  const [newYear, setNewYear] = useState(() => (rows[0]?.year ?? new Date().getFullYear() - 1) + 1)
  const [newPrice, setNewPrice] = useState('')
  const tooBig = Number(newPrice || 0) > MAX_UNIT_PRICE
  const set = (year: number, price: number, effective: string | null, label: string) => save.mutate({
    label, batch: { client_id: item.client_id, set_prices: [{ client_item_id: item.id, year, price, effective_date: effective }] },
  })
  const remove = (year: number) => save.mutate({
    label: t('catalogue.item.removedPrice', { year }), batch: { client_id: item.client_id, delete_prices: [{ client_item_id: item.id, year }] },
  })
  const add = () => {
    const existing = rows.find(r => r.year === newYear)
    set(newYear, Number(newPrice), existing?.effective_date ?? yearStart(newYear), `${newYear}: ${formatRp(Number(newPrice))}`)
    setNewPrice('')
    setNewYear(y => y + 1)
  }
  const last = rows[0]

  return (
    <Card title={t('catalogue.item.pricesByYear')} bodyClassName="p-0 pt-2">
      {/* overflow-x-auto: the fixed-width columns alone (Year/vs year
         before/From/delete) already add up to more than a phone's width,
         with nothing here to hide below a breakpoint the way the main
         catalogue table does — scroll it within the card instead of
         letting it force the whole page wider. */}
      <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-slate-500 border-b border-slate-100 dark:text-slate-400 dark:border-navy-800">
            <th className="text-left font-medium pl-4 pr-2 sm:px-5 py-2 w-14 sm:w-20">{t('catalogue.item.year')}</th>
            <th className="text-right font-medium px-2 py-2">{t('orders.detail.price')}</th>
            {/* The change column gives way on a phone, so the date and the
                delete button stay on screen. */}
            <th className="hidden sm:table-cell text-right font-medium px-2 py-2 w-24">{t('catalogue.item.vsYearBefore')}</th>
            <th className="text-left font-medium px-2 sm:px-4 py-2 sm:w-40">{t('catalogue.item.from')}</th>
            <th className="w-10"><span className="sr-only">{t('common.actions')}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => {
            const prev = rows[i + 1]
            const pct = prev ? pctChange(prev.price, p.price) : null
            return (
              <tr key={p.id} className="group border-t border-slate-50 dark:border-navy-800/60">
                <td className="pl-4 pr-2 sm:px-5 py-1 font-mono text-slate-600 dark:text-slate-300">{p.year}</td>
                <td className="px-1 py-0.5 text-right font-mono whitespace-nowrap">
                  <EditableCell type="number" value={p.price}
                    format={v => <span className="font-semibold text-navy-900 dark:text-slate-100">{formatRp(Number(v))}</span>}
                    onSave={v => (Number(v) ? set(p.year, Number(v), p.effective_date, `${p.year}: ${formatRp(Number(v))}`) : remove(p.year))} />
                </td>
                <td className={`hidden sm:table-cell px-2 py-1 text-right text-xs ${pct == null ? 'text-slate-300 dark:text-navy-700' : pct > 0 ? 'text-green-700 dark:text-green-400' : pct < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                  {pct == null ? '' : pct === 0 ? t('catalogue.same') : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                </td>
                <td className="px-1 sm:px-3 py-0.5 whitespace-nowrap text-slate-500 dark:text-slate-400">
                  <EditableCell type="date" value={p.effective_date ? localDay(p.effective_date) : null}
                    format={v => formatDateShort(String(v))}
                    onSave={v => set(p.year, p.price, v ? new Date(String(v)).toISOString() : null, t('catalogue.item.priceDateChanged', { year: p.year }))} />
                </td>
                <td className="pr-3">
                  {/* opacity-60, not opacity-0: see the matching comment in
                     CatalogueTab.tsx — a hover-only reveal has no touch
                     equivalent, and removing a year's price has no other path. */}
                  <button className="btn-ghost !p-2 opacity-60 group-hover:opacity-100 focus:opacity-100" title={t('catalogue.item.removeYearPrice', { year: p.year })} aria-label={t('catalogue.item.removeYearPrice', { year: p.year })} onClick={() => remove(p.year)}>
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>
      {!rows.length && <p className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">{t('catalogue.item.noPricesYet')}</p>}
      {/* Adding a year's price: under the table rather than as its last
          row, where on a phone it ran off the right edge with its button. */}
      <div role="group" aria-label={t('qOrders.addYearPrice')}
        className="flex flex-wrap items-center gap-2 px-4 sm:px-5 py-2.5 border-t border-slate-100 bg-slate-50/60 dark:border-navy-800 dark:bg-navy-950/60">
        <YearInput className="field !py-1 !px-2 !w-20" value={newYear} aria-label={t('catalogue.item.year')} onChange={setNewYear} />
        <input className="field !py-1 font-mono text-right flex-1 min-w-[7rem] max-w-[160px]" inputMode="numeric" aria-label={t('orders.detail.price')}
          placeholder={last ? groupDigits(String(last.price)) : t('catalogue.item.pricePlaceholder')}
          value={groupDigits(newPrice)} onChange={e => setNewPrice(stripCommas(e.target.value).slice(0, 10))}
          onPaste={onAmountPaste(d => setNewPrice(d.slice(0, 10)))}
          aria-invalid={tooBig || undefined}
          onKeyDown={e => e.key === 'Enter' && newPrice && !tooBig && add()} />
        <div className="flex items-center gap-1 ml-auto">
          {last && [5, 10].map(pct => (
            <button key={pct} className="btn-ghost btn-sm" title={t('catalogue.item.roundedUpTitle', { pct, year: last.year })}
              onClick={() => setNewPrice(String(adjustPrice(last.price, { mode: 'pct', amount: pct, roundTo: 1000 })))}>
              +{pct}%
            </button>
          ))}
          <button className="btn-primary btn-sm" disabled={!newPrice || tooBig || save.isPending} onClick={add}>
            {rows.some(r => r.year === newYear) ? t('catalogue.item.replace') : t('catalogue.item.add')}
          </button>
        </div>
        {tooBig && <p role="alert" className="basis-full text-xs font-medium text-red-600 dark:text-red-400">{t('serverErrors.badPrice')}</p>}
      </div>
    </Card>
  )
}

/** Every order of this item by this client, with the price it went at next
 *  to the catalogue price for that year. */
function ItemSales({ item, prices, client }: { item: ClientItem; prices: ClientItemPrice[]; client: Client | undefined }) {
  const { t } = useTranslation()
  const { sales, isLoading } = useClientSales(client)
  const lines = sales.get(itemKey(item.item_name, item.size)) ?? []
  const byYear = new Map<number, number>()
  for (const s of lines) byYear.set(new Date(s.date).getFullYear(), (byYear.get(new Date(s.date).getFullYear()) ?? 0) + s.qty)

  return (
    <Card title={t('catalogue.item.orders')} bodyClassName="p-0 pt-2"
      actions={byYear.size > 0 && (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {[...byYear].sort((a, b) => b[0] - a[0]).map(([y, q]) => `${y}: ${q.toLocaleString('id-ID')} pcs`).join(' · ')}
        </span>
      )}>
      {isLoading ? <LoadingState /> : !lines.length ? (
        <p className="px-5 pb-4 text-sm text-slate-500 dark:text-slate-400">{client ? t('catalogue.item.hasntOrdered', { name: client.client_name }) : t('catalogue.item.notOrderedYet')}</p>
      ) : (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-500 border-b border-slate-100 dark:text-slate-400 dark:border-navy-800">
                <th className="text-left font-medium pl-4 pr-2 sm:px-5 py-2">{t('catalogue.item.order')}</th>
                <th className="text-left font-medium px-2 py-2">{t('common.date')}</th>
                <th className="text-right font-medium px-2 py-2">{t('orders.detail.qty')}</th>
                <th className="text-right font-medium pl-2 pr-4 sm:pr-2 py-2">{t('orders.detail.price')}</th>
                <th className="hidden sm:table-cell text-right font-medium pr-4 pl-2 sm:px-5 py-2 whitespace-nowrap">{t('catalogue.catalogue')}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((s, i) => {
                const listed = priceForYear(prices, new Date(s.date).getFullYear())
                const off = listed && listed.price !== s.price
                return (
                  <tr key={`${s.orderId}-${i}`} className="border-t border-slate-50 dark:border-navy-800/60">
                    <td className="pl-4 pr-2 sm:px-5 py-1.5 whitespace-nowrap"><Link to={`/orders/${encodeURIComponent(s.orderId)}`} className="text-navy-700 hover:underline font-mono text-xs dark:text-slate-200">{s.orderId}</Link></td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-500 dark:text-slate-400">{formatDateShort(s.date)}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{s.qty.toLocaleString('id-ID')}</td>
                    <td className={`pl-2 pr-4 sm:pr-2 py-1.5 whitespace-nowrap text-right font-mono ${off ? 'text-amber-700 dark:text-amber-400' : 'text-navy-900 dark:text-slate-100'}`}>{formatRp(s.price)}</td>
                    <td className="hidden sm:table-cell pr-4 pl-2 sm:px-5 py-1.5 whitespace-nowrap text-right font-mono text-slate-500 dark:text-slate-400">{listed ? formatRp(listed.price) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

/** The prices on a phone: a year a row, and a small form for one of them (or
 *  the next year's). */
function PhonePrices({ item, prices }: { item: ClientItem; prices: ClientItemPrice[] }) {
  const { t } = useTranslation()
  const save = useCatalogueBatch()
  const rows = [...prices].sort((a, b) => b.year - a.year)
  const [form, setForm] = useState<{ year: number; price: string; from: string; editing: boolean } | null>(null)
  const last = rows[0]
  const openNew = () => {
    const year = (last?.year ?? new Date().getFullYear() - 1) + 1
    setForm({ year, price: '', from: localDay(yearStart(year)), editing: false })
  }
  const submit = () => {
    const f = form!
    save.mutate({
      label: `${f.year}: ${formatRp(Number(f.price))}`,
      batch: { client_id: item.client_id, set_prices: [{ client_item_id: item.id, year: f.year, price: Number(f.price), effective_date: f.from ? new Date(f.from).toISOString() : yearStart(f.year) }] },
    })
    setForm(null)
  }
  const remove = () => {
    save.mutate({ label: t('catalogue.item.removedPrice', { year: form!.year }), batch: { client_id: item.client_id, delete_prices: [{ client_item_id: item.id, year: form!.year }] } })
    setForm(null)
  }
  return (
    <PhoneSection title={t('catalogue.item.pricesByYear')} aside={<button type="button" className="text-btn -my-1.5" onClick={openNew}>{t('catalogue.item.add')}</button>}>
      {!rows.length && <p className="text-sm text-slate-500 dark:text-slate-400">{t('catalogue.item.noPriceYet')}</p>}
      <PhoneList>
        {rows.map((p, i) => {
          const pct = rows[i + 1] ? pctChange(rows[i + 1].price, p.price) : null
          return (
            <PhoneRow key={p.id} name={p.year} amount={formatRp(p.price)} opens="dialog"
              onClick={() => setForm({ year: p.year, price: String(p.price), from: p.effective_date ? localDay(p.effective_date) : '', editing: true })}
              meta={p.effective_date && t('catalogue.item.fromDay', { date: formatDay(p.effective_date) })}
              badge={pct ? `${pct > 0 ? '+' : ''}${pct.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : null} />
          )
        })}
      </PhoneList>
      {form && (
        <Modal title={form.editing ? t('catalogue.item.priceOf', { year: form.year }) : t('qOrders.addYearPrice')} onClose={() => setForm(null)}>
          <Form onSubmit={submit} className="space-y-4">
            {!form.editing && (
              <FormField label={t('catalogue.item.year')} required>
                <YearInput className="field" value={form.year} aria-label={t('catalogue.item.year')} onChange={year => setForm({ ...form, year, from: localDay(yearStart(year)) })} />
              </FormField>
            )}
            <FormField label={t('orders.detail.price')} required invalid={t('serverErrors.badPrice')}>
              <input className="field font-mono" inputMode="numeric" pattern=".*[1-9].*" value={groupDigits(form.price)}
                placeholder={last ? groupDigits(String(last.price)) : t('catalogue.item.pricePlaceholder')}
                onChange={e => setForm({ ...form, price: stripCommas(e.target.value).slice(0, 10) })}
                onPaste={onAmountPaste(d => setForm({ ...form, price: d.slice(0, 10) }))} />
              {!form.editing && last && (
                <div className="mt-2 flex gap-2">
                  {[5, 10].map(pct => (
                    <button key={pct} type="button" className="btn-secondary btn-sm" onClick={() => setForm({ ...form, price: String(adjustPrice(last.price, { mode: 'pct', amount: pct, roundTo: 1000 })) })}>+{pct}% {t('catalogue.item.fromYear', { year: last.year })}</button>
                  ))}
                </div>
              )}
              {Number(form.price || 0) > MAX_UNIT_PRICE && <p role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">{t('serverErrors.badPrice')}</p>}
            </FormField>
            <FormField label={t('catalogue.item.from')}>
              <input type="date" className="field" value={form.from} onChange={e => setForm({ ...form, from: e.target.value })} />
            </FormField>
            <div className="form-actions flex gap-2">
              <button type="submit" className="btn-primary" disabled={save.isPending || Number(form.price || 0) > MAX_UNIT_PRICE}>{t('common.save')}</button>
              {form.editing ? <button type="button" className="btn-ghost text-red-600 dark:text-red-400" onClick={remove}><Trash2 size={16} aria-hidden /> {t('common.delete')}</button>
                : <button type="button" className="btn-secondary" onClick={() => setForm(null)}>{t('common.cancel')}</button>}
            </div>
          </Form>
        </Modal>
      )}
    </PhoneSection>
  )
}

/** Its orders on a phone, with the price it went at. */
function PhoneSales({ item, prices, client }: { item: ClientItem; prices: ClientItemPrice[]; client: Client | undefined }) {
  const { t } = useTranslation()
  const { sales, isLoading } = useClientSales(client)
  const lines = sales.get(itemKey(item.item_name, item.size)) ?? []
  const [all, setAll] = useState(false)
  return (
    <PhoneSection title={t('catalogue.item.orders')} aside={lines.length > 0 && <span className="text-sm text-slate-500 dark:text-slate-400">{t('common.pcs', { count: lines.reduce((n, l) => n + l.qty, 0) })}</span>}>
      {isLoading ? <LoadingState /> : !lines.length ? <p className="text-sm text-slate-500 dark:text-slate-400">{t('catalogue.item.notOrderedYet')}</p> : (
        <PhoneList>
          {(all ? lines : lines.slice(0, 5)).map((s, i) => {
            const listed = priceForYear(prices, new Date(s.date).getFullYear())
            return (
              <PhoneRow key={`${s.orderId}-${i}`} to={`/orders/${encodeURIComponent(s.orderId)}`} name={s.orderId} amount={formatRp(s.price)}
                meta={`${formatDay(s.date)} · ${t('common.pcs', { count: s.qty })}`}
                badge={listed && listed.price !== s.price ? t('catalogue.item.listedAt', { price: formatRp(listed.price) }) : null} />
            )
          })}
        </PhoneList>
      )}
      {!all && lines.length > 5 && <button type="button" className="text-btn" onClick={() => setAll(true)}>{t('common.showMoreLeft', { n: lines.length - 5 })}</button>}
    </PhoneSection>
  )
}

export function ClientItemDetailPage() {
  const { clientId: clientIdParam, itemId: itemIdParam } = useParams<{ clientId: string; itemId: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const clientId = Number(clientIdParam)
  const itemId = Number(itemIdParam)

  const { data: client } = clientHooks.useGet(clientId)
  const { data: item, isLoading: itemLoading, isError: itemError, error: itemFetchError, refetch: refetchItem } = clientItemHooks.useGet(itemId)
  const { data: prices = [], isLoading: pricesLoading, isError: pricesError, refetch: refetchPrices } = clientItemPriceHooks.useByItem(itemId)
  const { data: catalogue = [] } = clientItemHooks.useByClient(clientId)
  const qc = useQueryClient()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !isTyping(e.target)) {
        e.preventDefault()
        undoCatalogue(qc)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [qc])

  if (itemLoading) return <div className="p-4 md:p-6"><LoadingState label={t('catalogue.item.loading')} /></div>
  if (itemError) return <div className="p-4 md:p-6"><ErrorState what={t('catalogue.item.errorWhat')} onRetry={() => refetchItem()} error={itemFetchError} back={{ to: `/clients/${clientId}?tab=catalogue` }} /></div>
  if (!item) return <div className="p-4 md:p-6"><ErrorState what={t('catalogue.item.errorWhat')} notFound back={{ to: `/clients/${clientId}?tab=catalogue` }} /></div>
  // A link with the wrong client in it (typed, or the client's number
  // changed) showed this item under that other client: go to its own.
  if (item.client_id !== clientId) return <Navigate replace to={`/clients/${item.client_id}/items/${item.id}`} />

  const sizes = catalogue.filter(i => i.item_name === item.item_name).sort((a, b) => compareSizes(a.size, b.size))
  const back = `/clients/${clientId}?tab=catalogue`

  if (isMobile) {
    return (
      <div className="px-4 pb-6 pt-1">
        <PhoneBar title={niceName(client?.client_name) || t('common.client')} back={{ to: back, label: t('catalogue.item.backToCatalogue') }} />
        <div className="flex items-start gap-4 pt-2">
          <div className="w-32 shrink-0"><ItemPhotoPanel item={item} /></div>
          <ItemDetailsPanel item={item} />
        </div>
        {sizes.length > 1 && (
          <nav aria-label={t('qOrders.sizes', { name: item.item_name })} className="mt-3 flex flex-wrap gap-1.5">
            {sizes.map(s => (
              <Link key={s.id} to={`/clients/${clientId}/items/${s.id}`} aria-current={s.id === item.id ? 'page' : undefined}
                className={`tap-square rounded-full px-3 text-sm ${s.id === item.id ? 'bg-navy-900 font-medium text-white dark:bg-slate-100 dark:text-navy-950' : 'bg-slate-100 text-navy-900 dark:bg-white/10 dark:text-slate-100'}`}>
                {s.size || t('catalogue.oneSize')}
              </Link>
            ))}
          </nav>
        )}
        {pricesLoading ? <LoadingState /> : pricesError ? <ErrorState what={t('catalogue.item.errorWhatPrices')} onRetry={() => refetchPrices()} /> : <PhonePrices item={item} prices={prices} />}
        <PhoneSales item={item} prices={prices} client={client} />
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => navigate(back)} className="btn-secondary !px-2.5 shrink-0" title={t('catalogue.item.backToCatalogue')} aria-label={t('catalogue.item.backToCatalogue')}>
          <ArrowLeft size={14} />
        </button>
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <Link to={back} className="hover:underline">{client?.client_name ?? t('common.client')}</Link> / {t('catalogue.catalogue')}
          </p>
          <h1 className="font-display font-semibold text-navy-900 leading-tight break-words dark:text-slate-50">{itemLabel(item)}</h1>
        </div>
        {sizes.length > 1 && (
          <nav aria-label={t('qOrders.sizes', { name: item.item_name })} className="w-full sm:w-auto sm:ml-auto flex flex-wrap sm:justify-end gap-1">
            {sizes.map(s => (
              <Link key={s.id} to={`/clients/${clientId}/items/${s.id}`} aria-current={s.id === item.id ? 'page' : undefined}
                className={`tap-square px-2.5 py-1 rounded-lg text-xs border ${s.id === item.id ? 'bg-navy-900 text-white border-navy-900 dark:bg-white/15 dark:text-slate-50 dark:border-navy-500' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 dark:bg-navy-900 dark:text-slate-300 dark:border-navy-700 dark:hover:border-navy-600'}`}>
                {s.size || t('catalogue.oneSize')}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {/* Photo beside the details at every width (on a phone a full-width
          empty photo square took the whole first screen), in one card
          rather than a card each. */}
      <div className="card p-3 sm:p-4 flex flex-row gap-3 md:gap-5 items-start">
        {/* An empty photo square stays small: at full size, with "No notes"
            beside it, the card was mostly blank space. */}
        <div className={`shrink-0 ${item.photo_path ? 'w-32 sm:w-44 md:w-64' : 'w-28 sm:w-36'}`}>
          <ItemPhotoPanel item={item} />
        </div>
        <ItemDetailsPanel item={item} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        {pricesLoading ? <LoadingState /> : pricesError ? (
          <ErrorState what={t('catalogue.item.errorWhatPrices')} onRetry={() => refetchPrices()} />
        ) : (
          <ItemPrices item={item} prices={prices} />
        )}
        <ItemSales item={item} prices={prices} client={client} />
      </div>
    </div>
  )
}