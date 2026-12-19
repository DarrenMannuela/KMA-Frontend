import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { Users, BookOpen } from 'lucide-react'
import { CrudPage } from '@/components/ui/CrudPage'
import { Form, FormField, UppercaseField } from '@/components/ui'
import { supplierHooks } from '@/hooks'
import { CATEGORY_LABELS } from '@/constants/supplierCategories'
import { SupplierCatalogueModal } from './SupplierCatalogueModal'
import type { Supplier, CreateSupplierRequest, SupplierCategory } from '@/types'
import { changedFields } from '@/utils/changedFields'

// The category values in display order; labels from CATEGORY_LABELS.
const SUPPLIER_CATEGORIES: SupplierCategory[] = [
  'sablon', 'embroidery', 'merchandise_supplier', 'uniform_supplier', 'general_supplier',
]

// Badge colors in the same families as CATEGORY_COLORS.
const CATEGORY_BADGE: Record<SupplierCategory, string> = {
  sablon:                'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
  embroidery:            'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400',
  merchandise_supplier:  'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400',
  uniform_supplier:      'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400',
  general_supplier:      'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300',
}

function SupplierForm({ editing, onClose }: { editing: Supplier | null; onClose: () => void }) {
  const { t } = useTranslation()
  const create = supplierHooks.useCreate()
  const update = supplierHooks.useUpdate()

  const [form, setForm] = useState<CreateSupplierRequest>({
    supplier_name:     editing?.supplier_name     ?? '',
    supplier_category: editing?.supplier_category ?? 'general_supplier',
  })

  const handleSubmit = () => {
    if (editing) {
      // Only what changed here, so someone else's edit to another field stands.
      update.mutate({ id: editing.id, body: changedFields(form, editing) }, { onSuccess: onClose })
    } else {
      create.mutate(form, { onSuccess: onClose })
    }
  }

  const busy = create.isPending || update.isPending

  return (
    <Form onSubmit={handleSubmit} className="space-y-4">
      <FormField label={t('suppliersArea.supplierName')} required>
        <UppercaseField className="field" placeholder={t('suppliersArea.supplierNamePlaceholder')} value={form.supplier_name}
          onChange={v => setForm(p => ({ ...p, supplier_name: v }))} />
      </FormField>
      <FormField label={t('suppliersArea.category')} required>
        <select className="field" value={form.supplier_category}
          onChange={e => setForm(p => ({ ...p, supplier_category: e.target.value as SupplierCategory }))}>
          {SUPPLIER_CATEGORIES.map(c => (
            <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
          ))}
        </select>
      </FormField>
      <div className="form-actions flex gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? t('common.saving') : editing ? t('suppliersArea.updateSupplier') : t('suppliersArea.addSupplier')}
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Form>
  )
}

// A supplier with its category's name in the current language, so the
// search finds "seragam" or "bordir", not only the stored "uniform_supplier".
type SupplierRow = Supplier & { category_label: string }

export function SuppliersPage() {
  const { t, i18n } = useTranslation()
  const { data: suppliers, isLoading, isError, refetch } = supplierHooks.useList()
  const data = useMemo<SupplierRow[] | undefined>(
    () => suppliers?.map(s => ({ ...s, category_label: CATEGORY_LABELS[s.supplier_category] ?? s.supplier_category })),
    // CATEGORY_LABELS reads the language when called, so a language switch re-labels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [suppliers, i18n.resolvedLanguage],
  )
  const del = supplierHooks.useDelete()
  const update = supplierHooks.useUpdate()
  // The supplier whose catalogue (materials, colours, prices) is open —
  // see SupplierCatalogueModal. Feeds the Kas Bon colour picker and the
  // Ledger's own swatch the same way SAI's hard-coded catalogue already does.
  const [catalogueFor, setCatalogueFor] = useState<Supplier | null>(null)

  return (
    <>
    <CrudPage<SupplierRow>
      title={t('topbar.titles.suppliers')}
      icon={Users}
      data={data}
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
      searchKeys={['supplier_name', 'category_label', 'supplier_category']}
      undoDeletes
      rowActions={r => (
        <button onClick={() => setCatalogueFor(r)} className="btn-ghost btn-sm !px-2" title={t('suppliersArea.catalogueButton')} aria-label={t('suppliersArea.catalogueButton')}>
          <BookOpen className="w-4 h-4" />
        </button>
      )}
      columns={[
        // No record-number column: it's the database's own counter, which
        // means nothing to anyone and took the first column of the table.
        { header: t('suppliersArea.name'), key: 'supplier_name', card: 'title',     primary: true, edit: { type: 'text', uppercase: true },
          render: r => <span className="font-medium text-navy-900 dark:text-slate-100">{r.supplier_name}</span> },
        { header: t('suppliersArea.category'), key: 'supplier_category', card: 'badge', sortValue: r => CATEGORY_LABELS[r.supplier_category], edit: { type: 'select', options: SUPPLIER_CATEGORIES.map(c => ({ value: c, label: CATEGORY_LABELS[c] })) },
          render: r => (
          <span className={`badge ${CATEGORY_BADGE[r.supplier_category] ?? 'badge-slate'}`}>
            {CATEGORY_LABELS[r.supplier_category] ?? r.supplier_category}
          </span>
        )},
      ]}
      formTitle={e => e ? t('suppliersArea.editSupplier') : t('suppliersArea.addSupplier')}
      renderForm={(editing, onClose) => <SupplierForm editing={editing} onClose={onClose} />}
      onDelete={id => del.mutate(id)}
      deleteMessage={r => t('suppliersArea.deleteConfirm', { name: r.supplier_name })}
      onCellEdit={(row, key, value) => {
        if (key === 'supplier_name' && !String(value ?? '').trim()) { toast.error(t('suppliersArea.nameRequired')); return }
        update.mutate({ id: row.id, body: { [key]: value } as Partial<CreateSupplierRequest> })
      }}
    />
    {catalogueFor && <SupplierCatalogueModal supplier={catalogueFor} onClose={() => setCatalogueFor(null)} />}
    </>
  )
}