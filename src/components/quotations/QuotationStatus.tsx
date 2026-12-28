import { useTranslation } from 'react-i18next'
import type { Quotation } from '@/types'
import { quotationState, type QuotationState } from '@/utils/quotation'

const CLASS: Record<QuotationState, string> = {
  waiting: 'badge-blue',
  expired: 'badge-amber',
  ordered: 'badge-green',
  declined: 'badge-slate',
}

/** Where a price offer stands, as a badge. */
export function QuotationStatus({ quotation }: { quotation: Quotation }) {
  const { t } = useTranslation()
  const state = quotationState(quotation)
  return <span className={CLASS[state]}>{t(`quotations.state.${state}`)}</span>
}
