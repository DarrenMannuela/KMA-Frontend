import { quotationApi } from '@/api'
import { makeCrudHooks } from './crud'

export const quotationHooks = makeCrudHooks('quotations', quotationApi, 'Quotation')
