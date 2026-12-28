import { useTranslation } from 'react-i18next'
import { groupDigits } from '@/utils/NumberFormat'

/** How much of an item is on a DO, under its name. It reads "shipped" only
 *  once the order is marked delivered: a DO is made before anything leaves. */
export function ShippedNote({ shipped, left, delivered }: { shipped: number; left: number; delivered: boolean }) {
  const { t } = useTranslation()
  const qty = (n: number) => groupDigits(String(n))
  const arrived = delivered && !left
  return (
    <span className={`block text-xs ${arrived ? 'text-green-700 dark:text-green-400' : 'text-slate-500 dark:text-slate-400'}`}>
      {left ? t('delivered.packedLeft', { onDo: qty(shipped), left: qty(left) })
        : arrived ? t('orders.detail.allShipped', { shipped: qty(shipped) })
        : t('delivered.allPacked', { onDo: qty(shipped) })}
    </span>
  )
}
