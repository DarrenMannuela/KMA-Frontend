import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, Plus, Trash2, TrendingUp } from 'lucide-react'
import { EditableCell } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { garmentOf } from '@/components/ui/garments'
import { PhoneCard, PhoneList, PhoneRow } from '@/components/ui/phone'
import { PictureTile } from '@/components/ui/PictureTile'
import type { Sale } from '@/hooks/catalogue'
import type { ClientItem, ClientItemPrice } from '@/types'
import { formatRp } from '@/utils/money'
import { formatDateShort } from '@/utils/MonthUtils'
import { niceName } from '@/utils/niceName'
import { itemKey, itemLabel, priceIn } from './catalogueModel'

interface Group { name: string; items: ClientItem[] }

/** The catalogue on a phone: an item a row, with its sizes and its price. A
 *  tap opens it, to set each size's price and for the rest of what's done
 *  with it (on a computer that's all in the table). */
export function PhoneCatalogue({ groups, year, pricesByItem, sales, soldText, onPrice, onOpen, onAddSizes, onRaise, onDelete }: {
  groups: Group[]
  year: number
  pricesByItem: Record<number, ClientItemPrice[]>
  sales: Map<string, Sale[]>
  soldText: (sales: Sale[] | undefined) => string | null
  onPrice: (item: ClientItem, price: number) => void
  onOpen: (item: ClientItem) => void
  onAddSizes: (group: Group) => void
  onRaise: (items: ClientItem[]) => void
  onDelete: (items: ClientItem[]) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<string | null>(null)
  const group = groups.find(g => g.name === open)
  const priceOf = (i: ClientItem) => priceIn(pricesByItem[i.id], year)?.price
  const salesOf = (i: ClientItem) => sales.get(itemKey(i.item_name, i.size))
  const then = (run: () => void) => () => { setOpen(null); run() }
  return (
    <>
      <PhoneCard>
      <PhoneList>
        {groups.map(g => {
          const prices = g.items.map(priceOf), set = prices.filter((p): p is number => !!p)
          const low = set.length ? Math.min(...set) : 0
          const same = set.length === g.items.length && set.every(p => p === low)
          const photo = g.items.find(i => i.photo_path)?.photo_path
          return (
            <PhoneRow key={g.name} name={niceName(g.name)} onClick={() => setOpen(g.name)} opens="dialog"
              lead={photo ? <img src={photo} alt="" loading="lazy" className="h-11 w-11 rounded-2xl bg-slate-100 object-cover dark:bg-white/10" /> : <PictureTile name={garmentOf(g.name)} look="navy" />}
              amount={!set.length ? null : same ? formatRp(low) : <><span className="font-body text-sm font-normal text-slate-500 dark:text-slate-400">{t('catalogue.from')}</span> {formatRp(low)}</>}
              meta={g.items.map(i => i.size || t('catalogue.oneSize')).join(', ')}
              badge={set.length < g.items.length && <span className="text-amber-700 dark:text-amber-400">{t('catalogue.noPrice')}</span>} />
          )
        })}
      </PhoneList>
      </PhoneCard>
      {group && (
        <Modal title={niceName(group.name)} onClose={() => setOpen(null)} guard={false}>
          {group.items[0].notes && <p className="-mt-1 pb-2 text-sm text-slate-500 dark:text-slate-400">{niceName(group.items[0].notes)}</p>}
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('catalogue.pricesOf', { year })}</p>
          <ul className="mt-1">
            {group.items.map(i => {
              const last = salesOf(i)?.[0]
              return (
                <li key={i.id} className="flex items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium text-navy-900 dark:text-slate-50">{i.size || t('catalogue.oneSize')}</span>
                    <span className="block truncate text-sm text-slate-500 dark:text-slate-400">{last ? `${soldText(salesOf(i))} · ${formatDateShort(last.date)}` : t('catalogue.notOrderedYet')}</span>
                  </span>
                  <span className="shrink-0 text-right font-mono text-base">
                    <EditableCell type="number" value={priceOf(i) ?? null} placeholder={t('catalogue.setPrice')}
                      format={v => <span className="font-medium text-navy-900 dark:text-slate-100">{formatRp(Number(v))}</span>}
                      onSave={v => onPrice(i, Number(v))} />
                  </span>
                  {group.items.length > 1 && (
                    <button type="button" className="bar-btn -mr-3 !text-slate-500 dark:!text-slate-400" aria-label={`${t('common.delete')} ${itemLabel(i)}`} title={t('common.delete')} onClick={then(() => onDelete([i]))}><Trash2 size={17} aria-hidden /></button>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="-mx-3 mt-3 [&_.menu-item]:min-h-[3rem] [&_.menu-item]:gap-3.5 [&_.menu-item]:text-base [&_svg]:h-5 [&_svg]:w-5">
            <button type="button" className="menu-item" onClick={then(() => onAddSizes(group))}><Plus aria-hidden /> {t('catalogue.addSizes')}</button>
            <button type="button" className="menu-item" onClick={then(() => onRaise(group.items))}><TrendingUp aria-hidden /> {t('catalogue.raisePrices')}</button>
            <button type="button" className="menu-item" onClick={then(() => onOpen(group.items.find(i => i.photo_path) ?? group.items[0]))}><ExternalLink aria-hidden /> {t('catalogue.openItemPage')}</button>
            <button type="button" className="menu-item !text-red-600 dark:!text-red-400" onClick={then(() => onDelete(group.items))}><Trash2 aria-hidden /> {t('common.delete')}</button>
          </div>
        </Modal>
      )}
    </>
  )
}
