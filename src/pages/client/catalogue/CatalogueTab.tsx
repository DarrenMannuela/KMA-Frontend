import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Copy, Download, FileUp, Image as ImageIcon, Package, Plus, Printer, Search, Trash2, TrendingUp, X,
} from 'lucide-react'
import { ConfirmDialog, EditableCell } from '@/components/ui'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { PhoneFold } from '@/components/ui/phone'
import { PhoneSelect } from '@/components/ui/PhoneSelect'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useName } from '@/hooks/useName'
import { formatRp } from '@/utils/money'
import { Card, ErrorState, LoadingState } from '@/components/ui/Page'
import { useCatalogueBatch, undoCatalogue, useClientSales, type Sale } from '@/hooks/catalogue'
import { buildXlsx, downloadBlob, type SheetSpec } from '@/utils/xlsx'
import { formatDateShort, localDay } from '@/utils/MonthUtils'
import { isTyping } from '@/utils/isTyping'
import i18n from '@/i18n/config'
import type { Client, ClientItem, ClientItemPrice } from '@/types'
import {
  catalogueSheet, groupCatalogue, itemKey, itemLabel, pctChange, priceBefore, priceIn, priceYears, yearStart,
} from './catalogueModel'
import { RaisePricesDialog } from './RaisePricesDialog'
import { AddItemsDialog } from './AddItemsDialog'
import { CopyFromClientDialog } from './CopyFromClientDialog'
import { CatalogueImportDialog } from './CatalogueImportDialog'
import { PhoneCatalogue } from './PhoneCatalogue'

type Dialog =
  | { kind: 'raise'; items: ClientItem[] }
  | { kind: 'add'; name?: string; notes?: string | null }
  | { kind: 'copy' }
  | { kind: 'import' }
  | { kind: 'delete'; items: ClientItem[] }

const thisYear = new Date().getFullYear()

function Thumb({ item, onOpen }: { item: ClientItem | undefined; onOpen: () => void }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  return (
    <button onClick={onOpen} title={t('catalogue.openItemPage')} aria-label={`${t('catalogue.openItemPage')}${item ? `: ${item.item_name}` : ''}`} className="shrink-0 rounded-lg">
      {item?.photo_path && !failed ? (
        <img src={item.photo_path} alt="" onError={() => setFailed(true)}
          className="w-9 h-9 rounded-lg object-cover border border-slate-200 hover:opacity-80 dark:border-navy-700" />
      ) : (
        <span className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-500 dark:hover:bg-white/20">
          <ImageIcon size={15} aria-hidden />
        </span>
      )}
    </button>
  )
}

const soldText = (sales: Sale[] | undefined) => {
  if (!sales?.length) return null
  const qty = sales.reduce((n, s) => n + s.qty, 0)
  return i18n.t('catalogue.sold', { qty: qty.toLocaleString('id-ID'), count: sales.length })
}

/** A client's catalogue: each item with its sizes, their price for a year
 *  next to the year before (edit in place), what's been ordered, and the
 *  tools to set a whole year's prices at once. */
export function CatalogueTab({ client, items, isLoading, isError, onRetry, allPrices, pricesByItem, onPrint }: {
  client: Client
  items: ClientItem[]
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  allPrices: Record<string, ClientItemPrice[]>
  pricesByItem: Record<number, ClientItemPrice[]>
  onPrint: (year: number) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const isMobile = useIsMobile()
  const name = useName()
  const save = useCatalogueBatch()
  const { sales } = useClientSales(client)
  const [query, setQuery] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [year, setYear] = useState(thisYear)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [dialog, setDialog] = useState<Dialog | null>(null)
  // Ordered lines left out of "add them to the catalogue".
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const searchRef = useRef<HTMLInputElement>(null)

  const years = useMemo(() => {
    const ys = new Set([...priceYears(pricesByItem, items), thisYear, thisYear + 1])
    return [...ys].sort((a, b) => b - a)
  }, [pricesByItem, items])

  const groups = useMemo(() => {
    const q = query.trim().toUpperCase()
    return groupCatalogue(items)
      .map(g => ({
        ...g,
        items: g.items.filter(i =>
          (!q || itemLabel(i).toUpperCase().includes(q) || (i.notes ?? '').toUpperCase().includes(q)) &&
          (!onlyMissing || !priceIn(pricesByItem[i.id], year))),
      }))
      .filter(g => g.items.length)
  }, [items, query, onlyMissing, pricesByItem, year])
  const shown = groups.flatMap(g => g.items)
  const missing = items.filter(i => !priceIn(pricesByItem[i.id], year)).length
  const pickedItems = items.filter(i => selected.has(i.id))

  // Lines this client ordered that aren't in the catalogue.
  const notListed = useMemo(() => {
    const listed = new Set(items.map(i => itemKey(i.item_name, i.size)))
    return [...sales].filter(([k]) => !listed.has(k)).map(([, s]) => s)
      .sort((a, b) => a[0].item.localeCompare(b[0].item))
  }, [items, sales])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialog) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !isTyping(e.target)) {
        e.preventDefault()
        undoCatalogue(qc)
      } else if (e.key === '/' && !isTyping(e.target)) {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (e.key === 'Escape' && selected.size && !isTyping(e.target)) {
        setSelected(new Set())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [qc, dialog, selected.size])

  const toggle = (ids: number[]) => setSelected(prev => {
    const next = new Set(prev)
    const all = ids.every(id => next.has(id))
    for (const id of ids) if (all) next.delete(id); else next.add(id)
    return next
  })

  const setPrice = (item: ClientItem, value: number) => {
    const current = priceIn(pricesByItem[item.id], year)
    if (!value) {
      if (current) save.mutate({ label: t('catalogue.removedPriceOf', { year, name: itemLabel(item) }), batch: { client_id: client.id, delete_prices: [{ client_item_id: item.id, year }] } })
      return
    }
    save.mutate({
      label: `${itemLabel(item)} ${year}: ${formatRp(value)}`,
      batch: { client_id: client.id, set_prices: [{ client_item_id: item.id, year, price: value, effective_date: current?.effective_date ?? yearStart(year) }] },
    })
  }

  const remove = (gone: ClientItem[]) => save.mutate({
    label: gone.length === 1 ? t('catalogue.deletedOne', { name: itemLabel(gone[0]) }) : t('catalogue.deletedMany', { count: gone.length }),
    batch: { client_id: client.id, delete_items: gone.map(i => i.id) },
  }, { onSuccess: () => setSelected(new Set()) })

  const toAdd = notListed.filter(s => !skipped.has(itemKey(s[0].item, s[0].size)))
  const addFromOrders = () => save.mutate({
    label: t('catalogue.addedFromOrders', { count: toAdd.length }),
    batch: {
      client_id: client.id,
      upsert_items: toAdd.map(s => {
        const last = s[0]
        const y = new Date(last.date).getFullYear()
        return { item_name: last.item, size: last.size, prices: last.price > 0 ? [{ year: y, price: last.price, effective_date: yearStart(y) }] : [] }
      }),
    },
  })

  const exportExcel = () => {
    const lines = [...sales.values()].flat().sort((a, b) => b.date.localeCompare(a.date))
    const salesSheet: SheetSpec = {
      name: 'Orders',
      columns: [
        { header: 'Order' }, { header: 'Date', kind: 'date', width: 12 }, { header: 'Item', width: 34 }, { header: 'Size', width: 8 },
        { header: 'Qty', kind: 'number', width: 8 }, { header: 'Price', kind: 'money', width: 14 }, { header: 'Subtotal', kind: 'money', width: 15 },
      ],
      rows: lines.map(s => [s.orderId, localDay(s.date), s.item, s.size, s.qty, s.price, s.qty * s.price]),
    }
    downloadBlob(buildXlsx([catalogueSheet(items, pricesByItem), salesSheet]), `Catalogue ${client.client_name}.xlsx`)
  }

  const open = (item: ClientItem) => navigate(`/clients/${client.id}/items/${item.id}`)
  const prevYear = year - 1

  const chips = (
    <div className="flex flex-wrap gap-1.5">
      {notListed.map(s => {
        const k = itemKey(s[0].item, s[0].size)
        const on = !skipped.has(k)
        return (
          <button key={k} title={on ? t('catalogue.leaveOut') : t('catalogue.addThisOne')} aria-pressed={on}
            onClick={() => setSkipped(p => { const n = new Set(p); if (on) n.add(k); else n.delete(k); return n })}
            className={isMobile ? `inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-xl px-3 text-left text-sm ${on ? 'bg-slate-100 text-navy-900 dark:bg-white/10 dark:text-slate-100' : 'text-slate-500 line-through dark:text-slate-400'}`
              : `badge gap-1.5 border ${on ? 'bg-navy-50 text-navy-800 border-navy-100 dark:bg-navy-800 dark:text-navy-200 dark:border-navy-700' : 'bg-white text-slate-400 border-slate-200 line-through dark:bg-navy-900 dark:text-slate-500 dark:border-navy-700'}`}>
            <span>{name(s[0].item)}</span>
            <span className={s[0].size ? '' : 'opacity-80'}>({s[0].size || t('orders.itemForm.noSize')})</span>
            <span className="opacity-70">{formatRp(s[0].price)}</span>
          </button>
        )
      })}
    </div>
  )
  const addListed = toAdd.length === notListed.length ? t('catalogue.addThemAll') : t('catalogue.addSome', { count: toAdd.length })

  const dialogs = (<>
      {dialog?.kind === 'raise' && (
        <RaisePricesDialog clientId={client.id} items={dialog.items} pricesByItem={pricesByItem}
          defaultYear={priceIn(pricesByItem[dialog.items[0]?.id], year) ? year + 1 : year} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'add' && (
        <AddItemsDialog clientId={client.id} catalogue={items} year={year}
          initialName={dialog.name} initialNotes={dialog.notes} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'copy' && (
        <CopyFromClientDialog clientId={client.id} catalogue={items} allPrices={allPrices} year={year} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'import' && (
        <CatalogueImportDialog clientId={client.id} clientName={client.client_name} catalogue={items}
          pricesByItem={pricesByItem} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          message={dialog.items.some(i => i.photo_path)
            ? (dialog.items.length === 1 ? t('catalogue.deleteConfirmPhotosOne', { name: itemLabel(dialog.items[0]) }) : t('catalogue.deleteConfirmPhotosMany', { count: dialog.items.length }))
            : (dialog.items.length === 1 ? t('catalogue.deleteConfirmOne', { name: itemLabel(dialog.items[0]) }) : t('catalogue.deleteConfirmMany', { count: dialog.items.length }))}
          onConfirm={() => { remove(dialog.items); setDialog(null) }}
          onCancel={() => setDialog(null)}
        />
      )}
  </>)

  // A phone: the year and the search on one row, the items, and everything
  // else that's done with a whole catalogue behind the ⋯.
  if (isMobile) {
    return (
      <div className="pt-3">
        <h2 className="sr-only">{t('catalogue.catalogue')}</h2>
        {isLoading ? <LoadingState /> : isError ? <ErrorState what={t('catalogue.errorWhat')} onRetry={onRetry} /> : !items.length ? (
          <div className="pt-4 text-sm text-slate-500 dark:text-slate-400">
            <p className="text-base font-medium text-navy-900 dark:text-slate-50">{t('catalogue.noItemsYet')}</p>
            <p>{t('catalogue.emptyHint')}</p>
            <button type="button" data-kbd="new" className="btn-primary mt-4 w-full justify-center" onClick={() => setDialog({ kind: 'add' })}>{t('catalogue.addItem')}</button>
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn-secondary flex-1 justify-center" onClick={() => setDialog({ kind: 'copy' })}>{t('catalogue.copyFromClient')}</button>
              <button type="button" className="btn-secondary flex-1 justify-center" onClick={() => setDialog({ kind: 'import' })}>{t('catalogue.importButton')}</button>
            </div>
          </div>
        ) : (<>
          <div className="mb-1 flex items-center gap-1">
            <div className="relative min-w-[6rem] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
              <input ref={searchRef} data-kbd="search" className="field !pl-9 !pr-3" placeholder={t('catalogue.searchItems')} aria-label={t('catalogue.searchItems')} value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            <PhoneSelect label={t('catalogue.pricesFor')} value={String(year)} options={years.map(y => ({ value: String(y), label: String(y) }))} onChange={v => setYear(Number(v))} />
            <ActionMenu label={t('common.actions')} className="-mr-2.5">
              <button type="button" className="menu-item" onClick={() => setDialog({ kind: 'add' })}><Plus aria-hidden /> {t('catalogue.addItem')}</button>
              <button type="button" className="menu-item" onClick={() => setDialog({ kind: 'raise', items })}><TrendingUp aria-hidden /> {t('catalogue.raisePrices')}</button>
              <button type="button" className="menu-item" onClick={() => setDialog({ kind: 'copy' })}><Copy aria-hidden /> {t('catalogue.copyFromClient')}</button>
              <button type="button" className="menu-item" onClick={() => onPrint(year)}><Printer aria-hidden /> {t('catalogue.printYearList', { year })}</button>
              <button type="button" className="menu-item" onClick={() => setDialog({ kind: 'import' })}><FileUp aria-hidden /> {t('catalogue.importButton')}</button>
              <button type="button" className="menu-item" onClick={exportExcel}><Download aria-hidden /> Excel</button>
            </ActionMenu>
          </div>
          {missing > 0 && (
            <button type="button" className="text-btn !text-amber-700 dark:!text-amber-400" aria-pressed={onlyMissing} onClick={() => setOnlyMissing(v => !v)}>
              {t(onlyMissing ? 'catalogue.missingPriceFiltered' : 'catalogue.missingPrice', { missing, year })}
            </button>
          )}
          {shown.length ? (
            <PhoneCatalogue groups={groups} year={year} pricesByItem={pricesByItem} sales={sales} soldText={soldText}
              onPrice={setPrice} onOpen={open} onAddSizes={g => setDialog({ kind: 'add', name: g.name, notes: g.items[0].notes })}
              onRaise={list => setDialog({ kind: 'raise', items: list })} onDelete={list => setDialog({ kind: 'delete', items: list })} />
          ) : <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{t('catalogue.nothingMatches')}</p>}
          <button type="button" data-kbd="new" className="text-btn" onClick={() => setDialog({ kind: 'add' })}><Plus size={16} aria-hidden /> {t('catalogue.addItem')}</button>
        </>)}
        {notListed.length > 0 && (
          <div className="mt-4">
            <PhoneFold title={t('catalogue.notListedShort')} summary={notListed.length}>
              {chips}
              <button type="button" className="btn-secondary mt-3 w-full justify-center" disabled={!toAdd.length || save.isPending} onClick={addFromOrders}>{addListed}</button>
            </PhoneFold>
          </div>
        )}
        {dialogs}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* The tab's own heading (screen readers), so the cards' titles below
          don't skip a level under the client's name. */}
      <h2 className="sr-only">{t('catalogue.catalogue')}</h2>
      {/* One card: the toolbar heads the table it works on, rather than a
          card of buttons stacked over a card of rows. */}
      <Card bodyClassName="p-0">
        <div className="p-4 space-y-3 border-b border-slate-100 dark:border-navy-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 dark:text-slate-500" aria-hidden />
            <input ref={searchRef} data-kbd="search" aria-keyshortcuts="/" className="field pl-9" placeholder={t('catalogue.searchPlaceholder')} aria-label={t('catalogue.searchPlaceholder')} value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            {t('catalogue.pricesFor')}
            <select className="field !w-auto !py-1.5" value={year} onChange={e => setYear(Number(e.target.value))}>
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          {/* A phone gets Add across the card and the rest two by two,
              instead of five buttons wrapping into ragged rows. */}
          <div className="w-full grid grid-cols-2 gap-2 sm:w-auto sm:ml-auto sm:flex sm:flex-wrap [&>button]:justify-center">
            <button className="btn-primary btn-sm col-span-2 inline-flex items-center gap-1.5" onClick={() => setDialog({ kind: 'add' })} data-kbd="new" aria-keyshortcuts="n" title={t('shortcuts.withKey', { action: t('catalogue.addItem'), key: 'N' })}>
              <Plus size={14} /> {t('catalogue.addItem')}
            </button>
            <button className="btn-secondary btn-sm inline-flex items-center gap-1.5" disabled={!items.length}
              onClick={() => setDialog({ kind: 'raise', items: pickedItems.length ? pickedItems : items })}>
              <TrendingUp size={14} /> {pickedItems.length ? t('catalogue.raisePricesCount', { count: pickedItems.length }) : t('catalogue.raisePrices')}
            </button>
            <button className="btn-secondary btn-sm inline-flex items-center gap-1.5" onClick={() => setDialog({ kind: 'copy' })}>
              <Copy size={14} /> {t('catalogue.copyFromClient')}
            </button>
            <button className="btn-secondary btn-sm inline-flex items-center gap-1.5" onClick={() => setDialog({ kind: 'import' })}>
              <FileUp size={14} /> {t('catalogue.importButton')}
            </button>
            <button className="btn-secondary btn-sm inline-flex items-center gap-1.5" disabled={!items.length} onClick={exportExcel}>
              <Download size={14} /> Excel
            </button>
          </div>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{t('catalogue.itemsInNames', { items: items.length, names: groupCatalogue(items).length })}</span>
            <span className="text-slate-300 dark:text-navy-700">·</span>
            {missing ? (
              <button onClick={() => setOnlyMissing(v => !v)}
                className={`badge ${onlyMissing ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:hover:bg-amber-500/20'}`}>
                {t(onlyMissing ? 'catalogue.missingPriceFiltered' : 'catalogue.missingPrice', { missing, year })}
              </button>
            ) : <span className="badge-green">{t('catalogue.allPriced', { year })}</span>}
            <button className="tap ml-auto font-medium text-navy-600 hover:underline dark:text-navy-200" onClick={() => onPrint(year)}>{t('catalogue.printYearList', { year })}</button>
          </div>
        )}
        </div>
        {isLoading ? <LoadingState /> : isError ? <ErrorState what={t('catalogue.errorWhat')} onRetry={onRetry} /> : !items.length ? (
          <div className="py-14 text-center">
            <Package className="w-9 h-9 text-slate-200 mx-auto mb-3 dark:text-navy-800" />
            <p className="font-medium text-slate-600 text-sm dark:text-slate-300">{t('catalogue.noItemsYet')}</p>
            <p className="text-xs text-slate-500 mt-1 mb-4 dark:text-slate-400">
              {t('catalogue.emptyHint')}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn-primary btn-sm" onClick={() => setDialog({ kind: 'add' })}>{t('catalogue.addItem')}</button>
              <button className="btn-secondary btn-sm" onClick={() => setDialog({ kind: 'copy' })}>{t('catalogue.copyFromClient')}</button>
              <button className="btn-secondary btn-sm" onClick={() => setDialog({ kind: 'import' })}>{t('catalogue.importButton')}</button>
            </div>
          </div>
        ) : !shown.length ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{t('catalogue.nothingMatches')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm md:min-w-[720px]">
              <thead>
                <tr className="text-xs text-slate-500 border-b border-slate-100 dark:text-slate-400 dark:border-navy-800">
                  <th className="w-10 px-3 py-2.5">
                    <input type="checkbox" aria-label={t('catalogue.selectAllShown')} checked={shown.every(i => selected.has(i.id))}
                      onChange={() => toggle(shown.map(i => i.id))} />
                  </th>
                  <th className="text-left font-medium px-2 py-2.5 whitespace-nowrap">{t('catalogue.itemSize')}</th>
                  <th className="hidden md:table-cell text-right font-medium px-2 py-2.5 w-32">{prevYear}</th>
                  <th className="text-right font-medium px-2 py-2.5 w-36 text-navy-900 dark:text-slate-100">{year}</th>
                  <th className="hidden sm:table-cell text-right font-medium px-2 py-2.5 w-20">{t('catalogue.change')}</th>
                  <th className="hidden md:table-cell text-left font-medium px-4 py-2.5">{t('catalogue.ordered')}</th>
                  <th className="w-10"><span className="sr-only">{t('common.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {groups.map(g => {
                  const ids = g.items.map(i => i.id)
                  const groupSales = g.items.flatMap(i => sales.get(itemKey(i.item_name, i.size)) ?? [])
                  const withPhoto = g.items.find(i => i.photo_path) ?? g.items[0]
                  return [
                    <tr key={`g-${g.name}`} className="bg-slate-50/70 border-t border-slate-100 dark:bg-white/[0.03] dark:border-navy-800">
                      <td className="px-3 py-2">
                        <input type="checkbox" aria-label={t('catalogue.selectAllSizesOf', { name: g.name })} checked={ids.every(id => selected.has(id))} onChange={() => toggle(ids)} />
                      </td>
                      <td className="px-2 py-2" colSpan={4}>
                        <div className="flex items-center gap-3">
                          <Thumb item={withPhoto} onOpen={() => open(withPhoto)} />
                          <div className="min-w-0">
                            <button onClick={() => open(g.items[0])} className="font-semibold text-navy-900 hover:underline text-left dark:text-slate-100">{g.name}</button>
                            {g.items[0].notes && <p className="text-xs text-slate-500 truncate max-w-md dark:text-slate-400">{g.items[0].notes}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell px-4 py-2 text-xs text-slate-500 dark:text-slate-400">{soldText(groupSales)}</td>
                      <td className="pr-3">
                        <button className="btn-ghost !p-1.5" title={t('catalogue.addSizes')} aria-label={`${t('catalogue.addSizes')}: ${g.name}`} onClick={() => setDialog({ kind: 'add', name: g.name, notes: g.items[0].notes })}>
                          <Plus size={14} />
                        </button>
                      </td>
                    </tr>,
                    ...g.items.map(item => {
                      const now = priceIn(pricesByItem[item.id], year)
                      const before = priceBefore(pricesByItem[item.id], year)
                      const pct = now && before ? pctChange(before.price, now.price) : null
                      const itemSales = sales.get(itemKey(item.item_name, item.size))
                      const last = itemSales?.[0]
                      return (
                        <tr key={item.id} className={`group border-t border-slate-50 dark:border-navy-800/60 ${selected.has(item.id) ? 'bg-navy-50/40 dark:bg-navy-800/40' : 'hover:bg-slate-50/50 dark:hover:bg-white/5'}`}>
                          <td className="px-3 py-1">
                            <input type="checkbox" aria-label={t('catalogue.selectItem', { name: itemLabel(item) })} checked={selected.has(item.id)} onChange={() => toggle([item.id])} />
                          </td>
                          <td className="px-2 py-1 pl-4 md:pl-14">
                            <button onClick={() => open(item)} className="text-left whitespace-nowrap text-slate-700 hover:text-navy-700 hover:underline dark:text-slate-300">
                              {item.size || <span className="text-slate-500 dark:text-slate-400">{t('catalogue.oneSize')}</span>}
                            </button>
                          </td>
                          <td className="hidden md:table-cell px-2 py-1 text-right font-mono text-slate-500 dark:text-slate-400">
                            {before ? <>{formatRp(before.price)}{before.year !== prevYear && <span className="text-[11px] ml-1">({before.year})</span>}</> : '—'}
                          </td>
                          <td className="px-1 py-0.5 text-right font-mono whitespace-nowrap">
                            <EditableCell type="number" value={now?.price ?? null} placeholder={t('catalogue.setPrice')}
                              format={v => <span className="font-semibold text-navy-900 dark:text-slate-100">{formatRp(Number(v))}</span>}
                              onSave={v => setPrice(item, Number(v))} />
                          </td>
                          <td className={`hidden sm:table-cell px-2 py-1 text-right text-xs ${pct == null ? 'text-slate-300 dark:text-navy-700' : pct > 0 ? 'text-green-700 dark:text-green-400' : pct < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                            {pct == null ? '' : pct === 0 ? t('catalogue.same') : `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                          </td>
                          <td className="hidden md:table-cell px-4 py-1 text-xs text-slate-500 dark:text-slate-400">
                            {last ? (
                              <>
                                {soldText(itemSales)}
                                <span className="text-slate-500 dark:text-slate-400">{t('catalogue.lastAt', { date: formatDateShort(last.date) })}</span>
                                <span className={`font-mono ${now && last.price !== now.price && new Date(last.date).getFullYear() === year ? 'text-amber-700 dark:text-amber-400' : ''}`}
                                  title={now && last.price !== now.price ? t('catalogue.cataloguePriceIs', { year, amount: formatRp(now.price) }) : undefined}>
                                  {formatRp(last.price)}
                                </span>
                              </>
                            ) : <span className="text-slate-500 dark:text-slate-400">{t('catalogue.notOrderedYet')}</span>}
                          </td>
                          <td className="pr-3">
                            {/* opacity-60 not opacity-0: a hover-only reveal has no
                               touch equivalent, so this would be invisible (and so
                               undiscoverable) on a phone, where deleting a single row
                               has no other path — the bulk bar below only appears
                               once something is already selected. */}
                            <button className="btn-ghost !p-2 opacity-60 group-hover:opacity-100 focus:opacity-100" title={t('common.delete')} aria-label={`${t('common.delete')} ${itemLabel(item)}`}
                              onClick={() => setDialog({ kind: 'delete', items: [item] })}>
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      )
                    }),
                  ]
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {notListed.length > 0 && (
        <Card title={t('catalogue.notListedTitle', { count: notListed.length })}
          actions={
            <button className="btn-secondary btn-sm" disabled={!toAdd.length || save.isPending} onClick={addFromOrders}>
              {addListed}
            </button>
          }>
          {chips}
        </Card>
      )}

      {selected.size > 0 && (
        <div className="fixed bottom-[calc(var(--bottom-nav-h)+1rem)] left-4 right-4 dock:left-[var(--sidebar-w)] z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-navy-900 text-white rounded-2xl shadow-xl px-4 py-2.5 text-sm">
            <span className="font-medium">{t('catalogue.selectedCount', { count: selected.size })}</span>
            <button className="btn-gold btn-sm" onClick={() => setDialog({ kind: 'raise', items: pickedItems })}>{t('catalogue.raisePrices')}</button>
            <button className="btn-sm btn bg-white/10 hover:bg-white/20" onClick={() => setDialog({ kind: 'delete', items: pickedItems })}>{t('common.delete')}</button>
            <button className="btn-ghost !p-1.5 text-white/70 hover:text-white hover:bg-white/10" title={t('catalogue.clearEsc')} aria-label={t('catalogue.clearEsc')} onClick={() => setSelected(new Set())}>
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {dialogs}
    </div>
  )
}
