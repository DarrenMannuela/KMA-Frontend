import { ErrorState } from './Page'
import { Fragment, useDeferredValue, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Kbd } from '@/components/shortcuts/Kbd'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2, Search, MoreVertical, X, ArrowUp, ArrowDown, ChevronsUpDown, ChevronRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog, EditableCell, EmptyState, TableSkeleton } from '@/components/ui'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useCreateOnArrival } from '@/hooks/useCreateOnArrival'
import { undoLastDelete } from '@/hooks/crud'
import { isTyping } from '@/utils/isTyping'
import { useRovingCells } from '@/hooks/useRovingCells'
import { useDialog } from '@/hooks/useDialog'

const PAGE_ROWS = 100
import { ScrollX } from './ScrollX'

// CrudPage's wideOnly → the class that hides the column below that width.
const WIDE_CLASS: Record<string, string> = { true: 'wide-only', '2xl': 'xxl-only', xl: 'xl-only', lg: 'lg-only' }

interface Column<T> {
  header: string
  key: keyof T | string
  render?: (row: T) => React.ReactNode
  /** Mobile cards only: use this column as the card's title instead of the first
   *  column (when the first is a bare id). Set on one column at most. */
  primary?: boolean
  /** Mobile cards only: tucked behind a "Show more" toggle instead of
   *  printed on every card by default. A 6-7 column table (common here)
   *  becomes 6-7 label:value lines per card on a phone — fine for the
   *  desktop table, a lot to scroll past on mobile. Mark the columns that
   *  aren't needed for an at-a-glance read of the row; leave the rest
   *  (including columns with neither flag) visible as before. */
  secondary?: boolean
  /** Mobile cards only: left out of the desktop table (whose other cells
   *  already carry it), so a wide table fits the screen. */
  mobileOnly?: boolean
  /** Desktop table: shown only on a wide screen — `true` from 1360px up,
   *  `'2xl'` from 1536px up, `'xl'` from 1280px up, `'lg'` from 1024px up; below that its room goes
   *  to the columns that matter, so the table fits a smaller laptop or a
   *  tablet without scrolling sideways. An `'lg'` column's value can stay on
   *  an upright tablet as a line in a neighbouring cell, in an element with
   *  the `tablet-only` class, an `'xl'` or `'2xl'` one's in `until-xl` /
   *  `until-2xl` (globals.css). Fine in a table with in-cell
   *  editing: the arrow keys step over a hidden column. */
  wideOnly?: boolean | '2xl' | 'xl' | 'lg'
  /** Desktop table: heading and values on the right, for numbers (amounts,
   *  quantities), so their digits line up down the column. Not for a
   *  column with `edit`. */
  align?: 'right'
  /** Where the column goes on a phone's card: `title` (bold, first line),
   *  `meta` (the muted line under it, joined with ·), `amount` (right, in
   *  mono), `badge` (right, under the amount), `sheet` (only in the ⋯
   *  sheet's details) or `hide`. Unset: the title column is the title,
   *  `secondary` columns go in the sheet, the rest on the meta line. */
  card?: 'title' | 'meta' | 'amount' | 'badge' | 'sheet' | 'hide'
  /** What the card shows for this column, if not its usual render (e.g.
   *  "× 20" for a bare quantity). */
  cardRender?: (row: T) => React.ReactNode
  /** Desktop table only: click the cell (or arrow onto it and type) to edit
   *  in place, like the finance Ledger, instead of needing the Add/Edit
   *  modal for this field. Needs `onCellEdit` on CrudPage itself — a column
   *  with `edit` set but no `onCellEdit` passed just renders normally. */
  /** Desktop table: what the column sorts by when its header is clicked.
   *  Unset: the row's own `key` value, when that's text or a number (a
   *  column made up from other data — an order's total — needs one here to
   *  be sortable). `false`: never sortable. */
  sortValue?: ((row: T) => string | number | null | undefined) | false
  edit?: {
    type?: 'text' | 'number' | 'select' | 'date'
    options?: { value: string | number; label: string }[]
    uppercase?: boolean
    suggestions?: string[]
    /** The value shown/edited, if not simply row[key] (e.g. an ISO date
     *  string trimmed to the yyyy-mm-dd a date input needs). */
    value?: (row: T) => string | number | null
  }
}

interface CrudPageProps<T extends { id: string | number }> {
  title: string
  icon: LucideIcon
  data: T[] | undefined
  isLoading: boolean
  // A failed fetch shows an error with Retry, not the empty state.
  isError?: boolean
  onRetry?: () => void
  columns: Column<T>[]
  formTitle: (editing: T | null) => string
  renderForm: (editing: T | null, onClose: () => void) => React.ReactNode
  /** How wide the form's dialog is (a quotation's lines need the room). */
  formSize?: 'md' | 'lg' | 'xl'
  /** False for a row that can't be changed any more: it has no Edit. */
  canEdit?: (row: T) => boolean
  onDelete: (id: string | number) => void
  deleteMessage?: (row: T) => string
  searchKeys?: (keyof T)[]
  /** More the search looks through than the row's own fields (an order's
   *  item names). */
  searchText?: (row: T) => string
  /** What a row holds (an order's items), reachable without leaving the
   *  list: a line saying it in a few words under one of its cells, or at the
   *  foot of its phone card, that opens the rest under the row. */
  contents?: {
    /** The table column whose cell the line sits under. */
    column: string
    /** The line, or null for a row with nothing in it (it gets none). While
     *  searching it can lead with what matched. */
    line: (row: T, query: string) => React.ReactNode
    /** Names the opened part for a screen reader ("Isi pesanan 015/KMA/26"). */
    label: (row: T) => string
    render: (row: T) => React.ReactNode
  }
  rowActions?: (row: T) => React.ReactNode
  /** The row's own page. On phones the whole card opens it, instead of only
   *  a small icon; the desktop table keeps its cells for inline editing. */
  rowHref?: (row: T) => string
  /** Deleting here can be undone (the backend keeps what was removed): the
   *  confirm says so, the toast carries Undo, and Ctrl+Z puts back the most
   *  recent one. */
  undoDeletes?: boolean
  // Replaces the built-in edit modal (e.g. Invoices edit on their own page).
  onEditClick?: (row: T) => void
  // Same, for Add New.
  // Extra controls next to the search box (e.g. Invoices' Paid/Unpaid toggle).
  onAddClick?: () => void
  /** Inside another page (a client's contacts tab): no page padding of its own. */
  embedded?: boolean
  /** Said under the search while there is one: e.g. Invoices' matches that
   *  its Paid/Unpaid filter hides, with the tap that shows them. When the
   *  search finds nothing here it is the empty state's message instead of
   *  "try another search", which would send staff the wrong way. */
  searchHint?: (query: string) => { text: string; action: string; onAction: () => void } | null
  filterBar?: React.ReactNode
  /** A row of its own between the toolbar and the list (Orders' stages). */
  subBar?: React.ReactNode
  /** Drawn in place of the table or cards, from the rows the search leaves
   *  (Orders' board). Loading, errors and empty states stay this page's. */
  view?: (rows: T[]) => React.ReactNode
  /** Set while the page's own filter hides every row: said instead of
   *  "nothing here yet", with the way back to all of them. */
  emptyFilter?: { title: string; action: string; onAction: () => void } | null
  /** Commits an inline edit from a column's `edit` config (see Column.edit)
   *  — e.g. `(row, key, value) => update.mutate({ id: row.id, body: { [key]: value } })`.
   *  Omit to keep every column read-only regardless of their `edit` config. */
  onCellEdit?: (row: T, key: string, value: unknown) => void
}

export function CrudPage<T extends { id: string | number }>({
  title, icon: Icon, data = [], isLoading, isError = false, onRetry, embedded = false,
  columns, formTitle, renderForm, formSize = 'md', canEdit = () => true, onDelete,
  deleteMessage, searchKeys = [], searchText, contents, rowActions, rowHref, undoDeletes = false, onEditClick, onAddClick, filterBar, subBar, view, emptyFilter = null, onCellEdit, searchHint,
}: CrudPageProps<T>) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<T | null>(null)
  const [confirmRow, setConfirmRow] = useState<T | null>(null)
  // Phones: the row whose ⋯ sheet (details and actions) is open.
  const [sheetRow, setSheetRow] = useState<T | null>(null)
  // A row that leaves the list (marked paid under "Unpaid", say) closes its
  // sheet: the sheet kept showing the row as it was, "Belum Lunas" after
  // "Ditandai lunas".
  useEffect(() => {
    if (sheetRow && !data.some(r => r.id === sheetRow.id)) setSheetRow(null)
  }, [data, sheetRow])
  // The search survives opening a row and coming back (sessionStorage, keyed
  // by the page title).
  const searchStorageKey = `crud-search:${title}`
  const [search, setSearchState] = useState(() => {
    try { return sessionStorage.getItem(searchStorageKey) ?? '' } catch { return '' }
  })
  // Desktop tables sort by a clicked column header (again: the other way;
  // a third time: back to the page's own order). Kept like the search.
  const sortStorageKey = `crud-sort:${title}`
  const [sort, setSortState] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(sortStorageKey) ?? 'null')
      return v && typeof v.key === 'string' && (v.dir === 'asc' || v.dir === 'desc') ? v : null
    } catch { return null }
  })
  const cycleSort = (key: string) => {
    const next = sort?.key !== key ? { key, dir: 'asc' as const } : sort.dir === 'asc' ? { key, dir: 'desc' as const } : null
    setSortState(next)
    try {
      if (next) sessionStorage.setItem(sortStorageKey, JSON.stringify(next))
      else sessionStorage.removeItem(sortStorageKey)
    } catch { /* private mode — the sort just won't persist */ }
  }
  // Long lists show a page at a time (with "Show more"), like the Ledger:
  // drawing 500 orders at once froze slower laptops for half a second.
  const [limit, setLimit] = useState(PAGE_ROWS)
  const setSearch = (value: string) => {
    setSearchState(value)
    setLimit(PAGE_ROWS)
    try { sessionStorage.setItem(searchStorageKey, value) } catch { /* private mode / quota — search just won't persist */ }
  }
  // The rows whose contents are open. Several can be, to compare them, and
  // they're still open on coming back from an invoice in one.
  const openStorageKey = `crud-open:${title}`
  const contentsId = useId()
  const [openRows, setOpenRows] = useState<string[]>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(openStorageKey) ?? '[]')
      return Array.isArray(v) ? v.map(String) : []
    } catch { return [] }
  })
  const toggleContents = (id: string | number) => {
    const next = openRows.includes(String(id)) ? openRows.filter(x => x !== String(id)) : [...openRows, String(id)]
    setOpenRows(next)
    try { sessionStorage.setItem(openStorageKey, JSON.stringify(next)) } catch { /* it just won't persist */ }
  }
  // The box shows each keystroke at once; the list filters a beat behind.
  const query = useDeferredValue(search)
  const hint = query ? searchHint?.(query) ?? null : null

  const filtered = query
    ? data.filter(row =>
        searchKeys.some(k => String(row[k] ?? '').toLowerCase().includes(query.toLowerCase())) ||
        !!searchText?.(row).toLowerCase().includes(query.toLowerCase())
      )
    : data
  const isMobile = useIsMobile()
  const { t, i18n } = useTranslation()
  // How a column sorts, or null if it doesn't (see Column.sortValue).
  const sortGetter = (c: Column<T>): ((row: T) => unknown) | null => {
    if (c.sortValue === false) return null
    if (c.sortValue) return c.sortValue
    const own = (row: T) => (row as Record<string, unknown>)[c.key as string]
    return data.some(r => ['string', 'number'].includes(typeof own(r))) ? own : null
  }
  const sortColumn = sort ? columns.find(c => !c.mobileOnly && String(c.key) === sort.key) : undefined
  const sortBy = sortColumn ? sortGetter(sortColumn) : null
  // Phones show cards without headers to sort by: they keep the page's order.
  const sorted = (() => {
    if (!sort || !sortBy || isMobile) return filtered
    const collator = new Intl.Collator(i18n.language, { numeric: true, sensitivity: 'base' })
    const empty = (v: unknown) => v == null || v === ''
    return [...filtered].sort((a, b) => {
      const x = sortBy(a), y = sortBy(b)
      // Blanks last, whichever way.
      if (empty(x) || empty(y)) return empty(x) === empty(y) ? 0 : empty(x) ? 1 : -1
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
      return sort.dir === 'asc' ? r : -r
    })
  })()
  const pageRows = sorted.length > limit ? sorted.slice(0, limit) : sorted

  const openCreate = () => {
    if (onAddClick) { onAddClick(); return }
    setEditing(null); setModalOpen(true)
  }
  const openEdit   = (row: T) => {
    if (onEditClick) { onEditClick(row); return }
    setEditing(row); setModalOpen(true)
  }
  const closeModal = () => { setModalOpen(false); setEditing(null) }
  useCreateOnArrival(openCreate)

  const qc = useQueryClient()
  useEffect(() => {
    if (!undoDeletes) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.shiftKey || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || isTyping(e.target)) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      e.preventDefault()
      undoLastDelete(qc)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undoDeletes, qc])
  const navigate = useNavigate()
  const rowOpens = !!rowHref && !onCellEdit
  const titleKey = columns.find(c => c.primary)?.key ?? columns[0]?.key

  // Nothing here yet (not a search that found nothing): the empty list
  // itself offers Add New, where the eye already is, instead of a line
  // saying to click a button elsewhere on the page (NN/g: an empty state
  // gives a direct way into the task). One Add New on screen at a time.
  const listEmpty = !isLoading && !isError && data.length === 0 && !search && !emptyFilter
  const addButton = (
    <button className="btn-primary" onClick={openCreate} data-kbd="new" aria-keyshortcuts="n" title={t('shortcuts.withKey', { action: t('common.addNew'), key: 'N' })}>
      <Plus className="w-4 h-4" />
      {t('common.addNew')}
    </button>
  )

  // ── Inline-edit cell navigation (arrow keys between cells, like Excel) ───
  // Only wired up when a page opts in via onCellEdit — otherwise the table
  // renders exactly as it always has.
  const cellRefs = useRef(new Map<string, HTMLElement>())
  const onGridFocus = useRovingCells(cellRefs)
  const tableColumns = columns.filter(c => !c.mobileOnly)
  const setCellRef = (key: string) => (el: HTMLElement | null) => {
    if (el) cellRefs.current.set(key, el)
    else cellRefs.current.delete(key)
  }
  const moveFocus = (rowId: string | number, col: number, dRow: number, dCol: number) => {
    const i = pageRows.findIndex(r => r.id === rowId)
    if (i < 0) return
    const row = pageRows[Math.min(Math.max(i + dRow, 0), pageRows.length - 1)]
    if (!row) return
    // Sideways, step over a column hidden at this width (wideOnly) or one
    // with nothing to focus, so the arrows never stop dead on it.
    for (let c = col + dCol; c >= 0 && c < tableColumns.length; c += dCol) {
      const el = cellRefs.current.get(`${row.id}:${c}`)
      if (el && el.getClientRects().length) { el.focus(); return }
      if (!dCol) return
    }
  }
  // A row's contents line, and whether what it opens is showing.
  const contentsOf = (row: T) => {
    const line = contents?.line(row, query)
    return line == null || !contents ? null : { line, id: `${contentsId}-${row.id}`, open: openRows.includes(String(row.id)) }
  }
  const contentsToggle = (row: T, c: NonNullable<ReturnType<typeof contentsOf>>, className: string) => (
    <button type="button" onClick={() => toggleContents(row.id)} aria-expanded={c.open} aria-controls={c.open ? c.id : undefined}
      className={`flex items-center gap-1 text-left text-xs text-slate-500 hover:text-navy-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 dark:text-slate-400 dark:hover:text-slate-100 dark:focus-visible:outline-gold-400 ${className}`}>
      <ChevronRight size={14} aria-hidden className={`-ml-0.5 shrink-0 transition-transform motion-reduce:transition-none ${c.open ? 'rotate-90' : ''}`} />
      <span className="min-w-0 truncate" title={typeof c.line === 'string' ? c.line : undefined}>{c.line}</span>
    </button>
  )
  const arrowDeltas: Record<string, [number, number]> = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
  }

  return (
    <div className={embedded ? 'pt-4' : 'p-4 md:p-6'}>
      {/* One toolbar instead of a second title block: the top bar already
          names the page. The heading stays for screen readers. */}
      <h2 className="sr-only">{title}</h2>
      <div className="flex flex-wrap items-center gap-3 mb-4 fade-up">
        {searchKeys.length > 0 && (
          <div className="relative flex-1 min-w-[12rem] [@media(max-width:389px)]:min-w-[9rem] sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" aria-hidden />
            <input
              data-kbd="search"
              aria-keyshortcuts="/"
              className="field !pl-9 !pr-3 dock:!pr-9 !py-2 text-sm text-ellipsis"
              placeholder={t('common.searchPlaceholder', { what: title.toLowerCase() })}
              aria-label={t('common.searchPlaceholder', { what: title.toLowerCase() })}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {/* The key that jumps here, while there's room for it. */}
            {!search && <Kbd className="hidden dock:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">/</Kbd>}
          </div>
        )}
        {/* On a phone the filter takes a line of its own under the search
            and Add (between them, it pushed Add onto a third line). */}
        {filterBar && <div className="order-last basis-full sm:order-none sm:basis-auto">{filterBar}</div>}
        <div className="ml-auto flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-500 tabular-nums dark:text-slate-400" aria-live="polite">
            {/* Blank while loading: "0 data" read as an empty list for a moment. */}
            {!isLoading && t('common.record', { count: filtered.length })}
          </span>
          {!listEmpty && addButton}
        </div>
      </div>

      {subBar && <div className="mb-4 fade-up">{subBar}</div>}

      {hint && filtered.length > 0 && (
        <p role="status" className="-mt-2 mb-3 text-xs text-slate-500 dark:text-slate-400">
          {hint.text}{' '}
          <button type="button" className="tap font-medium text-navy-600 hover:underline dark:text-navy-200" onClick={hint.onAction}>
            {hint.action}
          </button>
        </p>
      )}

      {view && !isLoading && !isError && filtered.length > 0 ? view(sorted) : (
      <div className="card fade-up delay-2 overflow-hidden">
        {isLoading ? (
          <TableSkeleton columns={isMobile ? 2 : columns.filter(c => !c.mobileOnly).length + 1} />
        ) : isError ? (
          <ErrorState what={title.toLowerCase()} onRetry={onRetry} />
        ) : filtered.length === 0 ? (
          search && hint
            ? <EmptyState icon={Icon} title={t('common.nothingMatches', { search })} subtitle={hint.text}
                action={<button className="btn-secondary btn-sm" onClick={hint.onAction}>{hint.action}</button>} />
            : search
            ? <EmptyState icon={Icon} title={t('common.nothingMatches', { search })} subtitle={t('common.tryAnotherSearch')}
                action={<button className="btn-secondary btn-sm" onClick={() => setSearch('')}>{t('common.clearSearch')}</button>} />
            : emptyFilter
            ? <EmptyState icon={Icon} title={emptyFilter.title}
                action={<button className="btn-secondary btn-sm" onClick={emptyFilter.onAction}>{emptyFilter.action}</button>} />
            : <EmptyState icon={Icon} title={t('common.noItemsYet', { items: title.toLowerCase() })} action={addButton} />
        ) : isMobile ? (
          // Phone width: a compact card per row — the title in bold with the
          // amount on the right, one muted line under it (id, date…) with the
          // status badge — and tapping it opens the row. Everything else (the
          // remaining details, the row's actions, Edit, Delete) is behind one
          // ⋯ button, instead of label: value lines, "Show more" and a row of
          // icons on every card.
          <div className="divide-y divide-slate-100 dark:divide-navy-800">
            {pageRows.map(row => {
              const cell = (c: Column<typeof row>, forCard = true) => (forCard && c.cardRender)
                ? c.cardRender(row)
                : c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—')
              const titleCol = columns.find(c => c.card === 'title') ?? columns.find(c => c.key === titleKey)
              const placeOf = (c: Column<typeof row>) => c === titleCol ? 'title' : c.card ?? (c.secondary ? 'sheet' : 'meta')
              const metaCols = columns.filter(c => placeOf(c) === 'meta')
              const amountCol = columns.find(c => placeOf(c) === 'amount')
              const badgeCol = columns.find(c => placeOf(c) === 'badge')
              const href = rowHref?.(row)
              const open = () => (href ? navigate(href) : openEdit(row))
              const inside = contentsOf(row)
              return (
                <div key={row.id}>
                <div
                  className="flex items-start gap-1 pl-4 pr-1 py-3 cursor-pointer active:bg-slate-50 dark:active:bg-navy-800/50"
                  onClick={e => {
                    // Buttons and links inside the card keep their own job.
                    if ((e.target as HTMLElement).closest('a,button,input,select,textarea,label')) return
                    open()
                  }}
                >
                  {/* Two lines: the title with the amount beside it, then the
                      muted line (id, date…) with the status badge at its end.
                      The badge used to stack under the amount, and a long one
                      ("Menunggu pembayaran") squeezed the title to half the
                      card; on the second line it only wraps when it must. */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-3">
                      {/* At most three lines: a 60-letter company name beside a
                          billion-rupiah amount ran to six. The ⋯ details and
                          the record's own page show it whole. */}
                      <div className="flex-1 min-w-0 text-[15px] font-medium leading-snug text-navy-900 break-words line-clamp-3 dark:text-slate-50">
                        {titleCol ? cell(titleCol) : String(row.id)}
                      </div>
                      {amountCol && <div className="shrink-0 pt-px font-mono font-semibold text-sm tabular-nums text-navy-900 text-right dark:text-slate-50 [&_*]:whitespace-nowrap">{cell(amountCol)}</div>}
                      {/* No amount (a supplier's category): the badge takes its place. */}
                      {!amountCol && badgeCol && <div className="shrink-0">{cell(badgeCol)}</div>}
                    </div>
                    {(metaCols.length > 0 || (badgeCol && amountCol)) && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {/* An empty value (a bare "—") is left off the line. */}
                        {metaCols.map(c => [c, cell(c)] as const).filter(([, v]) => v !== '—' && v !== '' && v != null).map(([c, v]) => <span key={String(c.key)} className="min-w-0 max-w-full truncate">{v}</span>)}
                        {badgeCol && amountCol && <span className="ml-auto shrink-0">{cell(badgeCol)}</span>}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetRow(row)}
                    className="shrink-0 w-11 h-11 -my-1.5 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                    aria-label={t('crud.moreFor', { name: titleCol ? String((row as Record<string, unknown>)[titleCol.key as string] ?? row.id) : String(row.id) })}
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>
                </div>
                {/* Its own full-width strip, over the card's bottom padding:
                    a thumb's height without making the card that much taller. */}
                {inside && contentsToggle(row, inside, '-mt-3 min-h-[2.75rem] w-full px-4')}
                {inside?.open && (
                  <div id={inside.id} role="region" aria-label={contents!.label(row)} className="border-t border-slate-100 bg-slate-50 p-4 fade-in dark:border-navy-800 dark:bg-navy-950/60">
                    {contents!.render(row)}
                  </div>
                )}
                </div>
              )
            })}
          </div>
        ) : (
          <ScrollX mask={false}>

        <table className={`kma-table ${onCellEdit ? 'grid-cells' : ''}`}>
          <thead>
            <tr>
              {tableColumns.map(c => {
                const sortable = !!sortGetter(c)
                const dir = sort?.key === String(c.key) && sortBy ? sort.dir : null
                return (
                  <th key={String(c.key)} className={[c.wideOnly && WIDE_CLASS[String(c.wideOnly)], c.align === 'right' && '!text-right'].filter(Boolean).join(' ') || undefined} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}>
                    {sortable ? (
                      // The header itself is the control; its arrow shows
                      // the way it's sorted, or (faintly, on hover) that
                      // it can be.
                      <button
                        type="button"
                        onClick={() => cycleSort(String(c.key))}
                        title={t('uiPolish.sortBy', { column: c.header })}
                        // A right-aligned column puts the arrow before its
                        // heading, so the heading lines up with the numbers.
                        className={`group/sort -mx-1 px-1 py-0.5 inline-flex items-center gap-1 rounded [font:inherit] hover:text-navy-900 dark:hover:text-slate-100 ${c.align === 'right' ? 'flex-row-reverse' : ''}`}
                      >
                        {c.header}
                        {dir === 'asc' ? <ArrowUp className="w-3 h-3" aria-hidden />
                          : dir === 'desc' ? <ArrowDown className="w-3 h-3" aria-hidden />
                          : <ChevronsUpDown className="w-3 h-3 opacity-0 group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60" aria-hidden />}
                      </button>
                    ) : c.header}
                  </th>
                )
              })}
              {/* Pinned to the right edge: view/edit/delete never scroll out of
                 reach on a narrow screen; the shadow shows only while other
                 columns are hidden under it. */}
              <th className="sticky right-0 z-[1] bg-white dark:bg-navy-900 [[data-fade-right]_&]:shadow-[-8px_0_12px_-6px_rgba(15,23,42,0.22)]">
                <div className="flex items-center justify-end">{t('common.actions')}</div>
              </th>
            </tr>
          </thead>
          <tbody onFocus={onGridFocus}>
            {pageRows.map(row => { const inside = contentsOf(row); return (
              <Fragment key={row.id}>
              <tr
                // A list with a page per row and no in-cell editing opens it
                // from anywhere on the row (not just the small eye icon);
                // its buttons and links keep their own jobs.
                className={`group/row ${rowOpens ? 'cursor-pointer' : ''}`}
                onClick={rowOpens ? e => {
                  if ((e.target as HTMLElement).closest('a,button,input,select,textarea,label,[role="button"]')) return
                  if (window.getSelection()?.toString()) return // selecting text to copy isn't a click
                  navigate(rowHref!(row))
                } : undefined}
              >
                {tableColumns.map((c, ci) => (
                  // Editable cells carry their own padding (the box that
                  // shows on hover and focus), so the cell adds only 1px
                  // and their text lines up with the column's header. (The
                  // table's own td padding outranks a plain utility, hence !.)
                  <td key={String(c.key)} className={`${onCellEdit ? '!px-px !py-1' : ''} ${c.wideOnly ? WIDE_CLASS[String(c.wideOnly)] : ''} ${c.align === 'right' ? 'text-right' : ''}`}>
                    {!onCellEdit ? (
                      c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—')
                    ) : c.edit ? (
                      <EditableCell
                        value={c.edit.value ? c.edit.value(row) : (row as Record<string, unknown>)[c.key as string]}
                        type={c.edit.type}
                        options={c.edit.options}
                        uppercase={c.edit.uppercase}
                        suggestions={c.edit.suggestions}
                        format={() => (c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—'))}
                        onSave={v => onCellEdit(row, c.key as string, v)}
                        cellRef={setCellRef(`${row.id}:${ci}`)}
                        tabIndex={-1}
                        onNavigate={(dr, dc) => moveFocus(row.id, ci, dr, dc)}
                      />
                    ) : (
                      <div
                        ref={setCellRef(`${row.id}:${ci}`)}
                        tabIndex={-1}
                        className={`px-2.5 py-1.5 min-h-[2rem] flex items-center ${c.align === 'right' ? 'justify-end' : ''} border border-transparent focus:outline-none focus:bg-navy-50/50 focus:ring-1 focus:ring-inset focus:ring-navy-400 dark:focus:bg-navy-800/50 rounded-sm`}
                        onKeyDown={e => {
                          const d = arrowDeltas[e.key]
                          if (d) { e.preventDefault(); moveFocus(row.id, ci, d[0], d[1]) }
                        }}
                      >
                        {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—')}
                      </div>
                    )}
                    {/* Takes the column's width rather than setting it: a
                        long list of items ends in "…". */}
                    {inside && contents!.column === c.key && contentsToggle(row, inside, `w-0 min-w-full rounded py-0.5 ${onCellEdit ? '-mt-1 mb-1 px-2.5' : 'mt-0.5'}`)}
                  </td>
                ))}
                <td className="text-right sticky right-0 z-[1] bg-white dark:bg-navy-900 [[data-fade-right]_&]:shadow-[-8px_0_12px_-6px_rgba(15,23,42,0.22)] [tr:hover>&]:bg-slate-50 dark:[tr:hover>&]:bg-[#1f2539]">
                  {/* Quiet until the row is pointed at or tabbed into, so a
                      column of icons doesn't compete with the data; still
                      visible (and on touch screens, full strength). */}
                  <div className="flex items-center justify-end gap-1 transition-opacity [@media(hover:hover)]:opacity-65 group-hover/row:opacity-100 focus-within:!opacity-100">
                    {rowActions && rowActions(row)}
                    {/* Its place is kept when there's none, so the icons stay in columns. */}
                    <button className={`btn-ghost btn-sm !px-2 ${canEdit(row) ? '' : 'invisible'}`} onClick={() => openEdit(row)} aria-label={t('common.edit')} title={t('common.edit')}>
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      className="btn-ghost btn-sm !px-1.5 hover:!text-red-600 dark:hover:!text-red-400"
                      onClick={() => setConfirmRow(row)}
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
              {inside?.open && (
                <tr className="hover:!bg-transparent">
                  <td colSpan={tableColumns.length + 1} className="!p-0">
                    <div id={inside.id} role="region" aria-label={contents!.label(row)} className="w-0 min-w-full bg-slate-50 px-4 py-4 fade-in lg:px-6 dark:bg-navy-950/60">
                      {contents!.render(row)}
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            ) })}
          </tbody>
        </table>
          </ScrollX>
        )}
        {!isLoading && !isError && sorted.length > pageRows.length && (
          <div className="flex justify-center px-4 py-3 border-t border-slate-100 dark:border-navy-800">
            <button className="btn-secondary btn-sm" onClick={() => setLimit(l => l + PAGE_ROWS)}>
              {t('common.showMoreLeft', { n: sorted.length - pageRows.length })}
            </button>
          </div>
        )}
        {onCellEdit && !isMobile && filtered.length > 0 && (
          <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/60 text-xs text-slate-500 dark:border-navy-800 dark:bg-navy-950/60 dark:text-slate-400">
            {t('common.inlineEditHint')}
          </div>
        )}
      </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <Modal title={formTitle(editing)} onClose={closeModal} size={formSize}>
          {renderForm(editing, closeModal)}
        </Modal>
      )}

      {/* Phones: a row's details and actions. */}
      {sheetRow && (() => {
        // The row as it is now: after an action in the sheet (Tandai lunas)
        // the list refreshes, and the sheet shows the new status.
        const row = data.find(r => r.id === sheetRow.id) ?? sheetRow
        const titleCol = columns.find(c => c.card === 'title') ?? columns.find(c => c.key === titleKey)
        const details = columns.filter(c => c !== titleCol && c.card !== 'hide' && c.header)
        const value = (c: Column<T>) => c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—')
        return (
          <RowSheet
            title={titleCol ? value(titleCol) : String(row.id)}
            onClose={() => setSheetRow(null)}
            details={details.map(c => ({ label: c.header, value: value(c) }))}
            actions={rowActions?.(row)}
            onEdit={canEdit(row) ? () => { setSheetRow(null); openEdit(row) } : undefined}
            onDelete={() => { setSheetRow(null); setConfirmRow(row) }}
          />
        )
      })()}

      {/* Confirm delete */}
      {confirmRow && (
        <ConfirmDialog
          message={`${deleteMessage ? deleteMessage(confirmRow) : t('common.deleteThisRecord')}${undoDeletes ? ` ${t('common.canUndoAfter')}` : ''}`}
          onConfirm={() => { onDelete(confirmRow.id); setConfirmRow(null) }}
          onCancel={() => setConfirmRow(null)}
        />
      )}
    </div>
  )
}

/** Phones: a list row's ⋯ sheet — its details, then its actions by name
 *  (the page's own, Edit, and Delete set apart at the bottom). */
function RowSheet({ title, details, actions, onEdit, onDelete, onClose }: {
  title: React.ReactNode
  details: { label: string; value: React.ReactNode }[]
  actions?: React.ReactNode
  onEdit?: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useDialog(panelRef, onClose)
  // At the end of <body>, like Modal: a list inside an animated (transformed)
  // ancestor would otherwise pin the sheet to that ancestor, not the screen.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end bg-navy-950/30 backdrop-blur-sm fade-in" onClick={e => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className="w-full max-h-[85vh] overflow-y-auto bg-white rounded-t-2xl shadow-2xl slide-up outline-none pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:bg-navy-900">
        <div className="sticky top-0 z-[1] flex items-start gap-3 bg-white px-4 pt-4 pb-3 border-b border-slate-100 dark:bg-navy-900 dark:border-navy-800">
          <div id={titleId} className="flex-1 min-w-0 text-base font-semibold text-navy-900 break-words dark:text-slate-50">{title}</div>
          <button type="button" onClick={onClose} className="btn-ghost !px-0 -mt-2 -mr-1" aria-label={t('common.close')}><X className="w-5 h-5" /></button>
        </div>
        {details.length > 0 && (
          <dl className="px-4 py-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {details.map(d => (
              <div key={d.label} className="contents">
                <dt className="text-slate-500 dark:text-slate-400">{d.label}</dt>
                <dd className="text-navy-900 min-w-0 break-words dark:text-slate-100">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {/* The page's own actions are icon buttons; here each shows its
            name (its aria-label) beside the icon, as a full-width row. */}
        <div className="px-2 pt-1 border-t border-slate-100 dark:border-navy-800
          [&_button]:!w-full [&_button]:!justify-start [&_button]:!gap-3 [&_button]:!px-3 [&_button]:!min-h-[3rem] [&_button]:!text-sm [&_button]:text-navy-800 dark:[&_button]:text-slate-100
          [&_.row-action_button]:after:content-[attr(aria-label)] [&_.row-action_div]:!flex [&_.row-action_div]:!flex-col [&_.row-action_div]:!items-stretch [&_.row-action_div]:!gap-0">
          {actions && <div className="row-action">{actions}</div>}
          {onEdit && <button type="button" className="btn-ghost" onClick={onEdit}><Pencil className="w-4 h-4" /> {t('common.edit')}</button>}
          <button type="button" className="btn-ghost !text-red-600 dark:!text-red-400" onClick={onDelete}><Trash2 className="w-4 h-4" /> {t('common.delete')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
