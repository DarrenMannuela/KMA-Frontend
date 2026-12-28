import { useIsMobile } from './useIsMobile'
import { niceName } from '@/utils/niceName'

const asTyped = (text: string | null | undefined) => text ?? ''

/** How a stored name is shown here: in ordinary writing on a phone, as typed
 *  (capitals) on a computer, whose tables are edited in place. */
export function useName() {
  return useIsMobile() ? niceName : asTyped
}
