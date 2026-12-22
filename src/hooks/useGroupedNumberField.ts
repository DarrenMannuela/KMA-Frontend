import { useLayoutEffect, useRef } from 'react'
import { groupDigits, stripCommas } from '@/utils/NumberFormat'

/** A number typed with its digits grouped as it's typed ("85.000"), the
 *  caret kept in place while the separators come and go (by restoring how
 *  many digits are to its left). Grouped with dots, the way the app writes
 *  rupiah everywhere else on screen ("Rp 85.000"); the invoice's own cells
 *  pass `formatThousands` to keep the paper's "85,000". */
export function useGroupedNumberField(value: number, onValueChange: (n: number) => void, format: (digits: string) => string = groupDigits) {
  const ref = useRef<HTMLInputElement>(null)
  const digitsBeforeCaret = useRef<number | null>(null)
  const display = value ? format(String(value)) : ''

  useLayoutEffect(() => {
    if (!ref.current || digitsBeforeCaret.current == null) return
    let digits = 0
    let pos = display.length
    for (let i = 0; i < display.length; i++) {
      if (/\d/.test(display[i])) digits++
      if (digits === digitsBeforeCaret.current) { pos = i + 1; break }
    }
    if (digitsBeforeCaret.current === 0) pos = 0
    ref.current.setSelectionRange(pos, pos)
  }, [display])

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    const caretPos = e.target.selectionStart ?? raw.length
    digitsBeforeCaret.current = (raw.slice(0, caretPos).match(/\d/g) ?? []).length
    onValueChange(Number(stripCommas(raw)) || 0)
  }

  return { ref, display, onChange }
}
