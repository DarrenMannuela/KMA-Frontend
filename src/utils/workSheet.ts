import type { Item, SupplierDesign } from '@/types'
import { designFromText } from '@/data/designs'

/* What an order's work sheet (SPK) shows, worked out from the order. */

/** Where a size sits from small to large: S, M, L, XXL, 2XL, 32. A size that
 *  isn't one of those (ALL SIZE, CUSTOM) comes last. */
function sizeRank(size: string): number {
  const s = size.replace(/\s+/g, '').toUpperCase()
  if (/^\d+([.,]\d+)?$/.test(s)) return 1000 + Number(s.replace(',', '.'))
  if (s === 'M') return 0
  const m = /^(?:(\d+)X|(X*))([SL])$/.exec(s)
  if (!m) return Infinity
  const x = m[1] ? Number(m[1]) : m[2].length
  return m[3] === 'S' ? -1 - x : 1 + x
}

export interface WorkItem { name: string; sizes: { size: string; qty: number }[]; total: number }

/** An order's items by name, each with how many of every size, small to
 *  large. The same size at two prices is one column: the workshop makes one
 *  pile of them. */
export function workItems(items: Item[]): WorkItem[] {
  const out = new Map<string, WorkItem>()
  for (const it of items) {
    const key = it.item_name.trim().toUpperCase()
    const w = out.get(key) ?? { name: it.item_name, sizes: [], total: 0 }
    const size = (it.size ?? '').trim()
    const col = w.sizes.find(s => s.size === size)
    if (col) col.qty += it.amount
    else w.sizes.push({ size, qty: it.amount })
    w.total += it.amount
    out.set(key, w)
  }
  for (const w of out.values()) {
    w.sizes.sort((a, b) => { const x = sizeRank(a.size), y = sizeRank(b.size); return x === y ? 0 : x - y })
  }
  return [...out.values()]
}

/** The designs an order's Kas Bon lines name: what's already being paid for
 *  is what gets stitched or printed. */
export function designsOnKasBon(orderId: string, lines: { order_id: string | null; supplier_id: number; material_name: string }[], designs: SupplierDesign[]): SupplierDesign[] {
  const found = new Map<number, SupplierDesign>()
  for (const l of lines) {
    if (l.order_id !== orderId) continue
    const d = designFromText(designs, l.supplier_id, l.material_name)
    if (d) found.set(d.id, d)
  }
  return [...found.values()]
}
