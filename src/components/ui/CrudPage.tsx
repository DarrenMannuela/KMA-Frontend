import { ErrorState } from './Page'
import { Fragment, useDeferredValue, useEffect, useId, useRef, useState } from 'react'
import { Kbd } from '@/components/shortcuts/Kbd'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2, Search, ArrowUp, ArrowDown, ChevronsUpDown, ChevronRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog, EditableCell, EmptyState, TableSkeleton } from '@/components/ui'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useCreateOnArrival } from '@/hooks/useCreateOnArrival'
import type { ListYears } from '@/hooks/useListYear'
import { YearSwitch } from '@/components/ui/YearSwitch'
import { undoLastDelete } from '@/hooks/crud'
import { isTyping } from '@/utils/isTyping'
import { useRovingCells } from '@/hooks/useRovingCells'
import { PhoneBar } from '@/components/layout/PhoneBar'
import { PhoneRow } from '@/components/ui/phone'
import { RowSheet } from '@/components/ui/RowSheet'
import { openJumpTo } from '@/utils/shortcuts'
import { niceName } from '@/utils/niceName'

// Drawn at a time. A phone's rows are taller, and twenty is already a long
// way to scroll: past that, searching is quicker.
const PAGE_ROWS = 100
const PHONE_ROWS = 20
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
  /** Where the column goes in a phone's row, which is two lines: `title` with
   *  `amount` at its right, then `meta` (muted, joined with ·) with `badge`
   *  at its right. `sheet` is only in the sheet a row without a page of its
   *  own opens; `hide`, nowhere. Unset: the title column is the title,
   *  `secondary` columns go in the sheet, the rest on the meta line. A phone
   *  has room for one or two on that line, no more. */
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
  /** The row's own page. On phones the whole row opens it; the desktop table
   *  keeps its cells for inline editing. What can be done with the record is
   *  in that page's ⋯ menu, not on every row of the list. */
  rowHref?: (row: T) => string
  /** Phones, for a record whose page is only its printed paper (an invoice, a
   *  quotation): the row opens a sheet with its details and actions, and this
   *  names the button there that opens the paper. (A row with no page at all
   *  opens the sheet too.) */
  paperLabel?: string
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
  /** Changes how the rows are shown (list, board, calendar). Beside the
   *  search, on a phone too. */
  switcher?: React.ReactNode
  /** Phones: over the search, the page's own top (a pocket's head, Orders'
   *  shortcuts). The list is then a white card on the page. */
  phoneHead?: React.ReactNode
  /** Phones: the white card, for a page with no head of its own. */
  phoneCard?: boolean
  /** Phones: a picture before each row's name. */
  phoneLead?: (row: T, size?: number) => React.ReactNode
  /** The same picture before the first column of a computer's table (a smaller
   *  one, where the screen is wide enough). */
  tableLead?: boolean
  /** Phones: under a row's two lines, what can't wait about it. */
  phoneNote?: (row: T) => React.ReactNode
  /** Phones: the heading a row belongs under (its month), a card for each.
   *  The rows have to come in that order. */
  phoneGroup?: (row: T) => string
  /** A list kept apart by year (useListYear): the switch beside the search, a
   *  heading where another year starts, and a search's finds in the others. */
  years?: ListYears<T>
  /** A row of its own between the toolbar and the list (Orders' stages). */
  subBar?: React.ReactNode
  /** Drawn in place of the table or cards, from the rows the search leaves
   *  (Orders' board). Loading, errors and empty states stay this page's. */
  view?: (rows: T[]) => React.ReactNode
  /** With `view`: what a search finds is shown as the list instead. */
  searchAsList?: boolean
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
  deleteMessage, searchKeys = [], searchText, contents, rowActions, rowHref, paperLabel, undoDeletes = false, onEditClick, onAddClick, filterBar, switcher, subBar, view, searchAsList = false, emptyFilter = null, onCellEdit, searchHint, phoneHead, phoneCard = false, phoneLead, tableLead = false, phoneNote, phoneGroup, years,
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
  const isMobile = useIsMobile()
  const step = isMobile ? PHONE_ROWS : PAGE_ROWS
  const [limit, setLimit] = useState(step)
  const setSearch = (value: string) => {
    setSearchState(value)
    setLimit(step)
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
  const { t, i18n } = useTranslation()
  const found = (row: T) =>
    searchKeys.some(k => String(row[k] ?? '').toLowerCase().includes(query.toLowerCase())) ||
    !!searchText?.(row).toLowerCase().includes(query.toLowerCase())
  const filtered = query ? data.filter(found) : data
  const inOtherYears = query && years ? years.others.filter(found).length : 0
  const hint = (query ? searchHint?.(query) ?? null : null)
    ?? (inOtherYears ? { text: t('years.otherYears', { count: inOtherYears }), action: t('years.showAll'), onAction: () => years!.setYear('all') } : null)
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
  const inOrder = (() => {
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
  // Years stay apart however the list is sorted, and get a heading once there
  // are two of them, or only work carried over from an earlier one.
  const sorted = years ? [...inOrder].sort((a, b) => years.yearOf(b) - years.yearOf(a)) : inOrder
  const headed = !!years && sorted.length > 0 && (years.carried(sorted[sorted.length - 1]) || years.yearOf(sorted[0]) !== years.yearOf(sorted[sorted.length - 1]))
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
  // Phones: the row's name, in ordinary writing; and whether a row goes to its
  // page or opens its sheet.
  const titleCol = columns.find(c => c.card === 'title') ?? columns.find(c => c.key === titleKey)
  const titleOf = (row: T) => {
    const own = titleCol && (row as Record<string, unknown>)[titleCol.key as string]
    return typeof own === 'string' && own.trim() ? niceName(own) : titleCol?.render ? titleCol.render(row) : String(row.id)
  }
  const opensPage = !!rowHref && !paperLabel

  // Nothing here yet (not a search that found nothing): the empty list
  // itself offers Add New, where the eye already is, instead of a line
  // saying to click a button elsewhere on the page (NN/g: an empty state
  // gives a direct way into the task). One Add New on screen at a time.
  const listEmpty = !isLoading && !isError && data.length === 0 && !search && !emptyFilter
  // On a phone, a plus alone: the search, the view and Add share one row.
  const addButton = (short = false) => (
    <button type="button" className={short ? 'bar-add' : 'btn-primary'} onClick={openCreate} data-kbd="new" aria-keyshortcuts="n" aria-label={short ? t('common.addNew') : undefined} title={t('shortcuts.withKey', { action: t('common.addNew'), key: 'N' })}>
      <Plus className={short ? 'w-5 h-5' : 'w-4 h-4'} />
      {!short && t('common.addNew')}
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

  // (Nothing to choose between until there's a second year.)
  const yearSwitch = years && !isLoading && !isError && years.options.length > 1 && <YearSwitch years={years} />

  const searchBox = searchKeys.length > 0 && (
    <div className="relative min-w-[8rem] flex-1 dock:min-w-[12rem] dock:max-w-xs">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dock:w-3.5 dock:h-3.5 dock:text-slate-400" aria-hidden />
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
  )

  // On a phone: the list as a white card, or one for each month.
  const soft = isMobile && (!!phoneHead || phoneCard)
  const groups = soft && (phoneGroup || headed) && !isLoading && !isError && pageRows.length
    ? pageRows.reduce<{ name: string; rows: T[] }[]>((out, row) => {
        // A month's heading has its year already.
        const name = phoneGroup && !years?.carried(row) ? phoneGroup(row) : years!.headingOf(row), last = out[out.length - 1]
        if (last?.name === name) last.rows.push(row)
        else out.push({ name, rows: [row] })
        return out
      }, [])
    : null
  // Phone width: two lines a row. The name with the amount, then the number
  // and what's next with the status, and nothing to press but the row itself:
  // it opens the record, whose own page (or sheet) has everything that can be
  // done with it. Names run on one line and end in "…"; the record shows them
  // whole.
  const phoneRow = (row: T) => {
    const cell = (c: Column<T>) => c.cardRender
      ? c.cardRender(row)
      : c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—')
    const placeOf = (c: Column<T>) => c === titleCol ? 'title' : c.card ?? (c.secondary ? 'sheet' : 'meta')
    const amountCol = columns.find(c => placeOf(c) === 'amount')
    const badgeCol = columns.find(c => placeOf(c) === 'badge')
    // An empty value (a bare "—") is left off the line.
    const meta = columns.filter(c => placeOf(c) === 'meta').map(c => [c, cell(c)] as const).filter(([, v]) => v !== '—' && v !== '' && v != null)
    const amount = amountCol && cell(amountCol), badge = badgeCol && cell(badgeCol)
    // While searching, what matched inside it (an order's items).
    const inside = query ? contents?.line(row, query) : null
    return (
      <PhoneRow key={row.id} name={titleOf(row)} amount={amount} badge={badge} lead={phoneLead?.(row)} note={phoneNote?.(row)}
        meta={meta.length > 0 && meta.map(([c, v], i) => <Fragment key={String(c.key)}>{i > 0 && ' · '}{v}</Fragment>)}
        {...(opensPage ? { to: rowHref!(row) } : { onClick: () => setSheetRow(row), opens: 'dialog' as const })}>
        {inside && <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">{inside}</p>}
      </PhoneRow>
    )
  }
  const showMore = !isLoading && !isError && sorted.length > pageRows.length && (
    <div className={`flex justify-center px-4 py-3 ${isMobile ? '' : ''}`}>
      <button className={`btn-secondary btn-sm ${groups ? '!bg-white shadow-soft dark:!bg-white/10' : ''}`} onClick={() => setLimit(l => l + step)}>
        {t('common.showMoreLeft', { n: sorted.length - pageRows.length })}
      </button>
    </div>
  )

  return (
    <div className={embedded ? 'pt-4' : soft ? 'px-4 pb-6' : 'px-4 pb-6 pt-3 dock:p-6'}>
      {/* One toolbar instead of a second title block: the top bar already
          names the page. The heading stays for screen readers. */}
      <h2 className="sr-only">{title}</h2>
      {isMobile ? (<>
        {/* A phone: the view and Add are in the top bar, and the search shares
            its one row with the filter, so the list starts right under it. */}
        {!embedded && <PhoneBar>{switcher}{!listEmpty && addButton(true)}</PhoneBar>}
        {phoneHead}
        {/* (A short list inside a page needs no search: only its Add.) */}
        {(!embedded || data.length > 8 || search || subBar || filterBar) && (
          <div className={`mb-1 flex flex-wrap items-center gap-2 ${phoneHead ? 'mt-4' : ''}`}>
            {(!embedded || data.length > 8 || search) && searchBox}
            {yearSwitch}
            {subBar}
            {filterBar}
          </div>
        )}
      </>) : (<>
        <div className="flex flex-wrap items-center gap-3 mb-4 fade-up">
          {searchBox}
          {yearSwitch}
          {switcher}
          {filterBar}
          <div className="ml-auto flex items-center gap-3 shrink-0">
            <span className="text-xs text-slate-600 tabular-nums dark:text-slate-300" aria-live="polite">
              {/* Blank while loading: "0 data" read as an empty list for a moment. */}
              {!isLoading && t('common.record', { count: filtered.length })}
            </span>
            {!listEmpty && addButton()}
          </div>
        </div>
        {subBar && <div className="mb-4 fade-up">{subBar}</div>}
      </>)}

      {hint && filtered.length > 0 && (
        <p role="status" className="mb-1 text-sm dock:-mt-2 dock:mb-3 dock:text-xs text-slate-500 dark:text-slate-400">
          {hint.text}{' '}
          <button type="button" className="tap font-medium text-navy-600 hover:underline dark:text-navy-200" onClick={hint.onAction}>
            {hint.action}
          </button>
        </p>
      )}

      {view && !(searchAsList && query) && !isLoading && !isError && filtered.length > 0 ? (isMobile ? <div className="mt-3">{view(sorted)}</div> : view(sorted))
        : groups ? (
        <div className="fade-up delay-2">
          {groups.map((g, i) => (
            <section key={g.name} aria-label={g.name} className={i ? 'pt-5' : 'pt-3'}>
              <h3 className="px-1 pb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{g.name}</h3>
              <ul className="soft-card overflow-hidden py-1.5">{g.rows.map(phoneRow)}</ul>
            </section>
          ))}
          {showMore}
        </div>
      ) : (
      <div className={`${soft ? 'soft-card mt-3 py-1.5' : 'card'} fade-up delay-2 overflow-hidden`}>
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
            : <EmptyState icon={Icon} title={years && years.year !== 'all' ? t('years.noneYet', { items: title.toLowerCase(), year: years.year }) : t('common.noItemsYet', { items: title.toLowerCase() })} action={addButton()} />
        ) : isMobile ? (
          <ul>{pageRows.map(phoneRow)}</ul>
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
            {pageRows.map((row, ri) => { const inside = contentsOf(row); return (
              <Fragment key={row.id}>
              {headed && (!ri || years!.yearOf(pageRows[ri - 1]) !== years!.yearOf(row)) && (
                <tr className="hover:!bg-transparent" data-year={years!.yearOf(row)}>
                  <th scope="colgroup" colSpan={tableColumns.length + 1} className={`!px-4 !pb-2 !text-left !text-sm !font-bold !normal-case !tracking-normal !text-navy-900 dark:!text-slate-50 ${ri ? '!pt-7' : '!pt-4'}`}>
                    {years!.headingOf(row)} <span className="font-medium tabular-nums text-slate-500 dark:text-slate-400">{sorted.filter(r => years!.yearOf(r) === years!.yearOf(row)).length}</span>
                  </th>
                </tr>
              )}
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
                {tableColumns.map((c, ci) => { const lead = tableLead && ci === 0 && phoneLead?.(row, 36); const cell = <>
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
                  </>; return (
                  // Editable cells carry their own padding (the box that
                  // shows on hover and focus), so the cell adds only 1px
                  // and their text lines up with the column's header. (The
                  // table's own td padding outranks a plain utility, hence !.)
                  <td key={String(c.key)} className={`${onCellEdit ? '!px-px !py-1' : ''} ${c.wideOnly ? WIDE_CLASS[String(c.wideOnly)] : ''} ${c.align === 'right' ? 'text-right' : ''}`}>
                    {lead ? <div className={`flex items-center ${onCellEdit ? 'xl:pl-2.5' : ''}`}><span className={`hidden shrink-0 xl:block ${onCellEdit ? 'mr-0.5' : 'mr-3'}`}>{lead}</span><div className="min-w-0 flex-1">{cell}</div></div> : cell}
                  </td>
                ) })}
                <td className="text-right sticky right-0 z-[1] bg-white dark:bg-navy-900 [[data-fade-right]_&]:shadow-[-8px_0_12px_-6px_rgba(15,23,42,0.22)] [tr:hover>&]:bg-[#f4f6fb] dark:[tr:hover>&]:bg-[#1f253c]">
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
        {showMore}
        {onCellEdit && !isMobile && filtered.length > 0 && (
          <div className="px-5 pb-4 pt-2 text-xs text-slate-500 dark:text-slate-400">
            {t('common.inlineEditHint')}
          </div>
        )}
      </div>
      )}

      {isMobile && embedded && !listEmpty && !isLoading && <button type="button" className="text-btn" onClick={openCreate} data-kbd="new"><Plus size={16} aria-hidden /> {t('common.addNew')}</button>}

      {/* Phones: the same words looked for in everything (clients, invoices,
          deliveries…), which this page's search doesn't cover. */}
      {isMobile && !embedded && query.trim() && !isLoading && (
        <button type="button" onClick={() => openJumpTo(query.trim())} className="tap mt-2 w-full gap-2 text-left text-sm font-medium text-navy-600 dark:text-navy-200">
          <Search size={16} aria-hidden className="shrink-0" /> <span className="min-w-0 truncate">{t('common.searchEverything', { query: query.trim() })}</span>
        </button>
      )}

      {/* Modal */}
      {modalOpen && (
        <Modal title={formTitle(editing)} onClose={closeModal} size={formSize}>
          {renderForm(editing, closeModal)}
        </Modal>
      )}

      {/* Phones: a row's details and actions, where it has no page for them. */}
      {sheetRow && (() => {
        // The row as it is now: after an action in the sheet (Tandai lunas)
        // the list refreshes, and the sheet shows the new status.
        const row = data.find(r => r.id === sheetRow.id) ?? sheetRow
        const details = columns.filter(c => c !== titleCol && c.card !== 'hide' && c.header)
        const value = (c: Column<T>) => c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? '—')
        return (
          <RowSheet
            title={titleOf(row)}
            onClose={() => setSheetRow(null)}
            paper={paperLabel && rowHref ? { label: paperLabel, open: () => navigate(rowHref(row)) } : undefined}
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
