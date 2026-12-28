import type { Delivery, DeliveryItem, Item } from '@/types'
import { compareSizes } from '@/pages/client/catalogue/catalogueModel'

/** One item of an order as staff say it: its name once, then its sizes. A
 *  size that costs more (XXL) is a line of its own under the same name. */
export interface ContentGroup {
  name: string
  lines: { price: number; amount: number; subTotal: number; sizes: { size: string; amount: number }[] }[]
  ordered: number
  shipped: number
}

const lineKey = (name: string, size: string | null) => `${name}|${size ?? ''}`

/** An order's items grouped by name in the order they were added, with how
 *  much of each has been shipped (never more than was ordered of it). */
export function contentGroups(items: Item[], deliveryItems: DeliveryItem[]): ContentGroup[] {
  const sent = new Map<string, number>()
  for (const di of deliveryItems) sent.set(lineKey(di.item_name, di.size), (sent.get(lineKey(di.item_name, di.size)) ?? 0) + di.amount)
  const groups = new Map<string, ContentGroup>()
  for (const it of items) {
    let g = groups.get(it.item_name)
    if (!g) groups.set(it.item_name, g = { name: it.item_name, lines: [], ordered: 0, shipped: 0 })
    let line = g.lines.find(l => l.price === it.price)
    if (!line) g.lines.push(line = { price: it.price, amount: 0, subTotal: 0, sizes: [] })
    line.amount += it.amount
    line.subTotal += it.sub_total
    if (it.size) line.sizes.push({ size: it.size, amount: it.amount })
    g.ordered += it.amount
    // The same item and size at two prices shares what was shipped of it.
    const left = sent.get(lineKey(it.item_name, it.size)) ?? 0
    const here = Math.min(it.amount, left)
    g.shipped += here
    sent.set(lineKey(it.item_name, it.size), left - here)
  }
  for (const g of groups.values()) for (const l of g.lines) l.sizes.sort((a, b) => compareSizes(a.size, b.size))
  return [...groups.values()]
}

/** An order's deliveries, oldest first, with how many pieces each holds. */
export function contentDeliveries(orderId: string, deliveries: Delivery[], deliveryItems: DeliveryItem[]) {
  const own = deliveries.filter(d => d.order_id === orderId).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const lines = deliveryItems.filter(di => own.some(d => d.id === di.delivery_id))
  return { lines, deliveries: own.map(d => ({ delivery: d, pcs: lines.reduce((n, di) => di.delivery_id === d.id ? n + di.amount : n, 0) })) }
}

/** The item names in an order, each once. While searching, the ones that
 *  match come first, so the line shows why the order was found. */
export function itemNames(items: Item[], query = ''): string[] {
  const names = [...new Set(items.map(i => i.item_name))]
  const q = query.trim().toLowerCase()
  if (!q) return names
  const hit = (n: string) => n.toLowerCase().includes(q)
  return [...names.filter(hit), ...names.filter(n => !hit(n))]
}
