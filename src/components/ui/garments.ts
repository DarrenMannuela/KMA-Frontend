import type { PictureName } from '@/components/ui/pictures'

/** The words an item's name can hold, most telling first: "TOPI CHEF" is a
 *  chef's hat before it's a hat, "CELANA PANJANG KAIN" trousers and not cloth. */
const NAMES: [RegExp, PictureName][] = [
  [/\b(TOPI|HAT)\b.*\b(CHEF|KOKI)\b|\bCHEF HAT\b|\bTOQUE\b/, 'chefHat'],
  [/\b(TOPI|CAP|HAT|BERET|PECI|BUCKET)\b/, 'cap'],
  [/\b(APRON|CELEMEK)\b/, 'apron'],
  [/\b(CELANA|PANTS?|TROUSERS?|JEANS|LEGGING|JOGGER)\b/, 'trousers'],
  [/\b(ROK|SKIRT)\b/, 'skirt'],
  [/\b(ROMPI|VEST)\b/, 'vest'],
  [/\b(KEMEJA|JAKET|JACKET|BAJU|COAT|ATASAN)\b.*\b(CHEF|KOKI)\b|\bCHEF (JACKET|COAT)\b/, 'chefJacket'],
  [/\b(JAKET|JACKET|HOODIE|SWEATER|JAS|BLAZER|COAT|PARKA|WINDBREAKER|ALMAMATER)\b/, 'jacket'],
  [/\b(POLO|LACOSTE|WANGKI)\b/, 'polo'],
  [/\b(KAOS|KAUS|T-?SHIRT|TEE|OBLONG|JERSEY|SINGLET)\b/, 'tshirt'],
  [/\b(DASI|TIE|SCARF|SYAL|SLAYER)\b/, 'tie'],
  [/\b(DRESS|DASTER|GAMIS|GAUN|KEBAYA|TUNIK|ABAYA)\b/, 'dress'],
  [/\b(TAS|TOTE|TOTEBAG|BAG|POUCH)\b/, 'bag'],
  [/\bBATIK\b/, 'batik'],
  [/\b(KEMEJA|SHIRT|SERAGAM|PDH|PDL|BLOUSE|BLUS|BAJU|WEARPACK|SCRUB|UNIFORM)\b/, 'shirt'],
  [/\b(HANDUK|TOWEL|SPREI|TAPLAK|NAPKIN|SERBET|SELIMUT|KAIN|LAP|MASKER)\b/, 'fabric'],
]

/** The picture for an item, from its name. */
export function garmentOf(name: string | null | undefined): PictureName {
  const n = (name ?? '').toUpperCase()
  return NAMES.find(([words]) => words.test(n))?.[1] ?? 'hanger'
}

/** The picture for an order (or a trip): what most of its pieces are. */
export function mostlyOf(items: { item_name: string; amount: number }[]): PictureName {
  const pcs = new Map<PictureName, number>()
  for (const i of items) { const k = garmentOf(i.item_name); pcs.set(k, (pcs.get(k) ?? 0) + i.amount) }
  return [...pcs].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'hanger'
}
