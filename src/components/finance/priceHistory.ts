import { materialFromText, materialLabel, type SupplierCatalogue } from '@/data/materialCatalogue'
import type { TFunction } from 'i18next'
import { formatDateShort, localDay } from '@/utils/MonthUtils'
import { changeLabel } from '@/utils/changeLabel'
import { formatRp } from '@/utils/money'
import type { LedgerRow } from './ledgerModel'

// What each Bahan cost the last time it was bought, from the Kas Bon lines
// themselves: the sheet marks a line whose price went up (or down), and the
// Kas Bon form says the last price while a new one is typed.

/** One supplier's one material by one unit: a price per roll says nothing
 *  about one per yard. The colour is left out for a catalogue material, whose
 *  colours all share its price. */
function purchaseKey(supplierId: number, name: string, unit: string, catalogue: SupplierCatalogue | undefined): string {
  const material = catalogue ? materialFromText(catalogue, name) : undefined
  return `${supplierId}|${material ? materialLabel(material) : name.trim().toUpperCase()}|${unit}`
}

/** "05/KB/26" sorts after "04/KB/26" and after "99/KB/25". */
export function kasBonOrder(id: string): number {
  const m = id.match(/^(\d+)\/KB\/(\d+)$/)
  return m ? Number(m[2]) * 100000 + Number(m[1]) : -1
}

export interface PriceHistory {
  /** Line id → the purchase before it, for lines whose price then changed. */
  changed: Map<number, LedgerRow>
  /** The newest purchase up to `date`, or undefined if it was never bought.
   *  By this unit if there is one, else by whichever it was bought in: a new
   *  line says "yard" before anyone chose a unit. */
  last: (supplierId: number, name: string, unit: string, date: string) => LedgerRow | undefined
}

export function priceHistory(lines: LedgerRow[], catalogueOf: (supplierId: number) => SupplierCatalogue | undefined): PriceHistory {
  const keyOf = (supplierId: number, name: string, unit: string) => purchaseKey(supplierId, name, unit, catalogueOf(supplierId))
  // Each material's purchases, one entry per Kas Bon, oldest first.
  const bought = new Map<string, LedgerRow[][]>()
  const inOrder = lines
    .filter(r => r.kind === 'production' && r.price > 0 && r.name.trim())
    .map(r => ({ r, day: localDay(r.date), no: kasBonOrder(r.header_id) }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.no - b.no || a.r.header_id.localeCompare(b.r.header_id) || a.r.id - b.r.id)
  for (const { r } of inOrder) {
    const key = keyOf(r.supplier_id, r.name, r.unit)
    const list = bought.get(key)
    if (!list) bought.set(key, [[r]])
    else if (list[list.length - 1][0].header_id === r.header_id) list[list.length - 1].push(r)
    else list.push([r])
  }
  // Of one Kas Bon's lines, the one to compare with: the same colour if there
  // is one, else the last.
  const nearest = (kasBon: LedgerRow[], name: string) => kasBon.find(r => r.name === name) ?? kasBon[kasBon.length - 1]

  const changed = new Map<number, LedgerRow>()
  for (const kasBons of bought.values()) {
    for (let i = 1; i < kasBons.length; i++) {
      for (const r of kasBons[i]) {
        // Two prices on the last Kas Bon and this is one of them: no change.
        if (!kasBons[i - 1].some(p => p.price === r.price)) changed.set(r.id, nearest(kasBons[i - 1], r.name))
      }
    }
  }
  const units = [...new Set(inOrder.map(({ r }) => r.unit))]
  const lastIn = (supplierId: number, name: string, unit: string, date: string) => {
    const kasBons = bought.get(keyOf(supplierId, name, unit)) ?? []
    for (let i = kasBons.length - 1; i >= 0; i--) {
      if (!date || localDay(kasBons[i][0].date) <= date) return nearest(kasBons[i], name.trim().toUpperCase())
    }
    return undefined
  }
  return {
    changed,
    last: (supplierId, name, unit, date) => lastIn(supplierId, name, unit, date)
      ?? units.map(u => lastIn(supplierId, name, u, date)).filter(r => r != null)
        .sort((a, b) => localDay(b.date).localeCompare(localDay(a.date)))[0],
  }
}

/** How much a price moved, in words that fit a small mark: "6%", "3×", or the
 *  rupiah when it's under one percent. */
export function priceMove(now: number, before: number): { up: boolean; change: string } {
  const up = now > before
  const percent = Math.round((Math.abs(now - before) / before) * 100)
  return { up, change: percent >= 1 ? changeLabel(percent, up) : formatRp(Math.abs(now - before)) }
}

/** The same in full: "Naik 6% dari Rp 33.000 (12 Okt 2026, 08/KB/26)". */
export function priceMoveText(now: number, before: LedgerRow, t: TFunction): string {
  const { up, change } = priceMove(now, before.price)
  return t(up ? 'ledger.priceUp' : 'ledger.priceDown', { change, price: formatRp(before.price), date: formatDateShort(before.date), id: before.header_id })
}
