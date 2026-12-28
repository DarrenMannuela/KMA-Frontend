// ─── Matches dto/Quotation.go ────────────────────────────────────────────────
/** One offered line. They're saved as a whole with their quotation. */
export interface QuotationItem {
  item_name: string
  size: string
  amount: number
  price: number
}

/** A price offer (Surat Penawaran Harga) sent before there's an order. Where
 *  it stands is worked out from it (see utils/quotation). */
export interface Quotation {
  id: string            // e.g. "004/KMA/SPH/26"
  client_id: number | null
  company: string
  /** Who it's addressed to at the client (U.P.). */
  attention: string | null
  date: string
  valid_until: string | null
  /** The terms printed under the prices, a line each. */
  notes: string | null
  /** The client said no. */
  declined_at: string | null
  /** The order it became. */
  order_id: string | null
  updated_at: string
  items: QuotationItem[]
}

export type CreateQuotationRequest = Omit<Quotation, 'declined_at' | 'order_id' | 'updated_at'>
/** With `updated_at` (as it was read), a save over someone else's is refused. */
export type UpdateQuotationRequest = Partial<Omit<Quotation, 'order_id'>>
