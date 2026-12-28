import { useMemo, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Users, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CrudPage } from '@/components/ui/CrudPage'
import { ConfirmDialog, Form, FormField, UppercaseField } from '@/components/ui'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { ScrollX } from '@/components/ui/ScrollX'
import { PhoneBar } from '@/components/layout/PhoneBar'
import { useIsMobile } from '@/hooks/useIsMobile'
import { niceName } from '@/utils/niceName'
import { ClientForm } from './ClientsPage'
import { Modal } from '@/components/ui/Modal'
import { OrderForm } from '@/components/orders/OrderForm'
import { LoadingState, ErrorState } from '@/components/ui/Page'
import { clientHooks, clientContactHooks, clientItemHooks, clientItemPriceHooks } from '@/hooks'
import { ClientPriceListPrint } from './ClientPriceListPrint'
import { CatalogueTab } from './catalogue/CatalogueTab'
import { ClientOrdersTab } from './ClientOrdersTab'
import { ClientOverview } from './ClientOverview'
import { useClientOrders } from './useClientOrders'
import type { ClientContact, CreateClientContactRequest, ClientItemPrice } from '@/types'

function ClientContactForm({ clientId, editing, onClose }: { clientId: number; editing: ClientContact | null; onClose: () => void }) {
  const { t } = useTranslation()
  const create = clientContactHooks.useCreate()
  const update = clientContactHooks.useUpdate()

  const [form, setForm] = useState<CreateClientContactRequest>({
    client_id:      clientId,
    name:           editing?.name           ?? '',
    role:           editing?.role           ?? null,
    phone_number:   editing?.phone_number   ?? null,
    email:          editing?.email          ?? null,
    location_label: editing?.location_label ?? null,
    address:        editing?.address        ?? null,
    is_primary:     editing?.is_primary     ?? false,
  })

  const handleSubmit = () => {
    if (editing) {
      update.mutate({ id: editing.id, body: form }, { onSuccess: onClose })
    } else {
      create.mutate(form, { onSuccess: onClose })
    }
  }

  const busy = create.isPending || update.isPending

  return (
    <Form onSubmit={handleSubmit} className="space-y-4">
      <FormField label={t('clientsArea.contact.name')} required>
        <UppercaseField className="field" placeholder={t('clientsArea.contact.namePlaceholder')} value={form.name}
          onChange={v => setForm(p => ({ ...p, name: v }))} />
      </FormField>
      <FormField label={t('clientsArea.contact.role')}>
        <UppercaseField className="field" placeholder={t('clientsArea.contact.rolePlaceholder')} value={form.role ?? ''}
          onChange={v => setForm(p => ({ ...p, role: v || null }))} />
      </FormField>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label={t('clientsArea.contact.phone')}>
          <input className="field" value={form.phone_number ?? ''}
            onChange={e => setForm(p => ({ ...p, phone_number: e.target.value || null }))} />
        </FormField>
        <FormField label={t('clientsArea.contact.email')}>
          <input className="field" type="email" value={form.email ?? ''}
            onChange={e => setForm(p => ({ ...p, email: e.target.value || null }))} />
        </FormField>
      </div>
      <FormField label={t('clientsArea.contact.locationLabel')}>
        <UppercaseField className="field" placeholder={t('clientsArea.contact.locationPlaceholder')} value={form.location_label ?? ''}
          onChange={v => setForm(p => ({ ...p, location_label: v || null }))} />
      </FormField>
      <FormField label={t('clientsArea.contact.address')}>
        <UppercaseField as="textarea" className="field resize-none" rows={2} value={form.address ?? ''}
          onChange={v => setForm(p => ({ ...p, address: v || null }))} />
      </FormField>
      <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        <input type="checkbox" checked={form.is_primary}
          onChange={e => setForm(p => ({ ...p, is_primary: e.target.checked }))} />
        {t('clientsArea.contact.primaryContact')}
      </label>
      <div className="form-actions flex gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? t('common.saving') : editing ? t('clientsArea.contact.updateContact') : t('clientsArea.contact.addContact')}
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Form>
  )
}

const contactLink = 'text-navy-700 underline decoration-navy-200 underline-offset-2 hover:decoration-navy-700 dark:text-navy-200 dark:decoration-navy-600 dark:hover:decoration-navy-200'

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const clientId = Number(id)

  const { data: client, isLoading: clientLoading, isError: clientError, error: clientFetchError, refetch: refetchClient } = clientHooks.useGet(clientId)

  const { data: contacts = [], isLoading: contactsLoading, isError: contactsError, refetch: refetchContacts } = clientContactHooks.useByClient(clientId)
  const delContact = clientContactHooks.useDelete()

  const { data: catalogueItems = [], isLoading: itemsLoading, isError: itemsError, refetch: refetchItems } = clientItemHooks.useByClient(clientId)
  const { data: groupedPrices } = clientItemPriceHooks.useGrouped()

  // Above the early returns, for a stable hook order.
  const pricesByItem: Record<number, ClientItemPrice[]> = useMemo(() => {
    const map: Record<number, ClientItemPrice[]> = {}
    catalogueItems.forEach(item => {
      map[item.id] = groupedPrices?.[String(item.id)] ?? []
    })
    return map
  }, [catalogueItems, groupedPrices])

  // The year the price list is printed for; null: not printing.
  const [printYear, setPrintYear] = useState<number | null>(null)
  // The tab lives in ?tab= so coming back from an item page keeps it.
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const tab = tabParam === 'catalogue' || tabParam === 'orders' || tabParam === 'contacts' ? tabParam : 'overview'
  const setTab = (next: 'overview' | 'contacts' | 'catalogue' | 'orders') => setSearchParams({ tab: next }, { replace: true })
  const clientOrders = useClientOrders(clientId)
  const [newOrder, setNewOrder] = useState(false)
  const isMobile = useIsMobile()
  // On a phone, whose list has no buttons on its rows, the client is edited
  // and deleted here.
  const [editClient, setEditClient] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const del = clientHooks.useDelete()
  // Loaded, and nothing in it: nothing to print yet.
  const noCatalogue = !itemsLoading && !itemsError && catalogueItems.length === 0

  if (clientLoading) {
    return <div className="p-4 md:p-6"><LoadingState label={t('clientsArea.loading')} /></div>
  }
  // A failed fetch shows Retry, not "Client not found"; only a 404 says that.
  if (clientError) {
    return <div className="p-4 md:p-6"><ErrorState what={t('clientsArea.errorWhat')} onRetry={() => refetchClient()} error={clientFetchError} back={{ to: '/clients' }} /></div>
  }
  if (!client) {
    return <div className="p-4 md:p-6"><ErrorState what={t('clientsArea.errorWhat')} notFound back={{ to: '/clients' }} /></div>
  }

  const TABS = [
    ['overview', t('clientOverview.tab'), t('clientOverview.tab')],
    ['orders', t('clientsArea.ordersTab', { count: clientOrders.orders.length }), t('clientsArea.tabs.orders')],
    ['catalogue', t('clientsArea.catalogueTab', { count: catalogueItems.length }), t('clientsArea.tabs.catalogue')],
    ['contacts', t('clientsArea.contactsTab', { count: contacts.length }), t('clientsArea.tabs.contacts')],
  ] as const

  return (
    <div className={isMobile ? 'px-4 pb-8 pt-2' : 'p-4 md:p-6 space-y-5'}>
      {isMobile ? (<>
        <PhoneBar back={{ to: '/clients', label: t('clientsArea.backToClients') }}>
          <button type="button" className="bar-add" onClick={() => setNewOrder(true)} aria-label={t('orders.formTitleNew')} title={t('orders.formTitleNew')}><Plus size={20} aria-hidden /></button>
          <ActionMenu label={t('common.actions')}>
            <button type="button" className="menu-item" onClick={() => setEditClient(true)}><Pencil aria-hidden /> {t('clientsArea.editClient')}</button>
            {!noCatalogue && !itemsLoading && <button type="button" className="menu-item" onClick={() => setPrintYear(new Date().getFullYear())}><Printer aria-hidden /> {t('clientsArea.printPriceList')}</button>}
            <button type="button" className="menu-item !text-red-600 dark:!text-red-400" onClick={() => setDeleting(true)}><Trash2 aria-hidden /> {t('clientsArea.deleteClient')}</button>
          </ActionMenu>
        </PhoneBar>
        <h1 className="text-[1.375rem] font-semibold leading-7 text-navy-900 [overflow-wrap:anywhere] dark:text-slate-50">{niceName(client.client_name)}</h1>
        {client.address && <p className="mt-0.5 text-sm text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{niceName(client.address)}</p>}
        {client.notes && <p className="mt-2 text-sm text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">{client.notes}</p>}
        <ScrollX className="-mx-4 mt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div role="tablist" aria-label={niceName(client.client_name)} className="flex w-max min-w-full px-2">
            {TABS.map(([key, full, short]) => (
              <button key={key} type="button" role="tab" id={`client-tab-${key}`} aria-selected={tab === key} aria-controls={`client-panel-${key}`} aria-label={full} onClick={() => setTab(key)}
                className={`relative flex min-h-[2.75rem] items-center whitespace-nowrap px-2 text-sm outline-none after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-400 ${
                  tab === key ? 'font-semibold text-navy-900 after:bg-navy-900 dark:text-slate-50 dark:after:bg-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                {short}
              </button>
            ))}
          </div>
        </ScrollX>
      </>) : (<>
      <div className="flex items-center justify-between flex-wrap gap-3">
        {/* Back sits level with the name on a phone, where the name can
            wrap; beside the whole block once docked. */}
        <div className="flex items-start dock:items-center gap-3 min-w-0">
          <button onClick={() => navigate('/clients')} className="btn-secondary !px-2.5 shrink-0" title={t('clientsArea.backToClients')} aria-label={t('clientsArea.backToClients')}>
            <ArrowLeft size={14} />
          </button>
          <div className="min-w-0">
            <h1 className="font-display font-semibold text-navy-900 leading-tight [overflow-wrap:anywhere] dark:text-slate-50">{client.client_name}</h1>
            {client.address && <p className="text-slate-500 text-xs [overflow-wrap:anywhere] dark:text-slate-400">{client.address}</p>}
          </div>
        </div>
        {/* Greyed out with nothing to print: the reason shows under it (a
            tooltip alone never shows on a phone, nor on a disabled button).
            Right-aligned, it keeps to the right edge when a long name pushes
            it onto a line of its own (it floated mid-page on a tablet). */}
        <div className="flex flex-col items-start sm:items-end sm:ml-auto gap-1 w-full sm:w-auto">
          <div className="flex flex-wrap gap-2 w-full sm:w-auto [&>button]:grow [&>button]:justify-center sm:[&>button]:grow-0">
          <button
            onClick={() => setPrintYear(new Date().getFullYear())}
            disabled={noCatalogue || itemsLoading}
            aria-describedby={noCatalogue ? 'price-list-empty' : undefined}
            className="btn-secondary inline-flex items-center gap-1.5 text-sm"
          >
            <Printer size={15} aria-hidden /> {t('clientsArea.printPriceList')}
          </button>
          <button type="button" className="btn-primary" onClick={() => setNewOrder(true)}>
            <Plus size={15} aria-hidden /> {t('orders.formTitleNew')}
          </button>
          </div>
          {noCatalogue && (
            <p id="price-list-empty" className="text-xs text-slate-500 max-w-[18rem] sm:text-right dark:text-slate-400">
              {t('clientsArea.printPriceListEmpty')}
            </p>
          )}
        </div>
      </div>

      {client.notes && (
        <div className="card p-3 bg-amber-50 border-amber-100 text-sm text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-400">
          {client.notes}
        </div>
      )}

      {/* Tabs: an overview, the client's orders, their catalogue with its
          prices, and their contacts. */}
      <div role="tablist" aria-label={client.client_name} className="flex gap-1 border-b border-slate-200 dark:border-navy-700">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            id={`client-tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`client-panel-${key}`}
            onClick={() => setTab(key)}
            // On a phone the four share the width (a long label wraps in
            // its own tab) instead of running off the right edge.
            className={`tap flex-1 sm:flex-none justify-center text-center px-2 sm:px-4 py-2 text-sm font-medium sm:whitespace-nowrap border-b-2 -mb-px transition-colors ${
              tab === key ? 'border-navy-900 text-navy-900 dark:border-slate-200 dark:text-slate-50' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      </>)}

      {tab === 'overview' && (
        <div role="tabpanel" id="client-panel-overview" aria-labelledby="client-tab-overview">
          <ClientOverview clientId={clientId} data={clientOrders} contacts={contacts} onTab={setTab} onNewOrder={() => setNewOrder(true)} />
        </div>
      )}

      {tab === 'contacts' && (
        <div role="tabpanel" id="client-panel-contacts" aria-labelledby="client-tab-contacts">
        <CrudPage<ClientContact>
          title={t('clientsArea.contactsTitle')}
          embedded
          icon={Users}
          data={contacts}
          isLoading={contactsLoading}
          isError={contactsError}
          onRetry={refetchContacts}
          searchKeys={['name', 'role', 'location_label']}
          columns={[
            { header: t('clientsArea.contact.name'), key: 'name', card: 'title', cardRender: r => r.name, render: r => (
              <span className="font-medium text-navy-900 inline-flex items-center gap-1.5 dark:text-slate-100">
                {r.name}
                {r.is_primary && <span className="badge bg-amber-50 text-amber-700 text-[11px] dark:bg-amber-500/10 dark:text-amber-400">{t('clientsArea.contact.primary')}</span>}
              </span>
            )},
            // A card leaves an empty role or phone off its line (a lone "—" there read as a value).
            { header: t('clientsArea.contact.role'), key: 'role', card: 'meta',           cardRender: r => [r.is_primary && t('clientsArea.contact.primaryContact'), niceName(r.role)].filter(Boolean).join(' · ') || null, render: r => <span className="text-slate-500 dark:text-slate-400">{r.role ?? '—'}</span> },
            // Tap to call or write (a card's tap otherwise opens the contact).
            { header: t('clientsArea.contact.phone'), key: 'phone_number', card: 'meta',    cardRender: r => r.phone_number || null, render: r => r.phone_number
                ? <a href={`tel:${r.phone_number.replace(/[^\d+]/g, '')}`} className={contactLink} title={t('qOrders.callContact', { name: r.name })}>{r.phone_number}</a>
                : <span className="text-slate-500 dark:text-slate-400">—</span> },
            // A link only for a plain address: anything after it ("?subject=…&body=…")
            // would pre-fill a message, so an odd value shows as text.
            { header: t('clientsArea.contact.email'), key: 'email', card: 'sheet',           render: r => r.email
                ? (/^[^\s@?&#/:]+@[^\s@?&#/:]+\.[^\s@?&#/:]+$/.test(r.email.trim())
                    // A long address breaks anywhere rather than widening the table.
                    ? <a href={`mailto:${r.email.trim()}`} className={`${contactLink} [overflow-wrap:anywhere]`} title={t('qOrders.emailContact', { name: r.name })}>{r.email}</a>
                    : <span className="break-all">{r.email}</span>)
                : <span className="text-slate-500 dark:text-slate-400">—</span> },
            { header: t('clientsArea.contact.location'), key: 'location_label', card: 'sheet',  render: r => <span className="text-slate-500 dark:text-slate-400">{r.location_label ?? '—'}</span> },
          ]}
          formTitle={e => e ? t('clientsArea.contact.editContact') : t('clientsArea.contact.addContact')}
          renderForm={(editing, onClose) => <ClientContactForm clientId={clientId} editing={editing} onClose={onClose} />}
          onDelete={id => delContact.mutate(id)}
          deleteMessage={r => t('clientsArea.contact.removeConfirm', { name: r.name })}
        />
        </div>
      )}

      {tab === 'catalogue' && (
        <div role="tabpanel" id="client-panel-catalogue" aria-labelledby="client-tab-catalogue">
        <CatalogueTab
          client={client}
          items={catalogueItems}
          isLoading={itemsLoading}
          isError={itemsError}
          onRetry={refetchItems}
          allPrices={groupedPrices ?? {}}
          pricesByItem={pricesByItem}
          onPrint={setPrintYear}
        />
        </div>
      )}

      {tab === 'orders' && (
        <div role="tabpanel" id="client-panel-orders" aria-labelledby="client-tab-orders">
          <ClientOrdersTab data={clientOrders} />
        </div>
      )}

      {newOrder && (
        <Modal title={t('orders.formTitleNew')} onClose={() => setNewOrder(false)}>
          <OrderForm editing={null} client={client} onClose={() => setNewOrder(false)} />
        </Modal>
      )}

      {editClient && (
        <Modal title={t('clientsArea.editClient')} onClose={() => setEditClient(false)}>
          <ClientForm editing={client} onClose={() => setEditClient(false)} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog message={`${t('clientsArea.deleteConfirm', { name: niceName(client.client_name) })} ${t('common.canUndoAfter')}`}
          onConfirm={() => { setDeleting(false); navigate('/clients'); del.mutate(client.id) }}
          onCancel={() => setDeleting(false)} />
      )}

      {printYear != null && (
        <ClientPriceListPrint
          client={client}
          year={printYear}
          items={catalogueItems}
          pricesByItem={pricesByItem}
          onClose={() => setPrintYear(null)}
        />
      )}
    </div>
  )
}