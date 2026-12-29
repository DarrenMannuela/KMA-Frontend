import { useState, useRef, useEffect, useLayoutEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'

interface SelectOption {
  value: string | number
  label: string
}

interface EditableCellProps {
  // The real type is picked at runtime by the `type` prop below (text/date
  // give a string, number gives a number, select gives a SelectOption's
  // value), not by a compile-time generic — a caller can't pass `type` and
  // `value` as independently-typed props any other way without a larger
  // discriminated-union rewrite of every call site. `any` is deliberate here.
  /* eslint-disable @typescript-eslint/no-explicit-any */
  value: any
  type?: 'text' | 'number' | 'select' | 'date'
  options?: SelectOption[]
  onSave: (val: any) => void
  format?: (val: any) => React.ReactNode
  /* eslint-enable @typescript-eslint/no-explicit-any */
  placeholder?: string
  /** Suggestions shown in a <datalist> (type="text" only); new values are still allowed. */
  suggestions?: string[]
  /** Allow a single decimal point while typing (e.g. quantities like "2.5
   *  meter"). Digits-only stays the default for whole-number fields. */
  allowDecimal?: boolean
  /** Force text input to uppercase as it's typed — for alphanumeric IDs
   *  (e.g. Kas Bon IDs) where "01/kb/26" and "01/KB/26" should read as the
   *  same value rather than silently diverging. Only applies to type="text". */
  uppercase?: boolean
  /** Registers the cell's focusable node (display div or input) for arrow-key navigation. */
  cellRef?: (el: HTMLElement | null) => void
  /** -1 for a cell in a roving grid (see useRovingCells); 0 by default. */
  tabIndex?: number
  /** Called to move focus to a neighboring cell: (rowDelta, colDelta), e.g.
   *  (0, 1) for "one cell right". SpreadsheetView owns the actual grid and
   *  resolves this into a .focus() call on the target cell. */
  onNavigate?: (rowDelta: number, colDelta: number) => void
  /** Ctrl+D or Ctrl+Enter while typing: the grid puts what was typed in this
   *  cell and in the same column of every selected line, as one change. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- same runtime-typed value as `value` above
  onFill?: (val: any) => void
}

export function EditableCell({
  value: initialValue,
  type = 'text',
  options,
  onSave,
  format,
  placeholder,
  suggestions,
  allowDecimal = false,
  uppercase = false,
  cellRef,
  tabIndex = 0,
  onNavigate,
  onFill,
}: EditableCellProps) {
  const { t } = useTranslation()
  const [isEditing, setIsEditing] = useState(false)
  const [val, setVal] = useState(initialValue)
  // `T | null` keeps .current assignable, which the cellRef callbacks below need.
  const inputRef = useRef<HTMLInputElement | null>(null)
  const selectRef = useRef<HTMLSelectElement | null>(null)
  const datalistId = useId()
  // Restores the caret after each change: a controlled input otherwise jumps it
  // to the end when typing in the middle of the text.
  const caretPos = useRef<number | null>(null)

  useEffect(() => { setVal(initialValue) }, [initialValue])

  useEffect(() => {
    if (!isEditing) return
    if (type === 'select') selectRef.current?.focus()
    else {
      inputRef.current?.focus()
      if (!seeded.current) inputRef.current?.select()
    }
  }, [isEditing, type])

  useLayoutEffect(() => {
    if (isEditing && type !== 'select' && caretPos.current != null && inputRef.current) {
      inputRef.current.setSelectionRange(caretPos.current, caretPos.current)
    }
  }, [val, isEditing, type])

  // One edit saves once: Enter commits, and the blur that follows when the
  // input goes away must not save the same edit a second time.
  const committed = useRef(false)
  // Entering edit by click/Enter/F2 selects the text so typing replaces it,
  // like a spreadsheet; entering by typing starts from that keystroke.
  const seeded = useRef(false)
  const startEditing = (seed?: string) => {
    committed.current = false
    seeded.current = seed !== undefined
    if (seed !== undefined) setVal(seed)
    setIsEditing(true)
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- same runtime-typed value as EditableCellProps above
  const parse = (raw: any) => {
    // A <select> returns strings; use the matching option's own value so numeric
    // fields (supplier_id) stay numbers.
    let value = raw
    if (type === 'number') {
      value = Number(raw)
      // Typing just "." (allowDecimal) or clearing the field produces
      // NaN, which JSON.stringify serializes as null — revert instead of
      // committing an unparseable quantity/price.
      if (!Number.isFinite(value)) value = initialValue
    } else if (type === 'select' && options) {
      const matched = options.find(o => String(o.value) === String(raw))
      // No match (e.g. the always-present blank "Select…" option) must not
      // fall through as the raw string — revert instead of blanking a
      // non-nullable field like supplier_id/unit.
      value = matched ? matched.value : initialValue
    }
    return value
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- same runtime-typed value as EditableCellProps above
  const commit = (raw: any) => {
    if (committed.current) return
    committed.current = true
    setIsEditing(false)
    const value = parse(raw)
    if (value !== initialValue && !(value === '' && (initialValue === null || initialValue === undefined))) {
      onSave(value)
    }
  }

  // Numbers are typed in a text input (with a numeric keyboard) and filtered:
  // digits only, plus one "." when allowDecimal (2.5 meters).
  const handleChange = (raw: string, caret: number | null) => {
    if (type !== 'number') {
      caretPos.current = caret
      setVal(uppercase ? raw.toUpperCase() : raw)
      return
    }
    let cleaned = raw.replace(allowDecimal ? /[^\d.]/g : /[^\d]/g, '')
    if (allowDecimal) {
      const firstDot = cleaned.indexOf('.')
      if (firstDot !== -1) {
        cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '')
      }
    }
    setVal(cleaned)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (onFill && (e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'Enter' || e.key.toLowerCase() === 'd')) {
      e.preventDefault()
      e.stopPropagation()
      committed.current = true
      setIsEditing(false)
      onFill(parse(val))
      // Back on this cell once it's drawn again as text.
      requestAnimationFrame(() => onNavigate?.(0, 0))
      return
    }
    if (e.key === 'Enter') {
      // Commit-then-move-down mirrors Excel: Enter confirms the cell and
      // advances to the next row, same column (Shift+Enter goes up
      // instead) rather than just sitting in place.
      e.preventDefault()
      commit(val)
      onNavigate?.(e.shiftKey ? -1 : 1, 0)
      return
    }
    if (e.key === 'Escape') {
      // Cancels this edit only; marked handled so a surrounding dialog
      // doesn't take the same Escape as "close".
      e.preventDefault()
      committed.current = true
      setVal(initialValue)
      setIsEditing(false)
      // Still on this cell, so the arrow keys go on from it.
      requestAnimationFrame(() => onNavigate?.(0, 0))
      return
    }
    // Up/Down commit and move, like Enter. Left/Right keep moving the caret while
    // editing; a <select> keeps its own Up/Down.
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && type !== 'select') {
      e.preventDefault()
      commit(val)
      onNavigate?.(e.key === 'ArrowUp' ? -1 : 1, 0)
    }
  }

  // Fires on the non-editing display div — i.e. only when this cell is
  // focused but NOT currently being typed into.
  const handleDisplayKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    switch (e.key) {
      case 'ArrowUp':    e.preventDefault(); onNavigate?.(-1, 0); return
      case 'ArrowDown':  e.preventDefault(); onNavigate?.(1, 0); return
      case 'ArrowLeft':  e.preventDefault(); onNavigate?.(0, -1); return
      case 'ArrowRight': e.preventDefault(); onNavigate?.(0, 1); return
      case 'Enter':
      case 'F2':
        e.preventDefault(); startEditing(); return
    }
    // Shift+Space selects the row (as in Excel); it's the grid's to handle.
    if (e.key === ' ' && e.shiftKey) return
    // Typing on a selected cell starts editing with that keystroke, like Excel
    // (text and number cells).
    if ((type === 'text' || type === 'number') && e.key.length === 1) {
      let first = e.key
      if (type === 'number') {
        first = first.replace(allowDecimal ? /[^\d.]/g : /[^\d]/g, '')
        if (!first) return // first keystroke wasn't a usable digit — ignore, don't open edit mode on nothing
      } else if (uppercase) {
        first = first.toUpperCase()
      }
      e.preventDefault()
      startEditing(first)
    }
  }

  if (isEditing) {
    if (type === 'select') {
      return (
        <select
          ref={(el) => { selectRef.current = el; cellRef?.(el) }}
          value={val ?? ''}
          onChange={(e) => setVal(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full px-2 py-1 text-sm border-2 border-navy-400 rounded outline-none bg-white dark:bg-navy-900 dark:text-slate-100"
        >
          <option value="">{t('cells.select')}</option>
          {options?.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      )
    }

    return (
      <>
        <input
          ref={(el) => { inputRef.current = el; cellRef?.(el) }}
          type={type === 'number' ? 'text' : type}
          inputMode={type === 'number' ? (allowDecimal ? 'decimal' : 'numeric') : undefined}
          value={val ?? ''}
          // Date inputs don't support the selection API.
          onChange={(e) => handleChange(e.target.value, type === 'date' ? null : e.target.selectionStart)}
          onBlur={() => commit(val)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          list={suggestions && suggestions.length > 0 ? datalistId : undefined}
          className="w-full px-2 py-1 text-sm border-2 border-navy-400 rounded outline-none bg-white dark:bg-navy-900 dark:text-slate-100"
        />
        {suggestions && suggestions.length > 0 && (
          <datalist id={datalistId}>
            {suggestions.map(s => <option key={s} value={s} />)}
          </datalist>
        )}
      </>
    )
  }

  const isEmpty = initialValue === '' || initialValue === null || initialValue === undefined

  return (
    <div
      ref={cellRef}
      tabIndex={tabIndex}
      onClick={() => startEditing()}
      onKeyDown={handleDisplayKeyDown}
      // The dotted underline marks the cell editable on touch screens, where hover
      // doesn't exist; on a mouse/trackpad it only shows on hover, so a dense table
      // of many editable cells doesn't read as a grid of boxes at rest. The focus
      // border marks the active cell.
      className="group/cell relative px-2.5 py-1.5 min-h-[2rem] cursor-cell border border-transparent [border-bottom-style:dotted] [@media(hover:none)]:border-b-slate-200 dark:[@media(hover:none)]:border-b-navy-700 hover:border-slate-300 hover:bg-slate-50 hover:[border-bottom-style:solid] dark:hover:border-navy-600 dark:hover:bg-white/5 focus:outline-none focus:border-navy-400 focus:bg-navy-50/50 dark:focus:bg-navy-800/50 focus:[border-bottom-style:solid] transition-colors break-words"
    >
      {isEmpty
        ? placeholder != null
          ? <span className="text-slate-500 italic whitespace-nowrap dark:text-slate-400">{placeholder}</span>
          // No placeholder of its own: a faint dash at rest (a column of
          // "click to fill" read as clutter), the hint on hover or focus.
          : <>
              <span aria-hidden className="text-slate-300 group-hover/cell:invisible group-focus/cell:invisible dark:text-navy-600">—</span>
              {/* Over the dash, taking no room of its own: the hint used to
                  widen the column on hover, which could move the cell out from
                  under the pointer, back again, and so on, and lose the click. */}
              <span className="absolute inset-y-0 left-2.5 right-1 hidden items-center group-hover/cell:flex group-focus/cell:flex text-xs text-slate-500 italic dark:text-slate-400"><span className="truncate">{t('cells.clickToFill')}</span></span>
            </>
        : (format ? format(initialValue) : initialValue)}
    </div>
  )
}