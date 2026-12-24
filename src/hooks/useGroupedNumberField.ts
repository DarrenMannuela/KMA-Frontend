import { useLayoutEffect, useRef, useState } from 'react'
import { groupDigits, stripCommas, pastedAmountDigits } from '@/utils/NumberFormat'

/** A number typed with its digits grouped as it's typed ("85.000"), the
 *  caret kept in place while the separators come and go (by restoring how
 *  many digits are to its left). Grouped with dots, the way the app writes
 *  rupiah everywhere else on screen ("Rp 85.000"); the invoice's own cells
 *  pass `formatThousands` to keep the paper's "85,000". */
export function useGroupedNumberField(value: number, onValueChange: (n: number) => void, format: (digits: string) => string = groupDigits) {
  const ref = useRef<HTMLInputElement>(null)
  const digitsBeforeCaret = useRef<number | null>(null)
  // Grouped with dots, a comma can only be the decimal one: "1.500.000,50"
  // typed is Rp 1.500.000, as when pasted. What follows the comma stays on
  // screen while typing (so the next digits aren't taken as more rupiah,
  // which made it 150.000.050) and goes when the field is left.
  const decimalComma = format === groupDigits
  const [cents, setCents] = useState<string | null>(null)
  const display = (value ? format(String(value)) : (cents != null ? '0' : '')) + (cents ?? '')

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
    let comma = decimalComma ? raw.indexOf(',') : -1
    // A third digit after the comma makes it a thousands one ("85,000" typed
    // as on the invoice paper): Rp 85.000, not Rp 85 with its ",00" dropped.
    if (comma >= 0 && raw.slice(comma + 1).replace(/\D/g, '').length >= 3) comma = -1
    const whole = comma < 0 ? raw : raw.slice(0, comma)
    setCents(comma < 0 ? null : ',' + raw.slice(comma + 1).replace(/\D/g, '').slice(0, 2))
    digitsBeforeCaret.current = comma >= 0 && caretPos > comma ? null : (raw.slice(0, caretPos).match(/\d/g) ?? []).length
    onValueChange(Number(stripCommas(whole)) || 0)
  }
  const onBlur = () => setCents(null)

  // A pasted "1.500.000,50" is Rp 1.500.000 (see pastedAmountDigits).
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const digits = pastedAmountDigits(e.clipboardData.getData('text'))
    if (digits == null) return
    e.preventDefault()
    setCents(null)
    digitsBeforeCaret.current = digits.length
    onValueChange(Number(digits) || 0)
  }

  return { ref, display, onChange, onPaste, onBlur }
}
