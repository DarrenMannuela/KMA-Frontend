// ─── Matches dto/Orders.go ────────────────────────────────────────────────────
export interface Order {
  id: string          // e.g. "001/KMA/25"
  client_id: number | null   // FK → Client.id. Nullable so existing/one-off
                              // orders with only a free-text company still work.
  company: string | null     // Denormalized company name, snapshotted from the
                              // linked Client (or typed manually) at order time —
                              // kept for display/printing even if the Client
                              // record is later renamed or removed.
  po_number: string | null
  date: string        // ISO date string
  /** The day the client needs it delivered by, if one was agreed. */
  deadline?: string | null
  /** The day it was delivered, marked by hand (null/absent = not yet).
   *  Making a DO or Surat Jalan doesn't set it. */
  delivered_at?: string | null
  /** Set while the order is cancelled (null/absent = active), with the
   *  reason given, if any. Its unpaid invoices are "cancelled" with it. */
  cancelled_at?: string | null
  cancel_reason?: string | null
  /** What the workshop should know, on its work sheet (SPK). */
  work_notes?: string | null
  /** The bordir and sablon designs on its work sheet, by SupplierDesign id.
   *  null: nobody chose, so it shows the ones its Kas Bon lines name. */
  work_designs?: number[] | null
}

// ─── Matches dto/Items.go ─────────────────────────────────────────────────────
// Note: order_id is a string in the OpenAPI spec (e.g. "001/KMA/25")
export interface Item {
  id: number
  order_id: string    // matches Orders.id — string ID like "001/KMA/25"
  item_name: string
  size: string | null
  amount: number
  price: number
  sub_total: number
}

// ─── Request / Create DTOs ────────────────────────────────────────────────────
/** A repeat order is made with its items in one go: all saved, or nothing. */
export type CreateOrderRequest = Order & {
  items?: Omit<Item, 'id' | 'order_id' | 'sub_total'>[]
  /** The quotation it came from, which is marked as having become it. */
  quotation_id?: string
}
export type UpdateOrderRequest = Partial<Order>

export type CreateItemRequest = Omit<Item, 'id'>
export type UpdateItemRequest = Partial<CreateItemRequest>
