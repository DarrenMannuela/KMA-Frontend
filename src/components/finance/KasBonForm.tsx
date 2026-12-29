import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2, Factory, Wrench, Images } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { formatRp } from '@/utils/money'
import { productionHooks, useFinanceBatch, useSupplierCatalogues, supplierDesignHooks } from '@/hooks'
import { useIsDirty, useUnsavedChanges, useAutosaveDraft, loadDraft, clearDraft } from '@/hooks/useUnsavedChanges'
import { useAuth } from '@/contexts/auth'
import { ApiError } from '@/api'
import { SI_UNITS } from '@/utils/Units'
import { todayISODate, localDay, formatDateShort } from '@/utils/MonthUtils'
import { suggestNextKasBonId } from '@/utils/KasBonId'
import { parseDelimited } from '@/utils/tableText'
import { catalogueForSupplier, materialFromText, materialLabel, colorCodeFromText } from '@/data/materialCatalogue'
import type { FinanceBatch, FinanceHeader, Order, Supplier } from '@/types'
import { draftProblem, draftsToBatch, draftTotal, fromProduction, newDraft, supplierWithCategory, type DraftLine, type Kind } from './ledgerModel'
import { guessColumns, readRows } from './columnGuess'
import { priceHistory, priceMoveText } from './priceHistory'
import { MaterialColorPicker } from './MaterialColorPicker'
import { NumberInUseDialog } from './NumberInUseDialog'
import { CategoryPick } from './CategoryPick'
import { KasBonFold } from './KasBonFold'
import { useIsMobile } from '@/hooks/useIsMobile'
import { DesignPickerModal, DesignThumb } from './DesignPicker'
import { designFromText, designLabel, designsFor } from '@/data/designs'
import type { SupplierDesign } from '@/types'
import { onAmountPaste } from '@/utils/NumberFormat'
import { fullOrderId } from '@/utils/orderId'

interface KasBonFormProps {
  kind: Kind
  headers: FinanceHeader[]
  suppliers: Supplier[]
  orders: Order[]
  categories: string[]
  /** Adds lines to this existing Kas Bon instead of starting a new one. */
  headerId?: string
  lines?: DraftLine[]
  defaultSupplierId?: number
  /** Opened from an order's page: the first line is for that order. */
  orderId?: string
  /** Saved, on this Kas Bon. */
  onSaved?: (headerId: string) => void
  onClose: () => void
}

const isBlank = (d: DraftLine) => !d.name.trim() && !d.category.trim() && !d.price.trim()

/** A Kas Bon with all its lines, entered in one go. */
// A phone shows each line's fields under small captions (Jml, Satuan,
// Harga, Pesanan): a filled-in field didn't say what it was. A computer
// has the column headings instead (`dock:contents` drops the wrapper).
const CAPTION = 'dock:hidden block mb-1 text-sm text-slate-600 dark:text-slate-300'

export function KasBonForm({ kind, headers, suppliers, orders, categories, headerId: existingId, lines: initialLines, defaultSupplierId, orderId, onSaved, onClose }: KasBonFormProps) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const existing = existingId ? headers.find(h => h.id === existingId) : undefined
  const defaults = (k: Kind): Partial<DraftLine> => (k === 'production' ? { supplier_id: defaultSupplierId ?? suppliers[0]?.id ?? 0 } : {})
  const [date, setDate] = useState((existing?.date ? localDay(existing.date) : todayISODate()))
  const [id, setId] = useState(existing?.id ?? suggestNextKasBonId(headers))
  const [idTouched, setIdTouched] = useState(!!existing)
  const [description, setDescription] = useState(existing?.description ?? '')
  const [lines, setLines] = useState<DraftLine[]>(() =>
    initialLines?.length ? initialLines.map(l => ({ ...defaults(l.kind), ...l })) : [newDraft(kind, { ...defaults(kind), order_id: orderId ?? '' })])
  const [showErrors, setShowErrors] = useState(false)
  // Save was pressed on a number another Kas Bon already has.
  const [askInUse, setAskInUse] = useState(false)
  const save = useFinanceBatch()
  // SAI's static catalogue plus every database-backed supplier's own.
  const catalogues = useSupplierCatalogues()
  const { data: designs = [] } = supplierDesignHooks.useList()
  // What each Bahan cost the last time, said under its line.
  const { data: bought } = productionHooks.useList()
  const prices = useMemo(
    () => priceHistory(bought.map(fromProduction), id => catalogueForSupplier(suppliers.find(s => s.id === id)?.supplier_name, catalogues)),
    [bought, suppliers, catalogues],
  )
  // The line whose design gallery is open.
  const [designPick, setDesignPick] = useState<{ key: string; designs: SupplierDesign[]; supplierName: string; price: number; selectedId?: number } | null>(null)
  const formRef = useRef<HTMLDivElement>(null)

  // Autosaved locally so a crashed tab or closed browser doesn't take a half-
  // typed Kas Bon with it — only for a brand-new one; adding lines to an
  // existing Kas Bon isn't drafted (there's a real record to just reopen).
  type Draft = { date: string; id: string; description: string; lines: DraftLine[] }
  const { user } = useAuth()
  // Scoped to the signed-in account so a shared browser never offers one
  // account's unsubmitted draft to a different account that signs in later.
  const draftKey = `kasbon.${user?.id ?? 'anon'}.${kind}.new`
  const restoredRef = useRef(false)
  useEffect(() => {
    if (existing || restoredRef.current) return
    restoredRef.current = true
    const draft = loadDraft<Draft>(draftKey)
    if (!draft || (!draft.description.trim() && !draft.lines.some(l => !isBlank(l)))) return
    if (window.confirm(t('kasBon.restoreDraft'))) {
      setDate(draft.date)
      // Someone else may have taken its number since: then the next one.
      const next = suggestNextKasBonId(headers, Number(draft.date.slice(0, 4)) || undefined)
      const taken = headers.some(h => h.id === draft.id)
      setId(taken ? next : draft.id)
      setIdTouched(!taken && draft.id !== next)
      setDescription(draft.description)
      setLines(draft.lines)
    } else {
      clearDraft(draftKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useAutosaveDraft(draftKey, { date, id, description, lines }, !!existing)

  // A suggested number someone else has just used moves on to the next one:
  // it stayed, and this Kas Bon's lines went into theirs.
  useEffect(() => {
    if (existing || idTouched || save.isPending || !headers.some(h => h.id === id)) return
    setId(suggestNextKasBonId(headers, Number(date.slice(0, 4)) || undefined))
  }, [headers, existing, idTouched, save.isPending, id, date])

  const isDirty = useIsDirty({ date, id: idTouched ? id : '', description, lines })
  const { guardClose } = useUnsavedChanges(isDirty, () => clearDraft(draftKey))
  const close = () => guardClose(onClose)

  const supplierIds = useMemo(() => new Set(suppliers.map(s => s.id)), [suppliers])
  const target = headers.find(h => h.id === id.trim())
  const filled = lines.filter(l => !isBlank(l))
  const problems = filled.map(l => draftProblem(l, supplierIds))
  const total = filled.reduce((n, l) => n + draftTotal(l), 0)

  const setLine = (key: string, patch: Partial<DraftLine>) =>
    setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)))
  const addLine = (k: Kind = kind) => setLines(ls => [...ls, newDraft(k, defaults(k))])
  const removeLine = (key: string) => setLines(ls => (ls.length > 1 ? ls.filter(l => l.key !== key) : [newDraft(kind, defaults(kind))]))

  // The date's year picks the ID's "/YY", until the ID is typed by hand.
  const changeDate = (value: string) => {
    setDate(value)
    if (!idTouched && value) setId(suggestNextKasBonId(headers, Number(value.slice(0, 4))))
  }

  const focusLine = (index: number) => {
    requestAnimationFrame(() => {
      formRef.current?.querySelectorAll<HTMLElement>('[data-line-first]')[index]?.focus()
    })
  }

  const onLineKey = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    if (e.metaKey || e.ctrlKey) return // Ctrl+Enter saves
    e.preventDefault()
    if (index === lines.length - 1) addLine(lines[index].kind)
    focusLine(index + 1)
  }

  // A block pasted from Excel fills this line and the ones after it.
  const onLinePaste = (e: React.ClipboardEvent, index: number) => {
    const text = e.clipboardData.getData('text/plain')
    if (!/[\t\n]/.test(text.trim())) return
    e.preventDefault()
    const grid = parseDelimited(text, text.includes('\t') ? '\t' : undefined)
    // What the block doesn't say itself comes from the line it's pasted on:
    // the supplier picked there went back to the first one in the list.
    const line = lines[index]
    const k = line.kind
    const rows = readRows(grid, guessColumns(grid, k, suppliers), suppliers)
    const drafts = rows.map(r => newDraft(k, {
      ...defaults(k), ...(line.supplier_id ? { supplier_id: line.supplier_id } : {}),
      name: r.name, category: r.category || line.category, unit: r.unit,
      qty: r.qty != null ? String(r.qty) : '1', price: r.price != null ? String(r.price) : '',
      ...(r.supplier_id ? { supplier_id: r.supplier_id } : {}),
      order_id: !r.order ? line.order_id : orders.some(o => o.id === r.order) ? r.order : '',
    }))
    if (!drafts.length) return
    setLines(ls => [...ls.slice(0, index), ...drafts, ...ls.slice(index + (isBlank(ls[index]) ? 1 : 0))])
  }

  /** `as`: how the question about a number already in use was answered. */
  const submit = (as?: { addTo: true } | { newId: string }) => {
    setShowErrors(true)
    const headerId = as && 'newId' in as ? as.newId : id.trim().toUpperCase()
    const target = headers.find(h => h.id === headerId)
    // As the other forms do: the cursor goes to the first thing to fix, and
    // each says what's wrong under itself.
    if (!headerId || !date) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(!headerId ? '#kasbon-id' : '#kasbon-date')?.focus())
      return
    }
    if (!filled.length) return focusLine(0)
    const firstProblem = problems.findIndex(Boolean)
    if (firstProblem >= 0) return focusLine(lines.indexOf(filled[firstProblem]))
    const desc = description.trim().toUpperCase() ||
      (filled[0].kind === 'production' ? filled[0].name : filled[0].category).trim().toUpperCase()
    if (target && !existing && !as) { setAskInUse(true); return }
    setAskInUse(false)
    let batch: FinanceBatch
    if (target) {
      batch = { headers: [target] }
      // Only a Kas Bon opened for editing has its date and description changed;
      // typing an existing ID just adds lines to it.
      // Only the one that changed, so someone else's edit to the other stands.
      if (existing && (localDay(target.date) !== date || target.description !== desc)) {
        batch.header_update = [{
          id: target.id,
          ...(localDay(target.date) !== date ? { date } : {}),
          ...(target.description !== desc ? { description: desc } : {}),
        }]
      }
    } else {
      batch = { new_headers: [{ id: headerId, date, description: desc }] }
    }
    save.mutate({
      // "012" is 012/KMA/26 (see fullOrderId); it was refused as an order
      // that doesn't exist.
      batch: draftsToBatch(filled.map(l => ({ ...l, order_id: fullOrderId(l.order_id, orders) })), target?.id ?? headerId, batch),
      label: t('kasBon.savedLinesOn', { count: filled.length, id: target?.id ?? headerId }),
    }, {
      onSuccess: () => { clearDraft(draftKey); onSaved?.(target?.id ?? headerId); onClose() },
      onError: e => {
        // Someone else just took this number: offer the next one.
        if (e instanceof ApiError && e.status === 409) setId(headerId.replace(/^\d+/, n => String(Number(n) + 1).padStart(n.length, '0')))
      },
    })
  }

  const nextId = suggestNextKasBonId(headers, Number(date.slice(0, 4)) || undefined)

  const title = existing ? t('kasBon.addLinesTo', { id: existing.id }) : t('ledger.newKasBon')
  const orderListId = 'kasbon-orders'
  const categoryListId = 'kasbon-categories'

  // Which Kas Bon this is: along the top on a computer, folded on a phone.
  const about = (
    <div className="grid grid-cols-1 sm:grid-cols-[10rem_10rem_1fr] gap-3">
      <label className="block">
        <span className="field-label">{t('kasBon.kasBonId')}<span className="text-red-500 ml-0.5">*</span></span>
        <input
          id="kasbon-id"
          className="field font-mono"
          aria-invalid={showErrors && !id.trim() ? true : undefined}
          aria-describedby={showErrors && !id.trim() ? 'kasbon-id-error' : undefined}
          value={id}
          maxLength={40}
          disabled={!!existing}
          onChange={e => { setId(e.target.value.toUpperCase()); setIdTouched(true) }}
          list="kasbon-ids"
        />
        <datalist id="kasbon-ids">{headers.slice(-200).map(h => <option key={h.id} value={h.id} />)}</datalist>
        {!existing && target && <span className="text-xs text-amber-700 dark:text-amber-400">{t('kasBon.existsWillAdd')}</span>}
        {showErrors && !id.trim() && <span id="kasbon-id-error" className="block mt-1 text-xs font-medium text-red-600 dark:text-red-400">{t('formCheck.required', { field: t('kasBon.kasBonId') })}</span>}
      </label>
      <label className="block">
        <span className="field-label">{t('common.date')}<span className="text-red-500 ml-0.5">*</span></span>
        <input id="kasbon-date" type="date" className="field" value={date} onChange={e => changeDate(e.target.value)}
          aria-invalid={showErrors && !date ? true : undefined}
          aria-describedby={showErrors && !date ? 'kasbon-date-error' : undefined} />
        {showErrors && !date && <span id="kasbon-date-error" className="block mt-1 text-xs font-medium text-red-600 dark:text-red-400">{t('formCheck.required', { field: t('common.date') })}</span>}
      </label>
      <label className="block">
        <span className="field-label">{t('ledger.columns.description')}</span>
        <input
          className="field"
          value={description}
          placeholder={kind === 'production' ? t('kasBon.descriptionPlaceholderProduction') : t('kasBon.descriptionPlaceholderOperation')}
          onChange={e => setDescription(e.target.value.toUpperCase())}
        />
      </label>
    </div>
  )

  return (
    <Modal title={title} onClose={close} size="xl" guard={false}>
      <div
        ref={formRef}
        className="space-y-4"
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() } }}
      >
        {isMobile ? <KasBonFold id={id} date={date} description={description.trim()} open={showErrors && (!id.trim() || !date)}>{about}</KasBonFold> : about}

        {/* The lines: ruled above and below, not a box of their own inside the
            window (a box in a box). -mx-3 lets each line's padding bring its
            fields flush with the ones above while a line's red tint, when it
            has a problem, still has room around its text. */}
        <div className="-mx-3 dock:border-y dock:border-slate-200 dark:dock:border-navy-700">
          {/* The table layout from `dock` up: on a phone held sideways (md wide,
              but short) nine columns squeezed every field to a few letters. */}
          <div className="hidden dock:grid grid-cols-[1.5rem_minmax(0,1.3fr)_minmax(0,1.6fr)_4.5rem_5.5rem_7rem_7rem_minmax(0,1fr)_2rem] gap-2 px-3 py-2 border-b border-slate-100 text-xs font-semibold text-slate-600 dark:border-navy-800 dark:text-slate-300">
            <span />
            <span>{t('kasBon.supplierCategory')}</span>
            <span>{t('kasBon.bahanItem')}</span>
            <span className="text-right">{t('ledger.columns.qty')}</span>
            <span>{t('ledger.columns.unit')}</span>
            <span className="text-right">{t('ledger.columns.price')}</span>
            <span className="text-right">{t('ledger.columns.total')}</span>
            <span>{t('ledger.columns.order')}</span>
            <span />
          </div>
          {/* Own scroll on a computer; on a phone the sheet itself scrolls (45vh
              of a sideways phone was room for about one line). */}
          <div className="space-y-4 dock:max-h-[45vh] dock:space-y-0 dock:divide-y dock:divide-slate-100 dock:overflow-y-auto dark:dock:divide-navy-800">
            {lines.map((l, i) => {
              const problem = showErrors && !isBlank(l) ? draftProblem(l, supplierIds) : null
              const keys = { onKeyDown: (e: React.KeyboardEvent) => onLineKey(e, i), onPaste: (e: React.ClipboardEvent) => onLinePaste(e, i) }
              const prod = l.kind === 'production'
              const supplierName = prod ? suppliers.find(s => s.id === l.supplier_id)?.supplier_name : undefined
              const catalogue = prod ? catalogueForSupplier(supplierName, catalogues) : undefined
              const catMatch = catalogue ? materialFromText(catalogue, l.name) : undefined
              const catCode = catalogue && catMatch ? colorCodeFromText(catMatch, l.name) : undefined
              const catColors = catalogue && catMatch ? catalogue.colorsFor(catMatch) : []
              // A bordir/sablon supplier's designs, when it has some.
              const lineDesigns = prod ? designsFor(designs, l.supplier_id) : []
              const design = lineDesigns.length ? designFromText(lineDesigns, l.supplier_id, l.name) : undefined
              // A price far from the supplier's own for this material or
              // design (a zero too many or too few): said under the line; it
              // can still be saved.
              const listPrice = catMatch?.price ?? design?.price ?? null
              const linePrice = Number(l.price) || 0
              const priceFarOff = !!listPrice && listPrice > 0 && linePrice > 0 && (linePrice >= listPrice * 5 || linePrice * 5 <= listPrice)
              const last = prod && l.name.trim() ? prices.last(l.supplier_id, l.name, l.unit, date) : undefined
              return (
                <div key={l.key} className={`px-3 py-2 ${problem ? 'bg-red-50/50 dark:bg-red-500/10' : ''}`}>
                  {/* Phones: each line is a block of unlabelled fields, so it gets a
                      heading saying which line and what kind, with its delete. */}
                  {(lines.length > 1 || l.kind !== kind) && <div className="dock:hidden flex items-center gap-1.5 mb-1 text-base font-semibold text-navy-900 dark:text-white">
                    <span>{t('qFinance.ledger.lineN', { n: i + 1 })} · {prod ? 'Bahan' : t('common.operations')}</span>
                    <button type="button" onClick={() => removeLine(l.key)} className="ml-auto w-11 h-11 -my-2 -mr-2 flex items-center justify-center rounded-md text-slate-500 hover:text-red-600 dark:hover:text-red-400 dark:text-slate-400" title={t('kasBon.removeLine')} aria-label={t('kasBon.removeLine')}>
                      <Trash2 size={15} />
                    </button>
                  </div>}
                  <div className="grid grid-cols-2 dock:grid-cols-[1.5rem_minmax(0,1.3fr)_minmax(0,1.6fr)_4.5rem_5.5rem_7rem_7rem_minmax(0,1fr)_2rem] gap-2 items-center">
                    <span className="hidden dock:flex text-slate-400 dark:text-slate-500" title={prod ? t('kasBon.productionLine') : t('kasBon.operationCost')}>
                      {prod ? <Factory size={14} /> : <Wrench size={14} />}
                    </span>
                    {/* Phones: every field captioned, as Jml, Harga and the rest
                        are (Pemasok / Kategori and the name were placeholders only). */}
                    {!prod && isMobile ? (
                      <div className="col-span-2">
                        <span className={CAPTION}>{t('ledger.columns.category')}</span>
                        <CategoryPick first value={l.category} onChange={category => setLine(l.key, { category })} />
                      </div>
                    ) : <label className="block col-span-2 dock:contents">
                    <span className={CAPTION}>{prod ? t('ledger.columns.supplier') : t('ledger.columns.category')}</span>
                    {prod ? (
                      <select
                        data-line-first
                        className="field w-full dock:col-span-1 !py-1.5"
                        aria-label={t('ledger.columns.supplier')}
                        // The column cuts a long name ("PT. TEKSTIL NUS"): the
                        // whole of it shows on hover, as on the other fields here.
                        title={supplierName}
                        value={l.supplier_id || ''}
                        onChange={e => setLine(l.key, { supplier_id: Number(e.target.value) })}
                        {...keys}
                      >
                        <option value="">{t('ledger.supplierPlaceholder')}</option>
                        {suppliers.map(s => <option key={s.id} value={s.id}>{supplierWithCategory(s)}</option>)}
                      </select>
                    ) : (
                      <input
                        data-line-first
                        className="field w-full dock:col-span-1 !py-1.5"
                        aria-label={t('ledger.columns.category')}
                        placeholder={t('kasBon.categoryPlaceholder')}
                        list={categoryListId}
                        title={l.category || undefined}
                        value={l.category}
                        onChange={e => setLine(l.key, { category: e.target.value.toUpperCase() })}
                        {...keys}
                      />
                    )}
                    </label>}
                    <label className="block col-span-2 dock:contents">
                    <span className={CAPTION}>{prod ? t('ledger.columns.bahan') : t('ledger.columns.item')}</span>
                    <input
                      className="field w-full dock:col-span-1 !py-1.5"
                      aria-label={prod ? t('ledger.columns.bahan') : t('ledger.columns.item')}
                      placeholder={catalogue ? t('kasBon.namePlaceholderCatalogue') : prod ? t('kasBon.namePlaceholderProduction') : t('kasBon.namePlaceholderOperation')}
                      value={l.name}
                      title={l.name || undefined}
                      list={catalogue ? `material-catalogue-${catalogue.id}` : lineDesigns.length ? `designs-${l.supplier_id}` : undefined}
                      onChange={e => {
                        const name = e.target.value.toUpperCase()
                        // A design typed or chosen from the suggestions: by the piece, at its price.
                        const pickedDesign = !catalogue && lineDesigns.length ? designFromText(lineDesigns, l.supplier_id, name) : undefined
                        if (pickedDesign) return setLine(l.key, { name, unit: 'pcs', ...(pickedDesign.price && !l.price ? { price: String(pickedDesign.price) } : {}) })
                        const picked = catalogue ? materialFromText(catalogue, name) : undefined
                        // A database-backed material carries the supplier's
                        // current price; fill it in like the name/unit, but
                        // only onto a still-empty price so picking a
                        // catalogue match never overwrites a price someone
                        // already typed for this line.
                        const price = picked?.price != null && !l.price ? String(picked.price) : undefined
                        setLine(l.key, picked ? { name, unit: 'yard', ...(price ? { price } : {}) } : { name })
                      }}
                      {...keys}
                    />
                    </label>
                    {prod ? (
                      <>
                        <label className="block dock:contents">
                        <span className={CAPTION}>{t('ledger.columns.qty')}</span>
                        <input
                          className="field !py-1.5 dock:text-right"
                          inputMode="decimal"
                          aria-label={t('ledger.columns.qty')}
                          placeholder={t('ledger.columns.qty')}
                          value={l.qty}
                          maxLength={10}
                          onChange={e => setLine(l.key, { qty: e.target.value.replace(/[^\d.,]/g, '') })}
                          {...keys}
                        />
                        </label>
                        <label className="block dock:contents">
                        <span className={CAPTION}>{t('ledger.columns.unit')}</span>
                        <select className="field !py-1.5" aria-label={t('ledger.columns.unit')} value={l.unit} onChange={e => setLine(l.key, { unit: e.target.value })} {...keys}>
                          {[...new Set([...SI_UNITS, l.unit])].map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                        </label>
                      </>
                    ) : (
                      <span className="hidden dock:block dock:col-span-2" />
                    )}
                    <label className={`block dock:contents ${prod ? '' : 'col-span-2'}`}>
                    <span className={CAPTION}>{t('ledger.columns.price')}</span>
                    <input
                      className="field !py-1.5 dock:text-right font-mono"
                      inputMode="numeric"
                      aria-label={t('ledger.columns.price')}
                      placeholder={t('ledger.columns.price')}
                      value={l.price ? Number(l.price).toLocaleString('id-ID') : ''}
                      onChange={e => setLine(l.key, { price: e.target.value.replace(/\D/g, '').slice(0, 12) })}
                      {...keys}
                      // Rows pasted from Excel fill several lines; a single
                      // amount like "1.500.000,50" keeps its rupiah only.
                      onPaste={e => {
                        keys.onPaste(e)
                        if (!e.defaultPrevented) onAmountPaste(d => setLine(l.key, { price: d.slice(0, 12) }))(e)
                      }}
                    />
                    </label>
                    {/* A cost has no amount to multiply: its total is its price. */}
                    <div className={`text-right dock:contents ${prod ? '' : 'hidden'}`}>
                    <span className={`${CAPTION} text-right`} aria-hidden>{t('ledger.columns.total')}</span>
                    <span className="block text-right font-mono text-sm text-slate-700 tabular-nums dark:text-slate-300" aria-label={t('ledger.columns.total')}>{formatRp(draftTotal(l))}</span>
                    </div>
                    <label className="block col-span-2 dock:contents">
                    <span className={CAPTION}>{t('ledger.columns.order')}</span>
                    <input
                      className="field col-span-2 dock:col-span-1 !py-1.5 min-h-[2.125rem] font-mono text-xs"
                      placeholder={t('ledger.columns.order')}
                      aria-label={t('ledger.orderOptional')}
                      list={orderListId}
                      title={l.order_id ? [l.order_id, orders.find(o => o.id === l.order_id)?.company].filter(Boolean).join(' · ') : undefined}
                      value={l.order_id}
                      onChange={e => setLine(l.key, { order_id: e.target.value.toUpperCase() })}
                      onBlur={() => { const full = fullOrderId(l.order_id, orders); if (full !== l.order_id) setLine(l.key, { order_id: full }) }}
                      {...keys}
                    />
                    </label>
                    <button type="button" onClick={() => removeLine(l.key)} className="hidden dock:block justify-self-end p-2 -m-1 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 dark:text-slate-500" title={t('kasBon.removeLine')} aria-label={t('kasBon.removeLine')}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {problem && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{problem}</p>}
                  {!problem && priceFarOff && (
                    <p role="status" className="mt-1 text-xs text-amber-700 dark:text-amber-400">{t('kasBon.farFromListPrice', { price: formatRp(listPrice!) })}</p>
                  )}
                  {!priceFarOff && last && !linePrice && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {t('kasBon.lastPrice', { price: `${formatRp(last.price)}/${last.unit}`, date: formatDateShort(last.date), id: last.header_id })}{' '}
                      <button type="button" className="tap font-medium text-navy-700 underline underline-offset-2 hover:text-navy-900 dark:text-slate-200 dark:hover:text-white" onClick={() => setLine(l.key, { price: String(last.price), unit: last.unit })}>{t('kasBon.useLastPrice')}</button>
                    </p>
                  )}
                  {!priceFarOff && last && last.unit === l.unit && linePrice > 0 && linePrice !== last.price && (
                    <p role="status" className={`mt-1 text-xs ${linePrice > last.price ? 'text-amber-700 dark:text-amber-400' : 'text-green-700 dark:text-green-400'}`}>{priceMoveText(linePrice, last, t)}</p>
                  )}
                  {!problem && lineDesigns.length > 0 && !catMatch && (
                    <button type="button"
                      onClick={() => setDesignPick({ key: l.key, designs: lineDesigns, supplierName: supplierName ?? '', price: Number(l.price) || 0, selectedId: design?.id })}
                      className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1 text-xs text-navy-700 hover:bg-slate-50 dark:border-navy-700 dark:text-slate-200 dark:hover:bg-white/5">
                      {design ? <DesignThumb design={design} className="w-6 h-6 rounded" /> : <Images size={13} aria-hidden />}
                      {design ? t('designs.changeDesign') : t('designs.pickDesign', { count: lineDesigns.length })}
                    </button>
                  )}
                  {!problem && catalogue && catMatch && (
                    <>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {catMatch.composition}
                        {catMatch.widthCm != null && catMatch.rollYards != null && <> {t('ledger.rollInfo', { width: catMatch.widthCm, yards: catMatch.rollYards })}</>}
                      </p>
                      {catColors.length > 0 ? (
                        <MaterialColorPicker
                          material={catMatch}
                          colors={catColors}
                          selectedCode={catCode}
                          onPick={code => setLine(l.key, {
                            name: `${materialLabel(catMatch)} - ${code}`, unit: 'yard',
                            ...(catMatch.price != null && !l.price ? { price: String(catMatch.price) } : {}),
                          })}
                        />
                      ) : (
                        // Not every catalogue entry has recorded colour
                        // codes yet (e.g. SAI's "Basic" and "Blue Jeans
                        // Series") — say so, rather than silently showing
                        // nothing where the picker usually sits, which
                        // reads as broken instead of "no data yet".
                        <p className="mt-1 text-xs text-slate-500 italic dark:text-slate-400">{t('ledger.noColourList')}</p>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-3 dock:py-2 dock:border-t dock:border-slate-100 dark:dock:border-navy-800">
            <button type="button" onClick={() => { addLine(kind); focusLine(lines.length) }} className="btn-ghost btn-sm">
              <Plus size={13} /> {kind === 'production' ? t('kasBon.addBahan') : t('kasBon.addCost')}
            </button>
            <button type="button" onClick={() => { addLine(kind === 'production' ? 'operation' : 'production'); focusLine(lines.length) }} className="btn-ghost btn-sm">
              <Plus size={13} /> {kind === 'production' ? t('kasBon.addOperationCost') : t('kasBon.addBahanLine')}
            </button>
            <span className="hidden dock:inline ml-auto text-sm text-slate-500 dark:text-slate-400">
              {t('ledger.lineCount', { count: filled.length })} · <span className="font-mono font-semibold text-navy-900 dark:text-slate-50">{formatRp(total)}</span>
            </span>
          </div>
        </div>
        <datalist id={orderListId}>
          {orders.filter(o => !o.cancelled_at).slice(-300).reverse().map(o => <option key={o.id} value={o.id}>{o.company ?? ''}</option>)}
        </datalist>
        <datalist id={categoryListId}>{categories.map(c => <option key={c} value={c} />)}</datalist>
        {/* One per registered supplier catalogue — only lines whose supplier
            matches that catalogue actually attach to it (see `catalogue`
            above), so an unmatched one is simply inert. */}
        {/* One per supplier with designs, for the Bahan suggestions. */}
        {[...new Set(designs.map(d => d.supplier_id))].map(sid => (
          <datalist key={`d${sid}`} id={`designs-${sid}`}>
            {designsFor(designs, sid).map(d => <option key={d.id} value={designLabel(d)} />)}
          </datalist>
        ))}
        {designPick && (
          <DesignPickerModal
            supplierName={designPick.supplierName}
            designs={designPick.designs}
            currentPrice={designPick.price}
            selectedId={designPick.selectedId}
            onPick={(d, usePrice) => {
              setLine(designPick.key, { name: designLabel(d), unit: 'pcs', ...(usePrice && d.price ? { price: String(d.price) } : {}) })
              setDesignPick(null)
            }}
            onClose={() => setDesignPick(null)}
          />
        )}
        {catalogues.map(c => (
          <datalist key={c.id} id={`material-catalogue-${c.id}`}>
            {c.materials.map(m => <option key={materialLabel(m)} value={materialLabel(m)} />)}
          </datalist>
        ))}

        {askInUse && target && (
          <NumberInUseDialog doc="Kas Bon" taken={target} nextId={nextId} onClose={() => setAskInUse(false)}
            onUseNext={() => { setId(nextId); submit({ newId: nextId }) }} onAddTo={() => submit({ addTo: true })} />
        )}

        {/* Keyboard tips: nothing to act on from a phone. */}
        <p className="hidden dock:block text-xs text-slate-500 dark:text-slate-400">
          {t('kasBon.hint')}
        </p>
        {showErrors && !filled.length && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{t('kasBon.addAtLeastOne')}</p>}
        <div className="form-actions flex gap-2 pt-1">
          <button type="button" className="btn-primary" onClick={() => submit()} disabled={save.isPending}>
            {save.isPending ? t('common.saving') : isMobile && total > 0 ? t('kasBon.saveTotal', { amount: formatRp(total) }) : t('kasBon.saveLines', { count: filled.length, n: filled.length || '' })}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>{t('common.cancel')}</button>
        </div>
      </div>
    </Modal>
  )
}

