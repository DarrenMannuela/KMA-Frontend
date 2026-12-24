/** Helpers for thousands-grouped number inputs, keeping the state a plain
 *  digit string so the field can be emptied while typing. Fields in the app
 *  group with dots ("10.000", groupDigits), as every amount on screen is
 *  written ("Rp 10.000"); the invoice paper groups with commas ("10,000",
 *  formatThousands), as KMA's own invoices always have. */

/** Strips everything but digits — turns a comma-formatted display value back
 *  into the raw string that should actually be kept in state. */
export function stripCommas(value: string): string {
  return value.replace(/[^\d]/g, '')
}

const DECIMAL_TAIL = /[.,]\d{1,2}\s*$/

/** The digits of an amount pasted in with a decimal part, which is dropped:
 *  "1.500.000,50" and "1,500,000.50" are Rp 1.500.000 (no cents in rupiah
 *  here). Keeping every digit made the first 150.000.050, a hundred times
 *  too much. Null when there's no decimal part ("Rp 85.000"), so the field
 *  takes the paste as before. Only for a paste: while typing, "8.50" is a
 *  digit being deleted from "8.500". */
export function pastedAmountDigits(text: string): string | null {
  const s = text.trim()
  if (DECIMAL_TAIL.test(s)) return s.replace(DECIMAL_TAIL, '').replace(/\D/g, '')
  // Grouped with commas, as the invoice paper writes it ("1,500,000"): a
  // field grouped with dots took the first comma as the decimal one, and
  // the paste became Rp 1.
  return COMMA_GROUPED.test(s) ? s.replace(/\D/g, '') : null
}
const COMMA_GROUPED = /^(?:(?:rp|idr)\.?\s*)?\d{1,3}(?:,\d{3})+$/i

/** An amount field's onPaste (see pastedAmountDigits): `set` gets the digits. */
export const onAmountPaste = (set: (digits: string) => void) => (e: { clipboardData: DataTransfer; preventDefault: () => void }) => {
  const digits = pastedAmountDigits(e.clipboardData.getData('text'))
  if (digits == null) return
  e.preventDefault()
  set(digits)
}

/** Adds thousands separators for display, e.g. "10000" -> "10,000".
 *  Takes the raw digit string (not a parsed Number) so it works correctly
 *  mid-typing and doesn't reintroduce leading-zero/NaN issues. */
export function formatThousands(value: string): string {
  const digits = stripCommas(value)
  if (!digits) return ''
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** Adds thousands dots for a field in the app, e.g. "10000" -> "10.000",
 *  matching "Rp 10.000" wherever the amount is shown. */
export function groupDigits(value: string): string {
  const digits = stripCommas(value)
  if (!digits) return ''
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
