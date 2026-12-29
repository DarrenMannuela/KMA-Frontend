import type { PictureName } from '@/components/ui/pictures'
import type { TileLook } from '@/components/ui/tileLook'
import type { SupplierCategory } from '@/types'

/** A cost's picture and the colour behind it. Red is left out: it's for what's
 *  late or lost. */
export interface CostLook { picture: PictureName; look: TileLook }

const cost = (picture: PictureName, look: TileLook): CostLook => ({ picture, look })

/** The words a bought material can hold, most telling first: "BENANG BORDIR"
 *  is thread before it's embroidery. */
const BOUGHT: [RegExp, CostLook][] = [
  [/\b(BENANG|THREAD)\b/, cost('thread', 'violet')],
  [/\b(KANCING|BUTTON|SNAP)\b/, cost('button', 'navy')],
  [/\b(RES?LETING|RITSLETING|RESTLETING|ZIPPER|YKK)\b/, cost('zipper', 'sage')],
  [/\b(LABEL|TAG|HANG ?TAG|MEREK)\b/, cost('tag', 'gold')],
  [/\b(PLASTIK|POLYBAG|DUS|KARDUS|BOX|PACKING|PACKAGING|LAKBAN)\b/, cost('box', 'sand')],
  [/\b(BORDIR|EMBROIDERY)\b/, cost('embroidery', 'gold')],
  [/\b(SABLON|DTF|DTG|SUBLIM|PRINT|PRINTING|PLASTISOL|RUBBER)\b/, cost('print', 'violet')],
  [/\b(JAHIT|MAKLOON|MAKLUN|CMT|OBRAS|POTONG|CUTTING)\b/, cost('scissors', 'sage')],
  [/\b(ONGKIR|ONGKOS|KIRIM|EKSPEDISI)\b/, cost('truck', 'navy')],
]

const SUPPLIER: Record<SupplierCategory, CostLook> = {
  embroidery: cost('embroidery', 'gold'),
  sablon: cost('print', 'violet'),
  merchandise_supplier: cost('bag', 'sand'),
  uniform_supplier: cost('fabric', 'sky'),
  general_supplier: cost('shop', 'sage'),
}

/** What a supplier sells. */
export const supplierLook = (category: SupplierCategory | undefined): CostLook => SUPPLIER[category ?? 'general_supplier'] ?? SUPPLIER.general_supplier

/** A bought material: by its name, else by who it's from (a logo from a bordir
 *  shop); anything else is fabric. */
export function materialLook(name: string, category?: SupplierCategory): CostLook {
  const n = name.toUpperCase()
  const named = BOUGHT.find(([words]) => words.test(n))?.[1]
  if (named) return named
  return category === 'embroidery' || category === 'sablon' || category === 'merchandise_supplier' ? SUPPLIER[category] : SUPPLIER.uniform_supplier
}

const PAID: [RegExp, CostLook][] = [
  [/\b(GAJI|UPAH|LEMBUR|THR|BONUS|HONOR|KARYAWAN|PENJAHIT)\b/, cost('wage', 'sage')],
  [/\b(LISTRIK|PLN|TOKEN)\b/, cost('bulb', 'gold')],
  [/\b(AIR|PDAM|GALON)\b/, cost('drop', 'sky')],
  [/\b(TRANSPORT|TRANSPORTASI|ONGKIR|ONGKOS|KIRIM|KURIR|OJEK|GOJEK|GRAB|BENSIN|BBM|SOLAR|PARKIR|TOL|EKSPEDISI)\b/, cost('truck', 'navy')],
  [/\b(SEWA|KONTRAK|KONTRAKAN|RUKO)\b/, cost('key', 'sand')],
  [/\b(KONSUMSI|MAKAN|MINUM|SNACK|KATERING|CATERING|KOPI)\b/, cost('meal', 'violet')],
  [/\b(INTERNET|WIFI|PULSA|TELEPON|TELP|TELKOM|INDIHOME|KUOTA)\b/, cost('phone', 'sky')],
  [/\b(SERVIS|SERVICE|PERBAIKAN|REPARASI|PERAWATAN|MAINTENANCE|SPAREPART|MESIN)\b/, cost('wrench', 'navy')],
  [/\b(ATK|KANTOR|KERTAS|FOTOKOPI|FOTOCOPY|TINTA)\b/, cost('quote', 'gold')],
  [/\b(PAJAK|PPN|PPH|BPJS|ADMIN|BANK|IZIN|ASURANSI|IURAN)\b/, cost('invoice', 'violet')],
  [/\b(PLASTIK|PACKING|DUS|KARDUS|LAKBAN)\b/, cost('box', 'sand')],
]
const paid = (words: string) => PAID.find(([re]) => re.test(words.toUpperCase()))?.[1]

/** A running cost: by its category; one that says little ("LAIN-LAIN") by what
 *  was written beside it. */
export const expenseLook = (category: string, name = ''): CostLook => paid(category) ?? paid(name) ?? cost('cash', 'sand')
