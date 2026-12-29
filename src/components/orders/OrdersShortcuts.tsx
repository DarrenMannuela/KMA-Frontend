import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PictureTile } from '@/components/ui/PictureTile'
import { ORDER_PAGES } from '@/components/orders/orderPages'

/** The pages beside Orders, on a phone: a picture for each at the top of it,
 *  in the colour of the page it opens. */
export function OrdersShortcuts() {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('sidebar.ordersGroup')} data-shortcuts className="grid grid-cols-4 gap-2 pt-1">
      {ORDER_PAGES.map(p => (
        <Link key={p.to} to={p.to}
          className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl bg-white px-0.5 pb-2.5 pt-3 text-center text-xs font-semibold text-navy-900 shadow-soft outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-navy-500 motion-reduce:transition-none dark:bg-navy-900 dark:text-white dark:shadow-none dark:focus-visible:ring-gold-400 [@media(max-width:359px)]:text-[0.6875rem]">
          <PictureTile name={p.picture} look={p.look} size={46} />
          {t(p.labelKey)}
        </Link>
      ))}
    </nav>
  )
}
