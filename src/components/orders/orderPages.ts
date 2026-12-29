import type { PictureName } from '@/components/ui/pictures'
import type { TileLook } from '@/components/ui/tileLook'

/** What the phone's Orders page opens besides orders: a picture and a colour
 *  for each, on its shortcut and at the top of its page. */
export const ORDER_PAGES = [
  { to: '/quotations', labelKey: 'sidebar.quotations', picture: 'quote', look: 'gold' },
  { to: '/items', labelKey: 'sectionShort.items', picture: 'shirt', look: 'navy' },
  { to: '/invoice', labelKey: 'sidebar.invoice', picture: 'invoice', look: 'violet' },
  { to: '/clients', labelKey: 'sidebar.clients', picture: 'building', look: 'sage' },
] as const satisfies readonly { to: string; labelKey: string; picture: PictureName; look: TileLook }[]
