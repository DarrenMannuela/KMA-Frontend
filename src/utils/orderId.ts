/** "012" is order 012/KMA/26 when that's the one order it can be (this
 *  year's, if other years have a 012 too); it used to be refused as an
 *  order that doesn't exist. Anything else comes back as typed (trimmed). */
export function fullOrderId(typed: string, orders: { id: string }[]) {
  const v = typed.trim()
  if (!v || orders.some(o => o.id === v)) return v
  const hits = orders.filter(o => o.id.startsWith(v + '/'))
  if (hits.length === 1) return hits[0].id
  const yy = `/${String(new Date().getFullYear()).slice(2)}`
  const thisYear = hits.filter(o => o.id.endsWith(yy))
  return thisYear.length === 1 ? thisYear[0].id : v
}

/** A client's PO number with what it is in front, unless it says so itself
 *  ("PO-0007" isn't "PO PO-0007"). */
export function poName(po: string): string {
  return /^p\.?o\b/i.test(po.trim()) ? po : `PO ${po}`
}
