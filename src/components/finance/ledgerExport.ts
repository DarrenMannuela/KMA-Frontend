import type { BuktiKasRow, Order, Supplier } from '@/types'
import { buildXlsx, downloadBlob, type SheetSpec } from '@/utils/xlsx'
import { CATEGORY_LABELS } from '@/constants/supplierCategories'
import { orderLabel, type LedgerRow } from './ledgerModel'
import { localDay, shortMonthLabel } from '@/utils/MonthUtils'
import i18n from '@/i18n/config'

// Column names follow the app's language (they were always English).
const h = (key: string) => i18n.t(`reports.${key}`)

/** A sheet of production or operation lines, with a totals row. */
export function ledgerSheet(name: string, rows: LedgerRow[], suppliers: Supplier[], orders: Order[]): SheetSpec {
  const kind = rows[0]?.kind ?? 'production'
  const supplier = (id: number) => suppliers.find(s => s.id === id)
  const total = rows.reduce((n, r) => n + r.total, 0)
  if (kind === 'production') {
    return {
      name,
      columns: [
        { header: 'Kas Bon' }, { header: h('date'), kind: 'date', width: 12 }, { header: h('description') },
        { header: 'Bahan' }, { header: h('supplier') }, { header: h('supplierType') },
        { header: h('qty'), kind: 'number', width: 8 }, { header: h('unit'), width: 8 },
        { header: h('price'), kind: 'money', width: 14 }, { header: h('total'), kind: 'money', width: 15 }, { header: h('order') },
      ],
      rows: rows.map(r => {
        const s = supplier(r.supplier_id)
        return [r.header_id, localDay(r.date), r.description, r.name, s?.supplier_name ?? '',
          s ? CATEGORY_LABELS[s.supplier_category] : '', r.qty, r.unit, r.price, r.total, orderLabel(orders, r.order_id)]
      }),
      totals: { 0: h('total'), 9: total },
    }
  }
  return {
    name,
    columns: [
      { header: 'Kas Bon' }, { header: h('date'), kind: 'date', width: 12 }, { header: h('description') },
      { header: h('category') }, { header: h('item') }, { header: h('price'), kind: 'money', width: 15 }, { header: h('order') },
    ],
    rows: rows.map(r => [r.header_id, localDay(r.date), r.description, r.category, r.name, r.price, orderLabel(orders, r.order_id)]),
    totals: { 0: h('total'), 5: total },
  }
}

/** The Bukti Kas lines given, with a totals row. */
export function buktiKasSheet(rows: BuktiKasRow[], orders: Order[]): SheetSpec {
  return {
    name: 'Bukti Kas',
    columns: [
      { header: 'Bukti Kas' }, { header: h('date'), kind: 'date', width: 12 }, { header: h('description') },
      { header: h('receivedFor') }, { header: h('amount'), kind: 'money', width: 15 }, { header: h('order') },
      // Which lines pay an invoice: those count as that invoice's cash
      // in the summary, not again on their own (the totals couldn't be
      // matched without it).
      { header: h('paysInvoice') },
    ],
    rows: rows.map(b => [b.header_id, localDay(b.date), b.description, b.item_description, b.price, orderLabel(orders, b.order_id), b.invoice_id ?? '']),
    totals: { 0: h('total'), 4: rows.reduce((n, b) => n + b.price, 0) },
  }
}

/** A year's costs by supplier and by category, a column per month. */
export function costsByMonthSheet(year: number, costs: LedgerRow[], suppliers: Supplier[]): SheetSpec {
  const by = new Map<string, { kind: string; name: string; months: number[] }>()
  for (const c of costs) {
    const d = localDay(c.date)
    if (d.slice(0, 4) !== String(year)) continue
    const bahan = c.kind === 'production'
    const key = `${c.kind}|${bahan ? c.supplier_id : c.category}`
    let row = by.get(key)
    if (!row) {
      row = {
        kind: bahan ? 'Bahan' : h('operations'),
        name: bahan ? suppliers.find(s => s.id === c.supplier_id)?.supplier_name ?? h('noSupplier') : c.category,
        months: Array<number>(12).fill(0),
      }
      by.set(key, row)
    }
    row.months[Number(d.slice(5, 7)) - 1] += c.total
  }
  const sum = (m: number[]) => m.reduce((n, v) => n + v, 0)
  const rows = [...by.values()].sort((a, b) => (a.kind === b.kind ? sum(b.months) - sum(a.months) : a.kind === 'Bahan' ? -1 : 1))
  const totals: Record<number, string | number> = { 0: h('total'), 14: rows.reduce((n, r) => n + sum(r.months), 0) }
  for (let m = 0; m < 12; m++) totals[m + 2] = rows.reduce((n, r) => n + r.months[m], 0)
  return {
    name: i18n.t('reports.costsByMonthSheet', { year }),
    columns: [
      { header: h('type'), width: 13 }, { header: `${h('supplier')} / ${h('category')}` },
      ...Array.from({ length: 12 }, (_, m) => ({ header: shortMonthLabel(m), kind: 'money' as const, width: 14 })),
      { header: h('total'), kind: 'money', width: 15 },
    ],
    rows: rows.map(r => [r.kind, r.name, ...r.months.map(v => v || null), sum(r.months)]),
    totals,
  }
}

export function exportLedger(filename: string, sheets: SheetSpec[]) {
  downloadBlob(buildXlsx(sheets), filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}
