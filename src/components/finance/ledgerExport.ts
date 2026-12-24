import type { Order, Supplier } from '@/types'
import { buildXlsx, downloadBlob, type SheetSpec } from '@/utils/xlsx'
import { CATEGORY_LABELS } from '@/constants/supplierCategories'
import { orderLabel, type LedgerRow } from './ledgerModel'
import { localDay } from '@/utils/MonthUtils'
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

export function exportLedger(filename: string, sheets: SheetSpec[]) {
  downloadBlob(buildXlsx(sheets), filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}
