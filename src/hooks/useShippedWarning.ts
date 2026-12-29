import { useTranslation } from 'react-i18next'
import type { Item } from '@/types'
import { itemHooks } from './order'
import { deliveryHooks, deliveryItemHooks } from './delivery'

const keyOf = (i: { item_name: string; size?: string | null }) => `${i.item_name}|${i.size ?? ''}`

/** What to ask before an order's item is lowered, renamed or deleted
 *  (`next: null`) under what its DOs already carry: the invoice follows the
 *  order, so the client would be billed for less than was sent. `null` when
 *  there's nothing to ask. */
export function useShippedWarning() {
  const { t } = useTranslation()
  const { data: items = [] } = itemHooks.useList()
  const { data: deliveries = [] } = deliveryHooks.useList()
  const { data: lines = [] } = deliveryItemHooks.useList()

  return (item: Item, next: Partial<Pick<Item, 'item_name' | 'size' | 'amount' | 'order_id'>> | null): string | null => {
    const key = keyOf(item)
    // An order can list the same item and size twice, at two prices.
    const others = items.filter(i => i.order_id === item.order_id && i.id !== item.id && keyOf(i) === key).reduce((n, i) => n + i.amount, 0)
    const after = next && { ...item, ...next }
    const left = others + (after && after.order_id === item.order_id && keyOf(after) === key ? after.amount : 0)
    if (left >= others + item.amount) return null
    const own = new Set(deliveries.filter(d => d.order_id === item.order_id).map(d => d.id))
    const sent = lines.filter(l => own.has(l.delivery_id) && keyOf(l) === key)
    const shipped = sent.reduce((n, l) => n + l.amount, 0)
    if (shipped <= left) return null
    const ids = [...new Set(sent.map(l => l.delivery_id))]
    return t(left ? 'shipped.less' : 'shipped.gone', {
      name: `${item.item_name}${item.size ? ` ${item.size}` : ''}`,
      shipped, left,
      docs: ids.length > 2 ? t('shipped.andMore', { ids: ids.slice(0, 2).join(', '), count: ids.length - 2 }) : ids.join(', '),
    })
  }
}
