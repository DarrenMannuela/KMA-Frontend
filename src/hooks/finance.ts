import i18n from '@/i18n/config'
import { useMemo } from 'react'
import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { undoToast, undoMessages, dismissUndoToast } from '@/utils/undoToast'
import { friendlyError } from '@/utils/friendlyError'
import {
  financeHeaderApi, productionItemApi, operationItemApi, financeBatchApi, budgetApi, recurringCostApi,
  buktiKasHeaderApi, buktiKasItemApi, buktiKasBatchApi,
} from '@/api'
import { ApiError } from '@/api'
import type {
  FinanceHeader, ProductionItem, OperationItem, ProductionRow, OperationRow,
  CreateProductionRowRequest, CreateOperationRowRequest,
  FinanceBatch, FinanceBatchResult, Budget, RecurringCost,
  BuktiKasHeader, BuktiKasItem, BuktiKasRow, CreateBuktiKasRowRequest,
  BuktiKasBatch, BuktiKasBatchResult, Invoice,
} from '@/types'
import { formatRp } from '@/utils/money'
import { moveCreditBatch } from '@/utils/paidInParts'

// A Kas Bon (FinanceHeader) holds production lines, operation lines, or both.
// The pages show one row per line with its Kas Bon's date and description
// merged in; every change goes through POST /finance/batch, which saves it
// in one transaction and returns what's needed to undo it.

const HEADERS_KEY = ['finance-header']
const PRODUCTION_ITEMS_KEY = ['production-item', 'grouped']
const OPERATION_ITEMS_KEY = ['operation-item', 'grouped']
const BUDGET_KEY = ['budget']
const RECURRING_KEY = ['recurring-cost']

// Bukti Kas (cash received) — its own headers/items, not Kas Bon's, so
// its own query keys rather than sharing HEADERS_KEY.
const BUKTI_KAS_HEADERS_KEY = ['bukti-kas-header']
const BUKTI_KAS_ITEMS_KEY = ['bukti-kas-item', 'grouped']

export function useFinanceHeaders() {
  return useQuery({ queryKey: HEADERS_KEY, queryFn: financeHeaderApi.list })
}

function toProductionRows(headers: FinanceHeader[], grouped: Record<string, ProductionItem[]>): ProductionRow[] {
  return headers.flatMap(h => (grouped[h.id] ?? []).map(item => ({
    id: item.id, header_id: h.id, date: h.date, description: h.description,
    supplier_id: item.supplier_id, supplier: item.supplier,
    material_name: item.material_name, price: item.price, si_unit: item.si_unit, amount: item.amount,
    order_id: item.order_id ?? null,
  })))
}

function toOperationRows(headers: FinanceHeader[], grouped: Record<string, OperationItem[]>): OperationRow[] {
  return headers.flatMap(h => (grouped[h.id] ?? []).map(item => ({
    id: item.id, header_id: h.id, date: h.date, description: h.description,
    category: item.category, item_description: item.description, price: item.price,
    order_id: item.order_id ?? null,
  })))
}

function toBuktiKasRows(headers: BuktiKasHeader[], grouped: Record<string, BuktiKasItem[]>): BuktiKasRow[] {
  return headers.flatMap(h => (grouped[h.id] ?? []).map(item => ({
    id: item.id, header_id: h.id, date: h.date, description: h.description,
    item_description: item.description, price: item.price, order_id: item.order_id ?? null,
    invoice_id: item.invoice_id ?? null,
  })))
}

/** A production line's total in rupiah (quantities can be fractional). */
export const lineTotal = (row: { price: number; amount: number }) => Math.round(row.price * row.amount)

// The joined rows, worked out once per fetched pair and shared: the top
// bar's notifications and the page both list production and operations, and
// each used to flatten every Kas Bon again on its own. Same input objects,
// same rows (so memos further down see no change either); a refetch brings
// new objects, and the old entry goes with them (WeakMap).
const rowCache = new WeakMap<object, WeakMap<object, WeakMap<object, unknown[]>>>()
const NO_ROWS: unknown[] = []
function sharedRows<H, I, R>(
  toRows: (h: H[], g: Record<string, I[]>) => R[], headers: H[], grouped: Record<string, I[]>,
): R[] {
  let byHeaders = rowCache.get(toRows)
  if (!byHeaders) rowCache.set(toRows, byHeaders = new WeakMap())
  let byItems = byHeaders.get(headers)
  if (!byItems) byHeaders.set(headers, byItems = new WeakMap())
  let rows = byItems.get(grouped) as R[] | undefined
  if (!rows) byItems.set(grouped, rows = toRows(headers, grouped))
  return rows
}

// Generic across any header+items pair, not just Kas Bon — Bukti Kas
// reuses this with its own headersKey/fetchHeaders instead of a second
// copy of the same loading/error/refetch plumbing.
function useRows<H extends { id: string }, R, I>(
  headersKey: string[], fetchHeaders: () => Promise<H[]>,
  itemsKey: string[], fetchItems: () => Promise<Record<string, I[]>>,
  toRows: (h: H[], g: Record<string, I[]>) => R[],
) {
  const headers = useQuery({ queryKey: headersKey, queryFn: fetchHeaders })
  const items = useQuery({ queryKey: itemsKey, queryFn: fetchItems })
  const data = useMemo(
    () => (headers.data && items.data) ? sharedRows(toRows, headers.data, items.data) : NO_ROWS as R[],
    [headers.data, items.data, toRows],
  )
  return {
    data,
    isLoading: headers.isLoading || items.isLoading,
    isError: headers.isError || items.isError,
    refetch: () => Promise.all([headers.refetch(), items.refetch()]),
  }
}

// ── Undo ─────────────────────────────────────────────────────────────────────
// Each saved batch leaves the batch that reverses it on this stack.

interface UndoEntry { label: string; batch: FinanceBatch }
const undoStack: UndoEntry[] = []
const UNDO_DEPTH = 30

const productionFields = (i: ProductionItem) => ({
  header_id: i.header_id, material_name: i.material_name, price: i.price, si_unit: i.si_unit,
  amount: i.amount, supplier_id: i.supplier_id, order_id: i.order_id ?? null,
})
const operationFields = (i: OperationItem) => ({
  header_id: i.header_id, category: i.category, description: i.description, price: i.price, order_id: i.order_id ?? null,
})

/** Only the keys `sent` changed (all of them when it's not known). Undo
 *  puts back just what the change touched, so an edit someone else made to
 *  another field of the same line or Kas Bon since stays. */
function onlySent<T extends Record<string, unknown>>(before: T, sent: object | undefined): Partial<T> {
  if (!sent) return before
  return Object.fromEntries(Object.entries(before).filter(([k]) => k in sent)) as Partial<T>
}

/** The patches a batch sent, by id. */
function sentById<P extends { id: string | number }>(patches: P[] | undefined): Map<string, P> {
  return new Map((patches ?? []).map(p => [String(p.id), p]))
}

/** The batch that puts back what a saved batch changed. A Kas Bon the
 *  change deleted comes back as a new one: if someone has used its number
 *  since, Undo is refused rather than mixing its lines into theirs. */
function inverseBatch(r: FinanceBatchResult, req?: FinanceBatch): FinanceBatch {
  const headerSent = req && sentById(req.header_update)
  const prodSent = req && sentById(req.production_update)
  const opSent = req && sentById(req.operation_update)
  return {
    new_headers: r.headers_deleted ?? [],
    header_update: (r.headers_before ?? []).map(h => ({
      id: h.id, ...onlySent({ date: h.date, description: h.description }, headerSent?.get(h.id) ?? (req ? {} : undefined)),
    })),
    production_create: r.production_deleted ?? [],
    operation_create: r.operation_deleted ?? [],
    production_update: (r.production_before ?? []).map(i => ({ id: i.id, fields: onlySent(productionFields(i), prodSent?.get(String(i.id))?.fields ?? (req ? {} : undefined)) })),
    operation_update: (r.operation_before ?? []).map(i => ({ id: i.id, fields: onlySent(operationFields(i), opSent?.get(String(i.id))?.fields ?? (req ? {} : undefined)) })),
    production_delete: (r.production ?? []).map(i => i.id),
    operation_delete: (r.operation ?? []).map(i => i.id),
  }
}

/** Whether a failed Undo is worth trying again (the server or the network
 *  was down), as opposed to refused for good (what it would restore is
 *  gone or taken). */
const undoCanRetry = (e: unknown) => !(e instanceof ApiError) || !e.status || e.status >= 500

const isEmptyBatch = (b: FinanceBatch) => Object.values(b).every(v => !v || (Array.isArray(v) && v.length === 0))

function invalidateFinance(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: HEADERS_KEY })
  qc.invalidateQueries({ queryKey: PRODUCTION_ITEMS_KEY })
  qc.invalidateQueries({ queryKey: OPERATION_ITEMS_KEY })
}

/** Reverses the last saved change. */
export async function undoLast(qc: QueryClient) {
  dismissUndoToast('kasbon')
  const entry = undoStack.pop()
  if (!entry) {
    undoMessages.nothing()
    return
  }
  try {
    await financeBatchApi.apply(entry.batch)
    undoMessages.done(entry.label)
  } catch (e) {
    // Kept for another try when the failure was the connection's.
    if (undoCanRetry(e)) undoStack.push(entry)
    undoMessages.failed(e)
  } finally {
    invalidateFinance(qc)
  }
}


interface BatchRequest {
  batch: FinanceBatch
  /** What the change was, for the toast and the undo message: "Deleted 3 lines". */
  label: string
}

/** Refreshes the lists after saved batches and remembers how to undo them,
 *  as one step. */
export function recordBatches(qc: QueryClient, label: string, results: FinanceBatchResult[], requests?: FinanceBatch[]) {
  invalidateFinance(qc)
  const parts = results.map((r, i) => inverseBatch(r, requests?.[i])).reverse()
  const inverse: FinanceBatch = {}
  for (const p of parts) {
    for (const [k, v] of Object.entries(p) as [keyof FinanceBatch, unknown[]][]) {
      (inverse[k] as unknown[]) = [...((inverse[k] as unknown[]) ?? []), ...v]
    }
  }
  if (isEmptyBatch(inverse)) {
    toast.success(label)
    return
  }
  undoStack.push({ label, batch: inverse })
  if (undoStack.length > UNDO_DEPTH) undoStack.shift()
  undoToast(label, () => undoLast(qc), 'kasbon')
}

/** Saves a batch of Kas Bon changes, with Undo in its toast and on Ctrl+Z. */
export function useFinanceBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ batch }: BatchRequest) => financeBatchApi.apply(batch),
    onSuccess: (res, { label, batch }) => recordBatches(qc, label, [res], [batch]),
    onError: (e: Error) => {
      toast.error(friendlyError(e))
      // Refused because a line or Kas Bon changed meanwhile: show what's
      // there now.
      if (e instanceof ApiError && e.status && e.status < 500) invalidateFinance(qc)
    },
  })
}

// ── Lists, and the quick-add used by the Production/Operations dashboards ────

type MutateOpts = { onSuccess?: () => void; onError?: (e: Error) => void }

function headerFor(row: { header_id: string; date: string; description: string }): FinanceHeader {
  return { id: row.header_id, date: row.date, description: row.description }
}

export const productionHooks = {
  useList: () => useRows(HEADERS_KEY, financeHeaderApi.list, PRODUCTION_ITEMS_KEY, productionItemApi.grouped, toProductionRows),

  /** Adds one line, creating its Kas Bon first if it's new. */
  useCreate: () => {
    const batch = useFinanceBatch()
    return {
      ...batch,
      mutate: (row: CreateProductionRowRequest, opts?: MutateOpts) => batch.mutate({
        label: i18n.t('undoLabels.addedTo', { name: row.material_name || i18n.t('undoLabels.aLine'), id: row.header_id }),
        batch: {
          headers: [headerFor(row)],
          production_create: [{
            header_id: row.header_id, supplier_id: row.supplier_id, material_name: row.material_name,
            price: row.price, si_unit: row.si_unit, amount: row.amount, order_id: row.order_id ?? null,
          }],
        },
      }, opts),
    }
  },
}

export const operationHooks = {
  useList: () => useRows(HEADERS_KEY, financeHeaderApi.list, OPERATION_ITEMS_KEY, operationItemApi.grouped, toOperationRows),

  useCreate: () => {
    const batch = useFinanceBatch()
    return {
      ...batch,
      mutate: (row: CreateOperationRowRequest, opts?: MutateOpts) => batch.mutate({
        label: i18n.t('undoLabels.addedTo', { name: row.item_description || row.category, id: row.header_id }),
        batch: {
          headers: [headerFor(row)],
          operation_create: [{
            header_id: row.header_id, category: row.category, description: row.item_description,
            price: row.price, order_id: row.order_id ?? null,
          }],
        },
      }, opts),
    }
  },
}

// ── Bukti Kas ────────────────────────────────────────────────────────────────
// Own undo stack, parallel to the Kas Bon one above — Ctrl+Z on a Bukti
// Kas change and Ctrl+Z on a Kas Bon change are independent, the same way
// the two are independent documents. See the Kas Bon undo section above
// for the reasoning each piece here mirrors.

interface BuktiKasUndoEntry { label: string; batch: BuktiKasBatch }
const buktiKasUndoStack: BuktiKasUndoEntry[] = []

const buktiKasItemFields = (i: BuktiKasItem) => ({
  header_id: i.header_id, description: i.description, price: i.price, order_id: i.order_id ?? null,
  invoice_id: i.invoice_id ?? null,
})

function inverseBuktiKasBatch(r: BuktiKasBatchResult, req?: BuktiKasBatch): BuktiKasBatch {
  const headerSent = req && sentById(req.header_update)
  const itemSent = req && sentById(req.item_update)
  return {
    new_headers: r.headers_deleted ?? [],
    header_update: (r.headers_before ?? []).map(h => ({
      id: h.id, ...onlySent({ date: h.date, description: h.description }, headerSent?.get(h.id) ?? (req ? {} : undefined)),
    })),
    item_create: r.items_deleted ?? [],
    item_update: (r.items_before ?? []).map(i => ({ id: i.id, fields: onlySent(buktiKasItemFields(i), itemSent?.get(String(i.id))?.fields ?? (req ? {} : undefined)) })),
    item_delete: (r.items ?? []).map(i => i.id),
  }
}

const isEmptyBuktiKasBatch = (b: BuktiKasBatch) => Object.values(b).every(v => !v || (Array.isArray(v) && v.length === 0))

function invalidateBuktiKas(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: BUKTI_KAS_HEADERS_KEY })
  qc.invalidateQueries({ queryKey: BUKTI_KAS_ITEMS_KEY })
  // A line can pay (or stop paying) an invoice.
  qc.invalidateQueries({ queryKey: ['invoice'] })
  qc.invalidateQueries({ queryKey: ['invoices'] })
}

async function undoLastBuktiKas(qc: QueryClient) {
  dismissUndoToast('buktiKas')
  const entry = buktiKasUndoStack.pop()
  if (!entry) {
    undoMessages.nothing()
    return
  }
  try {
    await buktiKasBatchApi.apply(entry.batch)
    undoMessages.done(entry.label)
  } catch (e) {
    if (undoCanRetry(e)) buktiKasUndoStack.push(entry)
    undoMessages.failed(e)
  } finally {
    invalidateBuktiKas(qc)
  }
}


function recordBuktiKasBatch(qc: QueryClient, label: string, result: BuktiKasBatchResult, request?: BuktiKasBatch) {
  invalidateBuktiKas(qc)
  const inverse = inverseBuktiKasBatch(result, request)
  if (isEmptyBuktiKasBatch(inverse)) {
    toast.success(label)
    return
  }
  buktiKasUndoStack.push({ label, batch: inverse })
  if (buktiKasUndoStack.length > UNDO_DEPTH) buktiKasUndoStack.shift()
  undoToast(label, () => undoLastBuktiKas(qc), 'buktiKas')
}

interface BuktiKasBatchRequest {
  batch: BuktiKasBatch
  label: string
}

function useBuktiKasBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ batch }: BuktiKasBatchRequest) => buktiKasBatchApi.apply(batch),
    onSuccess: (res, { label, batch }) => recordBuktiKasBatch(qc, label, res, batch),
    onError: (e: Error) => {
      toast.error(friendlyError(e))
      if (e instanceof ApiError && e.status && e.status < 500) invalidateBuktiKas(qc)
    },
  })
}

function buktiKasHeaderFor(row: { header_id: string; date: string; description: string }): BuktiKasHeader {
  return { id: row.header_id, date: row.date, description: row.description }
}

export const buktiKasHooks = {
  useList: () => useRows(BUKTI_KAS_HEADERS_KEY, buktiKasHeaderApi.list, BUKTI_KAS_ITEMS_KEY, buktiKasItemApi.grouped, toBuktiKasRows),

  /** Adds one line, creating its Bukti Kas header first if it's new. */
  useCreate: () => {
    const batch = useBuktiKasBatch()
    return {
      ...batch,
      mutate: (row: CreateBuktiKasRowRequest, opts?: MutateOpts) => batch.mutate({
        label: i18n.t('undoLabels.addedTo', { name: row.item_description || i18n.t('undoLabels.aLine'), id: row.header_id }),
        batch: {
          headers: [buktiKasHeaderFor(row)],
          item_create: [{
            header_id: row.header_id, description: row.item_description,
            price: row.price, order_id: row.order_id ?? null, invoice_id: row.invoice_id ?? null,
          }],
        },
      }, opts),
    }
  },

  useUpdate: () => {
    const batch = useBuktiKasBatch()
    return {
      ...batch,
      mutate: (args: { id: number; fields: Partial<Pick<BuktiKasItem, 'description' | 'price' | 'order_id' | 'invoice_id'>> }, opts?: MutateOpts) => batch.mutate({
        label: i18n.t('undoLabels.updatedBuktiKas'),
        batch: { item_update: [{ id: args.id, fields: args.fields }] },
      }, opts),
    }
  },

  useDelete: () => {
    const batch = useBuktiKasBatch()
    return {
      ...batch,
      mutate: (id: number, opts?: MutateOpts) => batch.mutate({
        label: i18n.t('undoLabels.deletedBuktiKas'),
        batch: { item_delete: [id] },
      }, opts),
    }
  },

  /** A client's overpayment on one invoice put towards another of theirs
   *  (see moveCreditBatch), with Undo. */
  useMoveCredit: () => {
    const batch = useBuktiKasBatch()
    return {
      ...batch,
      mutate: (args: { lines: BuktiKasRow[]; from: Invoice; to: Invoice; amount: number }, opts?: MutateOpts) => batch.mutate({
        label: i18n.t('undoLabels.movedCredit', { amount: formatRp(args.amount), to: args.to.id }),
        batch: moveCreditBatch(args.lines, args.from, args.to, args.amount,
          i18n.t('buktiKas.creditLine', { from: args.from.id, to: args.to.id }).toUpperCase()),
      }, opts),
    }
  },
}

// ── Budgets and recurring costs ──────────────────────────────────────────────

export function useBudgets() {
  return useQuery({ queryKey: BUDGET_KEY, queryFn: budgetApi.list })
}

export function useSetBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: Omit<Budget, 'id'>) => budgetApi.put(b),
    onSuccess: () => qc.invalidateQueries({ queryKey: BUDGET_KEY }),
    onError: (e: Error) => toast.error(friendlyError(e)),
  })
}

export function useRecurringCosts() {
  return useQuery({ queryKey: RECURRING_KEY, queryFn: recurringCostApi.list })
}

export function useSaveRecurringCost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (rc: Omit<RecurringCost, 'id'> & { id?: number }) =>
      rc.id ? recurringCostApi.update(rc.id, rc) : recurringCostApi.create(rc),
    onSuccess: () => qc.invalidateQueries({ queryKey: RECURRING_KEY }),
    onError: (e: Error) => toast.error(friendlyError(e)),
  })
}

export function useDeleteRecurringCost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => recurringCostApi.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: RECURRING_KEY }),
    onError: (e: Error) => toast.error(friendlyError(e)),
  })
}

/** Adds this month's recurring costs as one Kas Bon. */
export function usePostRecurringMonth() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: recurringCostApi.postMonth,
    onSuccess: res => {
      invalidateFinance(qc)
      qc.invalidateQueries({ queryKey: RECURRING_KEY })
      const n = res.posted?.length ?? 0
      toast.success(n ? i18n.t('financeOverview.recurringAdded', { count: n }) : i18n.t('financeOverview.recurringAlreadyAdded'))
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  })
}
