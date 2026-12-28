import axios from 'axios'
import { handleSessionExpired } from '@/api/authApi'
import { localizeServerMessage } from '@/api/serverMessages'
import { tabId } from '@/utils/tabId'
import type {
  Order, Item, Invoice, Supplier, FinanceHeader, ProductionItem, OperationItem,
  FinanceBatch, FinanceBatchResult, Budget, RecurringCost,
  BuktiKasHeader, BuktiKasItem, BuktiKasBatch, BuktiKasBatchResult,
  Delivery, DeliveryItem, DeliveryPhoto, Quotation, CreateQuotationRequest, UpdateQuotationRequest, Client, ClientContact, ClientItem, ClientItemPrice, CatalogueBatch, CatalogueBatchResult,
  CreateOrderRequest, UpdateOrderRequest,
  CreateItemRequest, UpdateItemRequest,
  CreateInvoiceRequest, UpdateInvoiceRequest,
  CreateSupplierRequest, UpdateSupplierRequest,
  SupplierMaterial, SupplierMaterialColor, SupplierDocument,
  SupplierDesign, CreateSupplierDesignRequest, UpdateSupplierDesignRequest,
  CreateSupplierMaterialRequest, UpdateSupplierMaterialRequest,
  CreateSupplierMaterialColorRequest, UpdateSupplierMaterialColorRequest,
  CreateFinanceHeaderRequest, UpdateFinanceHeaderRequest,
  CreateProductionItemRequest, UpdateProductionItemRequest,
  CreateOperationItemRequest, UpdateOperationItemRequest,
  CreateBuktiKasHeaderRequest, UpdateBuktiKasHeaderRequest,
  CreateBuktiKasItemRequest, UpdateBuktiKasItemRequest,
  CreateDeliveryRequest, UpdateDeliveryRequest,
  CreateDeliveryItemRequest, UpdateDeliveryItemRequest,
  CreateClientRequest, UpdateClientRequest,
  CreateClientContactRequest, UpdateClientContactRequest,
  CreateClientItemRequest, UpdateClientItemRequest,
  CreateClientItemPriceRequest, UpdateClientItemPriceRequest,
} from '@/types'

// Base URL: nginx (and Vite in dev) proxies /api/v1 to the Go server on :8000.

// Thrown for any failed request to the main API, with the HTTP status so
// callers can branch on it (e.g. 409 on a duplicate order ID).
export class ApiError extends Error {
  status?: number
  /** The server's own (English) message, for telling refusals apart
   *  whatever language the app is in; `message` is the translated one. */
  serverMessage?: string
  /** The whole error body, for answers that carry more than a message
   *  (a 409 with the current version of what was being saved). */
  data?: unknown

  constructor(message: string, status?: number, serverMessage?: string, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.serverMessage = serverMessage
    this.data = data
  }
}

/** The server answered that the record isn't there: deleted (by someone
 *  else, perhaps), or a link that was mistyped or is out of date. */
export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

const http = axios.create({
  baseURL: '/api/v1',
  // X-Tab: the server announces each change to every open tab with the id
  // of the tab that made it, so this one can skip its own (utils/liveUpdates).
  headers: { 'Content-Type': 'application/json', 'X-Tab': tabId },
})

http.interceptors.response.use(
  (r) => r,
  (e) => {
    // The backend's session check failed: same handling as a 401 from the auth service.
    if (e.response?.status === 401) handleSessionExpired(e.config?.url)
    // In the app's language (the servers answer in English); see serverMessages.ts.
    const raw: string = e.response?.data?.error ?? e.response?.data?.message ?? e.message ?? 'Error'
    return Promise.reject(new ApiError(localizeServerMessage(raw), e.response?.status, raw, e.response?.data))
  }
)

// ── Generic CRUD factory ──────────────────────────────────────────────────────
// Uses PATCH for updates (matching the Go handlers and OpenAPI spec).
function crud<T, C, U>(base: string) {
  return {
    list:   ()                    => http.get<T[]>(base).then(r => r.data),
    get:    (id: string | number) => http.get<T>(`${base}/${encodeURIComponent(id)}`).then(r => r.data),
    create: (body: C)             => http.post<T>(base, body).then(r => r.data),
    // PATCH — matches the Go handlers and OpenAPI spec
    update: (id: string | number, body: U) => http.patch<T>(`${base}/${encodeURIComponent(id)}`, body).then(r => r.data),
    // An undoable delete (order, invoice, delivery, client, supplier) answers
    // with the id trashApi.restore takes to put it back.
    delete: (id: string | number) => http.delete(`${base}/${encodeURIComponent(id)}`)
      .then(r => ({ restoreId: (r.headers['x-restore-id'] as string | undefined) ?? null })),
  }
}

// ── Endpoints (see main.go for the full route table) ────────────────────────

// Puts back a deleted order, invoice, delivery, client or supplier with
// everything its delete removed (see TrashHandler.go).
export const trashApi = {
  restore: (restoreId: string) =>
    http.post<{ kind: string; record_id: string }>(`/trash/${encodeURIComponent(restoreId)}/restore`).then(r => r.data),
}

export const ordersApi        = crud<Order,         CreateOrderRequest,        UpdateOrderRequest>('/order')
export const itemsApi         = {...crud<Item,           CreateItemRequest,          UpdateItemRequest>('/item'), getByOrder: (orderId: string) => http.get<Item[]>(`/item/by-order?order_id=${encodeURIComponent(orderId)}`).then(r => r.data)}
export const invoicesApi    = crud<Invoice,     CreateInvoiceRequest,    UpdateInvoiceRequest>('/invoice')
export const suppliersApi     = crud<Supplier,       CreateSupplierRequest,      UpdateSupplierRequest>('/supplier')

// A supplier's own catalogue — materials, and each material's colours,
// editable from the Suppliers page. getBySupplier/grouped mirror the
// clientItemApi/clientItemPriceApi shape above.
export const supplierMaterialApi = {
  ...crud<SupplierMaterial, CreateSupplierMaterialRequest, UpdateSupplierMaterialRequest>('/supplier-material'),
  getBySupplier: (supplierId: number | string) =>
    http.get<SupplierMaterial[]>(`/supplier-material/by-supplier?supplier_id=${encodeURIComponent(supplierId)}`).then(r => r.data),
}

export const supplierMaterialColorApi = {
  ...crud<SupplierMaterialColor, CreateSupplierMaterialColorRequest, UpdateSupplierMaterialColorRequest>('/supplier-material-color'),
  getByMaterial: (materialId: number | string) =>
    http.get<SupplierMaterialColor[]>(`/supplier-material-color/by-material?supplier_material_id=${encodeURIComponent(materialId)}`).then(r => r.data),
  grouped: () => http.get<Record<string, SupplierMaterialColor[]>>('/supplier-material-color/grouped').then(r => r.data),
}

// A supplier's catalogue/price-list PDFs — separate from the structured
// materials above. upload posts multipart (field name "file"); a supplier
// can have several, so upload always adds rather than replacing one.
export const supplierDocumentApi = {
  getBySupplier: (supplierId: number | string) =>
    http.get<SupplierDocument[]>(`/supplier-document/by-supplier?supplier_id=${encodeURIComponent(supplierId)}`).then(r => r.data),
  upload: (supplierId: number | string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return http.post<SupplierDocument>(`/supplier/${encodeURIComponent(supplierId)}/document`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data)
  },
  delete: (id: number | string) =>
    http.delete<void>(`/supplier-document/${encodeURIComponent(id)}`).then(r => r.data),
}

// A bordir/sablon supplier's designs. The photo has its own endpoints
// (multipart, field name "photo"), like a client item's.
export const supplierDesignApi = {
  ...crud<SupplierDesign, CreateSupplierDesignRequest, UpdateSupplierDesignRequest>('/supplier-design'),
  getBySupplier: (supplierId: number | string) =>
    http.get<SupplierDesign[]>(`/supplier-design/by-supplier?supplier_id=${encodeURIComponent(supplierId)}`).then(r => r.data),
  uploadPhoto: (id: number | string, file: File) => {
    const form = new FormData()
    form.append('photo', file)
    return http.post<SupplierDesign>(`/supplier-design/${encodeURIComponent(id)}/photo`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data)
  },
  deletePhoto: (id: number | string) => http.delete<void>(`/supplier-design/${encodeURIComponent(id)}/photo`).then(r => r.data),
}

// An invoice's sheet layout and formatting, shared by everyone (see utils/InvoiceLayoutStore).
export interface InvoiceSheetAnswer { invoice_id: string; settings: unknown; updated_at?: string | null }
export const invoiceSheetApi = {
  get: (invoiceId: string) =>
    http.get<InvoiceSheetAnswer>(`/invoice-sheet?invoice_id=${encodeURIComponent(invoiceId)}`).then(r => r.data),
  /** `base` is the updated_at of the layout the change was made to (null:
   *  none saved yet). If someone else has saved since, the server answers
   *  409 with theirs (in the ApiError's data) instead of overwriting it. */
  save: (invoiceId: string, settings: object, base?: string | null) =>
    http.put<InvoiceSheetAnswer>(`/invoice-sheet?invoice_id=${encodeURIComponent(invoiceId)}`, base === undefined ? { settings } : { settings, base }).then(r => r.data),
}

// Who else has which invoice, delivery or order open (see utils/presence).
export type PresenceKind = 'invoice' | 'delivery' | 'order'
export interface PresenceEntry { user_id: number; name: string; kind: PresenceKind; id: string; editing: boolean; since: string }
export interface PresenceReport { tab: string; kind?: PresenceKind; id?: string; editing?: boolean }
export const presenceApi = {
  /** Says where this tab is (no kind: on no record) and answers where
   *  everyone else is, this account's own tabs left out. */
  report: (body: PresenceReport) =>
    http.post<{ others: PresenceEntry[] | null }>('/presence', body).then(r => r.data.others ?? []),
}

// Who changed what on an order, invoice or delivery (see components/history).
export interface HistoryChange { field: string; from: unknown; to: unknown }
export interface HistoryEntry {
  id: number
  kind: PresenceKind
  record_id: string
  action: string
  /** The line a change was to ("Kaos L"), or "". */
  subject: string
  changes: HistoryChange[]
  user_id: number
  user_name: string
  at: string
}
export interface HistoryPage { entries: HistoryEntry[]; more: boolean }
export const historyApi = {
  /** Newest first; an order's takes in its invoices and deliveries.
   *  `before` reads on from an earlier page's last entry. */
  list: (kind: PresenceKind, id: string, before?: number) =>
    http.get<HistoryPage>('/history', { params: { kind, id, limit: 20, ...(before ? { before } : {}) } }).then(r => r.data),
}

// Print layouts, one per document, shared by everyone (see utils/printLayout).
export interface SavedPrintLayout { doc_type: string; settings: unknown; updated_at: string }
export const printLayoutApi = {
  list: () => http.get<SavedPrintLayout[]>('/print-layout').then(r => r.data),
  save: (docType: string, settings: object) =>
    http.put<SavedPrintLayout>(`/print-layout/${encodeURIComponent(docType)}`, { settings }).then(r => r.data),
  reset: (docType: string) => http.delete<void>(`/print-layout/${encodeURIComponent(docType)}`).then(r => r.data),
}

// The Kas Bon headers. One header can hold production and operation lines.
export const financeHeaderApi = crud<FinanceHeader, CreateFinanceHeaderRequest, UpdateFinanceHeaderRequest>('/finance-header')

// productionItemApi / operationItemApi: the line items under a header.
// grouped() returns { [headerId]: Item[] } — the shape the row-flattening
// hooks in hooks/index.ts expect.
export const productionItemApi = {
  ...crud<ProductionItem, CreateProductionItemRequest, UpdateProductionItemRequest>('/production-item'),
  grouped: () => http.get<Record<string, ProductionItem[]>>('/production-item/grouped').then(r => r.data),
}

export const operationItemApi = {
  ...crud<OperationItem, CreateOperationItemRequest, UpdateOperationItemRequest>('/operation-item'),
  grouped: () => http.get<Record<string, OperationItem[]>>('/operation-item/grouped').then(r => r.data),
}

export const financeBatchApi = {
  apply: (batch: FinanceBatch) => http.post<FinanceBatchResult>('/finance/batch', batch).then(r => r.data),
}

// Bukti Kas — cash received, a separate header type from the Kas Bon
// (FinanceHeader) above. Same crud/grouped/batch shape, own endpoints.
export const buktiKasHeaderApi = crud<BuktiKasHeader, CreateBuktiKasHeaderRequest, UpdateBuktiKasHeaderRequest>('/bukti-kas-header')

export const buktiKasItemApi = {
  ...crud<BuktiKasItem, CreateBuktiKasItemRequest, UpdateBuktiKasItemRequest>('/bukti-kas-item'),
  grouped: () => http.get<Record<string, BuktiKasItem[]>>('/bukti-kas-item/grouped').then(r => r.data),
}

export const buktiKasBatchApi = {
  apply: (batch: BuktiKasBatch) => http.post<BuktiKasBatchResult>('/bukti-kas/batch', batch).then(r => r.data),
}

export const budgetApi = {
  list: () => http.get<Budget[]>('/budget').then(r => r.data),
  /** An amount of 0 removes the budget. */
  put: (b: Omit<Budget, 'id'>) => http.put<Budget>('/budget', b).then(r => r.data),
}

export const recurringCostApi = {
  ...crud<RecurringCost, Omit<RecurringCost, 'id'>, Partial<RecurringCost>>('/recurring-cost'),
  postMonth: (body: { month: string; header_id: string; date: string; description?: string }) =>
    http.post<{ posted: OperationItem[] | null }>('/recurring-cost/post-month', body).then(r => r.data),
}

export const deliveryApi      = crud<Delivery,       CreateDeliveryRequest,      UpdateDeliveryRequest>('/delivery')
export const deliveryItemApi = crud<DeliveryItem,  CreateDeliveryItemRequest, UpdateDeliveryItemRequest>('/delivery-item')

// Photos kept with a delivery (the DO the client signed). list() is every
// delivery's, a few hundred bytes a row; the files load when shown.
export const deliveryPhotoApi = {
  ...crud<DeliveryPhoto, never, never>('/delivery-photo'),
  upload: (deliveryId: string, photo: File) => {
    const form = new FormData()
    form.append('delivery_id', deliveryId)
    form.append('photo', photo)
    return http.post<DeliveryPhoto>('/delivery-photo', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data)
  },
}

// Price offers (Surat Penawaran Harga), each with its lines. One becomes an
// order through ordersApi.create, with its id as `quotation_id`.
export const quotationApi = crud<Quotation, CreateQuotationRequest, UpdateQuotationRequest>('/quotation')

// ── Clients subsection ────────────────────────────────────────────────────────
// clientApi: the company/client record itself.
export const clientApi = crud<Client, CreateClientRequest, UpdateClientRequest>('/client')

// clientContactApi: one client's POCs. getByClient() powers the client
// detail page's POC list, same shape as itemsApi.getByOrder.
export const clientContactApi = {
  ...crud<ClientContact, CreateClientContactRequest, UpdateClientContactRequest>('/client-contact'),
  getByClient: (clientId: number | string) =>
    http.get<ClientContact[]>(`/client-contact/by-client?client_id=${encodeURIComponent(clientId)}`).then(r => r.data),
}

// clientItemApi: one client's catalogue. getByClient() powers the client
// detail page's catalogue list. uploadPhoto/deletePhoto hit the dedicated
// photo endpoints (multipart form, field name "photo").
export const clientItemApi = {
  ...crud<ClientItem, CreateClientItemRequest, UpdateClientItemRequest>('/client-item'),
  getByClient: (clientId: number | string) =>
    http.get<ClientItem[]>(`/client-item/by-client?client_id=${encodeURIComponent(clientId)}`).then(r => r.data),
  uploadPhoto: (id: number | string, file: File) => {
    const form = new FormData()
    form.append('photo', file)
    return http.post<ClientItem>(`/client-item/${encodeURIComponent(id)}/photo`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data)
  },
  deletePhoto: (id: number | string) =>
    http.delete<ClientItem>(`/client-item/${encodeURIComponent(id)}/photo`).then(r => r.data),
}

// Price history per catalogue item; grouped() returns { [client_item_id]: Price[] }.
export const clientItemPriceApi = {
  ...crud<ClientItemPrice, CreateClientItemPriceRequest, UpdateClientItemPriceRequest>('/client-item-price'),
  getByItem: (clientItemId: number | string) =>
    http.get<ClientItemPrice[]>(`/client-item-price/by-item?client_item_id=${encodeURIComponent(clientItemId)}`).then(r => r.data),
  grouped: () => http.get<Record<string, ClientItemPrice[]>>('/client-item-price/grouped').then(r => r.data),
}

// Several catalogue changes for one client in one transaction (see CatalogueBatch).
export const catalogueApi = {
  apply: (batch: CatalogueBatch) => http.post<CatalogueBatchResult>('/client-catalogue/batch', batch).then(r => r.data),
}
