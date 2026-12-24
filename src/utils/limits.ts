import i18n from '@/i18n/config'

/** The backend's limits on an order item (see the KMA backend's helper.go),
 *  checked here too so a slip shows under the field instead of after
 *  saving. Under them every total stays exact in the browser. */
export const MAX_QTY = 1_000_000
export const MAX_UNIT_PRICE = 1_000_000_000

/** A document number (order, invoice, delivery, Bukti Kas) as the backend
 *  takes it (helper.go's docIDPattern): letters, digits, spaces and
 *  . / _ ( ) -, spaces only inside. For an input's `pattern`, so a slip
 *  ("AGT4 #1?x%") is told under the field instead of after saving. */
export const DOC_ID_PATTERN = String.raw`\s*[A-Za-z0-9.\/_\(\)\-]([A-Za-z0-9 .\/_\(\)\-]*[A-Za-z0-9.\/_\(\)\-])?\s*`

/** Why an item's quantity and price can't be saved, or null. Worded like the
 *  server's own message, translated the same way. */
export function itemNumbersProblem(amount: number, price: number): string | null {
  if (!(amount >= 1 && amount <= MAX_QTY)) return i18n.t('serverErrors.badQty')
  if (!(price >= 0 && price <= MAX_UNIT_PRICE)) return i18n.t('serverErrors.badPrice')
  return null
}
