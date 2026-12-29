import { PictureTile } from '@/components/ui/PictureTile'
import { useSupplierCatalogues, supplierDesignHooks } from '@/hooks'
import { colorFromText } from '@/data/materialCatalogue'
import { designFromText } from '@/data/designs'
import type { Supplier } from '@/types'
import { DesignThumb } from './DesignPicker'
import { expenseLook, materialLook } from './costPictures'
import { supplierLabel, type LedgerRow } from './ledgerModel'

/** What a line is, as a picture: a bordir or sablon design's own photo, a
 *  material with its colour in the corner, or the kind of cost. */
export function LinePicture({ row, suppliers, size = 40 }: { row: Pick<LedgerRow, 'kind' | 'name' | 'supplier_id' | 'category'>; suppliers: Supplier[]; size?: number }) {
  const catalogues = useSupplierCatalogues()
  const { data: designs = [] } = supplierDesignHooks.useList()
  if (row.kind === 'operation') {
    const look = expenseLook(row.category, row.name)
    return <PictureTile name={look.picture} look={look.look} size={size} />
  }
  const colour = colorFromText(supplierLabel(suppliers, row.supplier_id), row.name, catalogues)
  const design = colour ? undefined : designFromText(designs, row.supplier_id, row.name)
  if (design?.photo_path) return <span aria-hidden className="block overflow-hidden rounded-[32%]" style={{ width: size, height: size }}><DesignThumb design={design} className="h-full w-full" /></span>
  const look = materialLook(row.name, suppliers.find(s => s.id === row.supplier_id)?.supplier_category)
  return (
    <span aria-hidden className="relative block">
      <PictureTile name={look.picture} look={look.look} size={size} />
      {colour && <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full ring-2 ring-white dark:ring-navy-900" style={{ background: colour.hex }} />}
    </span>
  )
}
