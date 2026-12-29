import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { Building2, ArrowRight } from 'lucide-react'
import { CrudPage } from '@/components/ui/CrudPage'
import { Form, FormField, UppercaseField } from '@/components/ui'
import { clientHooks } from '@/hooks'
import type { Client, CreateClientRequest } from '@/types'
import { changedFields } from '@/utils/changedFields'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDateLocale } from '@/i18n/dateLocale'
import { formatRp } from '@/utils/money'
import { useClientSummaries } from './useClientSummaries'
import { PocketHead } from '@/components/finance/PocketHead'
import { Initials } from '@/components/ui/Initials'

/** A name as it's saved: no spaces around it, one between words. */
const tidyName = (n: string) => n.trim().replace(/\s+/g, ' ')

export function ClientForm({ editing, onClose }: { editing: Client | null; onClose: () => void }) {
  const { t } = useTranslation()
  // Typing starts in the name on a computer (focus sat on the box); a phone
  // keeps its keyboard down until a field is tapped.
  const isMobile = useIsMobile()
  const create = clientHooks.useCreate()
  const update = clientHooks.useUpdate()
  const { data: clients = [] } = clientHooks.useList()

  const [form, setForm] = useState<CreateClientRequest>({
    client_name: editing?.client_name ?? '',
    address:     editing?.address     ?? null,
    notes:       editing?.notes       ?? null,
  })

  // The same client again, told before saving: names are compared without
  // case or spacing ("  pt  abc " is PT ABC; a browser shows both the same),
  // as the server does. The message links to the one already there.
  const sameName = (n: string) => tidyName(n).toUpperCase()
  const twin = form.client_name.trim()
    ? clients.find(c => c.id !== editing?.id && sameName(c.client_name) === sameName(form.client_name))
    : undefined
  const nameTaken = !!twin

  const handleSubmit = () => {
    if (nameTaken) return
    const body = { ...form, client_name: tidyName(form.client_name) }
    if (editing) {
      // Only what changed here, so someone else's edit to another field stands.
      update.mutate({ id: editing.id, body: changedFields(body, editing) }, { onSuccess: onClose })
    } else {
      create.mutate(body, { onSuccess: onClose })
    }
  }

  const busy = create.isPending || update.isPending

  return (
    <Form onSubmit={handleSubmit} className="space-y-4">
      <FormField label={t('clientsArea.clientName')} required>
        <UppercaseField className="field" autoFocus={!isMobile} placeholder={t('clientsArea.clientNamePlaceholder')} value={form.client_name}
          onChange={v => setForm(p => ({ ...p, client_name: v }))} />
        {twin && (
          <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
            {t('clientsArea.nameTakenShort')}{' '}
            <Link to={`/clients/${twin.id}`} onClick={onClose} className="underline underline-offset-2 hover:text-red-800 dark:hover:text-red-300">
              {t('clientsArea.openExisting')}
            </Link>
          </p>
        )}
      </FormField>
      <FormField label={t('clientsArea.address')}>
        <UppercaseField as="textarea" className="field resize-none" rows={2} placeholder={t('clientsArea.addressPlaceholder')} value={form.address ?? ''}
          onChange={v => setForm(p => ({ ...p, address: v || null }))} />
      </FormField>
      <FormField label={t('clientsArea.notes')}>
        <UppercaseField as="textarea" className="field resize-none" rows={2} value={form.notes ?? ''}
          onChange={v => setForm(p => ({ ...p, notes: v || null }))} />
      </FormField>
      <div className="form-actions flex gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={busy || nameTaken}>
          {busy ? t('common.saving') : editing ? t('clientsArea.updateClient') : t('clientsArea.addClient')}
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Form>
  )
}

// Purely the list now — "Catalogue & POC" navigates to /clients/:id
// (a real route, see App.tsx) instead of swapping local state, same
// pattern DeliveryPage uses to link to DeliveryDetailPage.
export function ClientsPage() {
  const { data, isLoading, isError, refetch } = clientHooks.useList()
  const del = clientHooks.useDelete()
  const update = clientHooks.useUpdate()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const locale = useDateLocale()
  const summaries = useClientSummaries()
  const none = <span className="text-slate-400 dark:text-slate-500">—</span>
  const owed = (r: Client) => {
    const s = summaries.get(r.id)
    return s?.owed ? <span className={`font-mono tabular-nums whitespace-nowrap ${s.overdue ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-slate-50'}`}>{formatRp(s.owed)}</span> : null
  }

  return (
    <CrudPage<Client>
      title={t('clientsArea.title')}
      phoneHead={<PocketHead title={t('clientsArea.title')} back={{ to: '/orders', label: t('orders.backToOrders') }} picture="building" amount={t('phoneOrders.clients', { count: data?.length ?? 0 })}
        note={t('phoneOrders.withRunning', { count: [...summaries.values()].filter(s => s.running > 0).length })} />}
      tableLead
      phoneLead={(r, size) => <Initials name={r.client_name} size={size} />}
      icon={Building2}
      data={data}
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
      searchKeys={['client_name', 'address']}
      rowHref={r => `/clients/${r.id}`}
      undoDeletes
      columns={[
        // No record-number column: it's the database's own counter, which
        // means nothing to anyone and took the first column of the table.
        { header: t('clientsArea.clientName'), key: 'client_name', card: 'title', primary: true, edit: { type: 'text', uppercase: true },
          render: r => <span className="font-medium text-navy-900 dark:text-slate-100">{r.client_name}</span> },
        // How things stand with them: what's running, what they owe, and when
        // they last ordered.
        { header: t('clientOverview.list.orders'), key: 'orders', card: 'meta', wideOnly: 'lg', align: 'right', sortValue: r => summaries.get(r.id)?.orders ?? 0,
          cardRender: r => { const s = summaries.get(r.id); return s?.orders ? `${t('clientOverview.orders', { count: s.orders })}${s.running ? ` · ${t('clientOverview.list.runningCount', { count: s.running })}` : ''}` : null },
          render: r => { const s = summaries.get(r.id); return s?.orders ? <span className="block text-right whitespace-nowrap tabular-nums">{s.orders}{s.running > 0 && <span className="block text-xs text-slate-500 dark:text-slate-400">{t('clientOverview.list.runningCount', { count: s.running })}</span>}</span> : none } },
        { header: t('clientOverview.list.owed'), key: 'owed', card: 'amount', align: 'right', sortValue: r => summaries.get(r.id)?.owed ?? 0,
          cardRender: owed, render: r => owed(r) ?? none },
        { header: t('clientOverview.list.lastOrder'), key: 'last_order', card: 'sheet', wideOnly: 'xl', sortValue: r => summaries.get(r.id)?.lastOrder ?? null,
          render: r => { const d = summaries.get(r.id)?.lastOrder; return d ? <span className="whitespace-nowrap">{format(new Date(d), 'dd MMM yyyy', { locale })}</span> : none } },
        { header: t('clientsArea.address'), key: 'address', card: 'sheet', edit: { type: 'text', uppercase: true, value: r => r.address ?? '' },
          render: r => <span className="text-slate-500 dark:text-slate-400">{r.address ?? '—'}</span> },
        // The link to the client's page; its key must differ from the ID
        // column's. Headed (an empty header is unnamed to a screen reader),
        // so the link itself just says "View".
        { header: t('clientOverview.list.details'), key: 'catalogue_link', card: 'hide', render: r => (
          <button
            onClick={(e) => { e.stopPropagation(); navigate(`/clients/${r.id}`) }}
            aria-label={`${t('common.view')} ${r.client_name}`}
            className="tap inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-navy-600 hover:text-navy-800 dark:text-navy-200 dark:hover:text-white"
          >
            {t('common.view')} <ArrowRight size={14} aria-hidden />
          </button>
        )},
      ]}
      formTitle={e => e ? t('clientsArea.editClient') : t('clientsArea.addClient')}
      renderForm={(editing, onClose) => <ClientForm editing={editing} onClose={onClose} />}
      onDelete={id => del.mutate(id)}
      deleteMessage={r => t('clientsArea.deleteConfirm', { name: r.client_name })}
      onCellEdit={(row, key, value) => {
        if (key === 'client_name' && !String(value ?? '').trim()) { toast.error(t('clientsArea.nameRequired')); return }
        if (key === 'client_name') value = tidyName(String(value))
        update.mutate({ id: row.id, body: { [key]: value || null } as Partial<CreateClientRequest> })
      }}
    />
  )
}