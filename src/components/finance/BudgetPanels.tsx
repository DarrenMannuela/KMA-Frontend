import { useId, useMemo, useState } from 'react'
import { Pencil, Plus, Repeat, Scale, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { Form, FormField } from '@/components/ui'
import { formatRp } from '@/utils/money'
import { Modal } from '@/components/ui/Modal'
import { PhoneList, PhoneRow } from '@/components/ui/phone'
import { PictureTile } from '@/components/ui/PictureTile'
import { useIsMobile } from '@/hooks/useIsMobile'
import { niceName } from '@/utils/niceName'
import {
  useBudgets, useSetBudget, useRecurringCosts, useSaveRecurringCost, useDeleteRecurringCost, usePostRecurringMonth, useFinanceHeaders,
} from '@/hooks'
import { suggestNextKasBonId } from '@/utils/KasBonId'
import { localDay, monthLabel } from '@/utils/MonthUtils'
import type { RecurringCost } from '@/types'
import { expenseLook } from './costPictures'
import { Meter } from './FinanceCharts'
import { budgetLabel, budgetTotal, budgetUsage, monthKey } from './financeStats'
import { PocketBudget, PocketHead } from './PocketHead'
import type { LedgerRow } from './ledgerModel'
import { onAmountPaste } from '@/utils/NumberFormat'

/** "2026-11" (a recurring cost's last month added) as "November 2026". */
function postedLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return y && m ? monthLabel(y, m - 1) : key
}

/** An empty panel: what goes here, and the one button that starts it — the
 *  small text link in the corner was easy to miss beside a blank card. */
function EmptyPanel({ icon: Icon, title, body, action, onAction }: {
  icon: React.ElementType; title: string; body: string; action: React.ReactNode; onAction: () => void
}) {
  return (
    <div className="flex flex-col items-center text-center px-2 py-6">
      <span className="w-10 h-10 rounded-xl bg-navy-50 text-navy-600 flex items-center justify-center dark:bg-white/10 dark:text-slate-300" aria-hidden><Icon size={18} /></span>
      <p className="mt-3 text-sm font-semibold text-navy-900 dark:text-slate-50">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{body}</p>
      <button type="button" className="btn-primary btn-sm mt-4" onClick={onAction}>{action}</button>
    </div>
  )
}

/** One of the page's two cards on a phone. */
function PhoneCard({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="soft-card mt-4 overflow-hidden px-4 pb-3 pt-2">
      <div className="flex min-h-[2.75rem] items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-bold tracking-[-0.01em] text-navy-900 dark:text-white">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** The same on a phone, under its heading: a sentence and a quiet button. */
function PhoneEmpty({ body, action, onAction }: { body: string; action: string; onAction: () => void }) {
  return (
    <>
      <p className="text-sm text-slate-600 dark:text-slate-300">{body}</p>
      <button type="button" className="btn-secondary mb-1 mt-3 w-full justify-center" onClick={onAction}>{action}</button>
    </>
  )
}

/** This month's spending against the budgets set for it. */
export function BudgetPanel({ year, month, costs, categories, picker }: {
  year: number; month: number; costs: LedgerRow[]; categories: string[]
  /** The month's picker, for the top of a phone's page. */
  picker: React.ReactNode
}) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const { data: budgets = [] } = useBudgets()
  const [editing, setEditing] = useState(false)
  // A whole-scope budget (no category) is named in the app's language, as the
  // notifications and the Finance overview name it.
  const uses = useMemo(() => budgetUsage(budgets, costs, monthKey(year, month)), [budgets, costs, year, month])
  const lines = useMemo(() => uses.map(u => ({ b: u.budget, label: budgetLabel(u.budget, t), spent: u.spent })), [uses, t])

  if (isMobile) {
    const all = budgetTotal(uses)
    const inMonth = costs.filter(c => localDay(c.date).slice(0, 7) === monthKey(year, month)).reduce((n, c) => n + c.total, 0)
    return (<>
      <PocketHead picture="piggy" title={t('sectionShort.budgets')} period={picker} amount={formatRp(all.budget ? all.spent : inMonth)} note={t('financePhone.spentIn', { month: monthLabel(year, month) })}>
        {all.budget > 0 && <PocketBudget spent={all.spent} budget={all.budget} text={t('ledgerPhone.ofBudget', { percent: Math.round((all.spent / all.budget) * 100), amount: formatRp(all.budget) })} />}
      </PocketHead>
      <PhoneCard title={t('financePhone.limits')} aside={lines.length > 0 && <button type="button" className="gold-link" onClick={() => setEditing(true)}>{t('common.edit')}</button>}>
        {!lines.length ? <PhoneEmpty body={t('qFinance.budgets.noBudgetsBody')} action={t('finance.budgets.setBudgets')} onAction={() => setEditing(true)} /> : (
          <PhoneList>
            {lines.map(({ b, label, spent: s }) => (
              <PhoneRow key={b.id} name={niceName(label)} meta={`${formatRp(s)} / ${formatRp(b.amount)}`}
                amount={<span className={s > b.amount ? 'text-red-600 dark:text-red-400' : ''}>{Math.round((s / b.amount) * 100)}%</span>}>
                <div className="mt-2"><Meter value={s} max={b.amount} /></div>
              </PhoneRow>
            ))}
          </PhoneList>
        )}
      </PhoneCard>
      {editing && <BudgetEditor categories={categories} onClose={() => setEditing(false)} />}
    </>)
  }
  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h3 className="section-title">{t('finance.budgets.budgetsHeading', { month: monthLabel(year, month) })}</h3>
        {/* -mr-2: the plain button's text lines up with the card's edge, which
            (with its narrower padding) leaves it room beside the title on a phone. */}
        {lines.length > 0 && <button className="ml-auto -mr-2 btn-ghost btn-sm !px-2" onClick={() => setEditing(true)}><Pencil size={13} aria-hidden className="hidden sm:block" /> {t('finance.budgets.setBudgets')}</button>}
      </div>
      {!lines.length ? (
        <EmptyPanel icon={Scale} title={t('qFinance.budgets.noBudgetsTitle')} body={t('qFinance.budgets.noBudgetsBody')}
          action={<><Pencil size={13} aria-hidden /> {t('finance.budgets.setBudgets')}</>} onAction={() => setEditing(true)} />
      ) : (
        <ul className="space-y-4">
          {lines.map(({ b, label, spent: s }) => {
            const look = b.category ? expenseLook(b.category) : b.scope === 'production' ? { picture: 'sewing' as const, look: 'gold' as const } : { picture: 'tools' as const, look: 'sky' as const }
            return (
            <li key={b.id} className="flex items-center gap-3">
              <PictureTile name={look.picture} look={look.look} size={40} />
              <div className="min-w-0 flex-1">
              {/* The figures stay whole: on a phone they sit under the name on
                  every row (not only where they'd break mid-amount beside it). */}
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm mb-1.5">
                <span className="min-w-0 basis-full font-medium text-navy-900 sm:basis-auto dark:text-slate-50">{label}</span>
                <span className="ml-auto flex items-baseline gap-2 whitespace-nowrap">
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">{formatRp(s)} / {formatRp(b.amount)}</span>
                  <span className={`w-10 text-right text-xs tabular-nums ${s > b.amount ? 'text-red-600 font-semibold dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>{Math.round((s / b.amount) * 100)}%</span>
                </span>
              </div>
              <Meter value={s} max={b.amount} />
              </div>
            </li>
            )
          })}
        </ul>
      )}
      {editing && <BudgetEditor categories={categories} onClose={() => setEditing(false)} />}
    </div>
  )
}

function BudgetEditor({ categories, onClose }: { categories: string[]; onClose: () => void }) {
  const { t } = useTranslation()
  const { data: budgets = [] } = useBudgets()
  const setBudget = useSetBudget()
  const rows = [
    { scope: 'production' as const, category: '', label: t('finance.budgets.allProduction') },
    { scope: 'operation' as const, category: '', label: t('finance.budgets.allOperations') },
    ...[...new Set([...categories, ...budgets.filter(b => b.scope === 'operation' && b.category).map(b => b.category)])].sort()
      .map(c => ({ scope: 'operation' as const, category: c, label: c })),
  ]
  const current = (scope: string, category: string) => budgets.find(b => b.scope === scope && b.category === category)?.amount ?? 0
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map(r => [`${r.scope}|${r.category}`, current(r.scope, r.category) ? String(current(r.scope, r.category)) : ''])))
  const [newCategory, setNewCategory] = useState('')

  const save = async () => {
    const failed: string[] = []
    let saved = 0
    for (const r of rows) {
      const amount = Number(values[`${r.scope}|${r.category}`] || 0)
      if (amount !== current(r.scope, r.category)) {
        try { await setBudget.mutateAsync({ scope: r.scope, category: r.category, amount }); saved++ }
        catch { failed.push(r.label) }
      }
    }
    if (newCategory.trim() && Number(values.__new || 0) > 0) {
      try { await setBudget.mutateAsync({ scope: 'operation', category: newCategory.trim().toUpperCase(), amount: Number(values.__new) }); saved++ }
      catch { failed.push(newCategory.trim()) }
    }
    if (failed.length) { toast.error(t('finance.budgets.saveFailed', { items: failed.join(', ') })); return }
    // Says it's done (the dialog just closed before).
    if (saved) toast.success(t('finance.budgets.saved', { count: saved }))
    onClose()
  }

  return (
    <Modal title={t('finance.budgets.modalTitle')} onClose={onClose}>
      <Form onSubmit={save} className="space-y-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('finance.budgets.modalHint')}</p>
        {rows.map(r => {
          const k = `${r.scope}|${r.category}`
          return (
            <label key={k} className="flex items-center gap-3">
              <span className={`flex-1 text-sm ${r.category ? 'text-slate-600 pl-3 dark:text-slate-300' : 'font-medium text-navy-900 dark:text-slate-50'}`}>{r.label}</span>
              <input className="field !w-40 text-right font-mono" inputMode="numeric" placeholder="—"
                value={values[k] ? Number(values[k]).toLocaleString('id-ID') : ''}
                onChange={e => setValues(v => ({ ...v, [k]: e.target.value.replace(/\D/g, '').slice(0, 12) }))}
                onPaste={onAmountPaste(d => setValues(v => ({ ...v, [k]: d.slice(0, 12) })))} />
            </label>
          )
        })}
        <div className="flex items-center gap-3 pt-2">
          <input className="field flex-1 min-w-0" aria-label={t('finance.budgets.anotherCategoryPlaceholder')} placeholder={t('finance.budgets.anotherCategoryPlaceholder')} value={newCategory} onChange={e => setNewCategory(e.target.value.toUpperCase())} />
          <input className="field !w-40 text-right font-mono" inputMode="numeric" placeholder="—"
            value={values.__new ? Number(values.__new).toLocaleString('id-ID') : ''}
            aria-label={t('finance.budgets.amountEachMonth')}
            onChange={e => setValues(v => ({ ...v, __new: e.target.value.replace(/\D/g, '').slice(0, 12) }))}
            onPaste={onAmountPaste(d => setValues(v => ({ ...v, __new: d.slice(0, 12) })))} />
        </div>
        <div className="form-actions flex gap-2 pt-2">
          <button type="submit" className="btn-primary" disabled={setBudget.isPending}>{t('finance.budgets.saveBudgets')}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

/** Costs that come back every month, and a button to add this month's. */
export function RecurringPanel({ categories }: { categories: string[] }) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const { data: costs = [] } = useRecurringCosts()
  const { data: headers = [] } = useFinanceHeaders()
  const save = useSaveRecurringCost()
  const remove = useDeleteRecurringCost()
  const post = usePostRecurringMonth()
  const [editing, setEditing] = useState<Partial<RecurringCost> | null>(null)

  const now = new Date()
  const key = monthKey(now.getFullYear(), now.getMonth())
  const due = costs.filter(c => c.active && (!c.last_posted || c.last_posted < key))
  const dueTotal = due.reduce((n, c) => n + c.price, 0)
  const monthlyTotal = costs.filter(c => c.active).reduce((n, c) => n + c.price, 0)

  const postMonth = () => post.mutate({
    month: key,
    header_id: suggestNextKasBonId(headers, now.getFullYear()),
    date: `${key}-${String(now.getDate()).padStart(2, '0')}`,
    // Named in the app's language on the sheet and the printed Kas Bon
    // ("BIAYA RUTIN DESEMBER 2026"; the server wrote "RECURRING COSTS 2026-12").
    description: t('finance.budgets.recurringKasBon', { month: monthLabel(now.getFullYear(), now.getMonth()) }).toUpperCase(),
  })

  const startNew = () => setEditing({ active: true, category: '', description: '', price: 0, last_posted: '' })
  const editor = editing && (
      <RecurringEditor value={editing} categories={categories}
        onSave={v => save.mutate(v as RecurringCost, { onSuccess: () => setEditing(null) })}
        onDelete={editing.id ? () => remove.mutate(editing.id!, { onSuccess: () => setEditing(null) }) : undefined}
        onClose={() => setEditing(null)} />
  )
  if (isMobile) {
    const month = monthLabel(now.getFullYear(), now.getMonth())
    return (
      <PhoneCard title={t('finance.budgets.recurringCosts')} aside={costs.length > 0 && <button type="button" className="gold-link" onClick={startNew}>{t('finance.budgets.add')}</button>}>
        {!costs.length ? <PhoneEmpty body={t('finance.budgets.noRecurringYet')} action={t('qFinance.budgets.addRecurring')} onAction={startNew} /> : (<>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('finance.budgets.aMonth', { amount: formatRp(monthlyTotal) })}</p>
          <PhoneList>
            {costs.map(c => (
              <PhoneRow key={c.id} name={niceName(c.description || c.category)} amount={formatRp(c.price)} onClick={() => setEditing(c)} opens="dialog"
                meta={[c.description && niceName(c.category), !c.active ? t('finance.budgets.paused') : c.last_posted && postedLabel(c.last_posted)].filter(Boolean).join(' · ')}
                lead={<input type="checkbox" className="h-5 w-5" checked={c.active} aria-label={t('qFinance.budgets.includeEachMonth', { name: c.description || c.category })} onChange={e => save.mutate({ ...c, active: e.target.checked })} />} />
            ))}
          </PhoneList>
          {due.length ? (
            <button type="button" className="btn-primary mt-4 w-full justify-center" onClick={postMonth} disabled={post.isPending}>
              {t('finance.budgets.addMonthCosts', { month, count: due.length, total: formatRp(dueTotal).replace(' ', '\u00a0') })}
            </button>
          ) : <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t('finance.budgets.allAddedFor', { month })}</p>}
        </>)}
        {editor}
      </PhoneCard>
    )
  }
  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h3 className="section-title">{t('finance.budgets.recurringCosts')}</h3>
        {costs.length > 0 && <>
          {/* On a phone the monthly total goes under the title, so Add stays beside it. */}
          <span className="order-last w-full -mt-2.5 text-xs text-slate-500 sm:order-none sm:w-auto sm:mt-0 dark:text-slate-400">{t('finance.budgets.aMonth', { amount: formatRp(monthlyTotal) })}</span>
          <button className="ml-auto -mr-2 btn-ghost btn-sm !px-2" onClick={startNew}><Plus size={13} /> {t('finance.budgets.add')}</button>
        </>}
      </div>
      {!costs.length ? (
        <EmptyPanel icon={Repeat} title={t('qFinance.budgets.noRecurringTitle')} body={t('finance.budgets.noRecurringYet')}
          action={<><Plus size={13} aria-hidden /> {t('qFinance.budgets.addRecurring')}</>} onAction={startNew} />
      ) : (
        <ul>
          {costs.map(c => (
            <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
              <label className="tap-square -m-2 inline-flex items-center justify-center p-2" title={c.active ? t('finance.budgets.active') : t('finance.budgets.paused')}>
                <input type="checkbox" checked={c.active} aria-label={t('qFinance.budgets.includeEachMonth', { name: c.description || c.category })} onChange={e => save.mutate({ ...c, active: e.target.checked })} />
              </label>
              {(look => <PictureTile name={look.picture} look={c.active ? look.look : 'sand'} size={40} />)(expenseLook(c.category, c.description))}
              <button className="flex-1 min-w-0 text-left min-h-[2.75rem] dock:min-h-0" onClick={() => setEditing(c)}>
                <span className={`block truncate font-medium ${c.active ? 'text-navy-900 dark:text-slate-50' : 'text-slate-500 line-through dark:text-slate-400'}`}>{c.description || c.category}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{c.category}{c.last_posted ? ` ${t('finance.budgets.lastAdded', { date: postedLabel(c.last_posted) })}` : ''}</span>
              </button>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{formatRp(c.price)}</span>
            </li>
          ))}
        </ul>
      )}
      {costs.length > 0 && (
        <div className="mt-3">
          {due.length ? (
            <button className="btn-primary w-full justify-center" onClick={postMonth} disabled={post.isPending}>
              {t('finance.budgets.addMonthCosts', { month: monthLabel(now.getFullYear(), now.getMonth()), count: due.length, total: formatRp(dueTotal) })}
            </button>
          ) : (
            <p className="text-xs text-center text-green-700 dark:text-green-400">{t('finance.budgets.allAddedFor', { month: monthLabel(now.getFullYear(), now.getMonth()) })}</p>
          )}
        </div>
      )}
      {editor}
    </div>
  )
}

function RecurringEditor({ value, categories, onSave, onDelete, onClose }: {
  value: Partial<RecurringCost>
  categories: string[]
  onSave: (v: Partial<RecurringCost>) => void
  onDelete?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [v, setV] = useState(value)
  // An empty category or an amount of 0 is said under its field on save (see Form).
  return (
    <Modal title={value.id ? t('finance.budgets.editModalTitleEdit') : t('finance.budgets.editModalTitleNew')} onClose={onClose} size="sm">
      <Form onSubmit={() => onSave(v)} className="space-y-3">
        <FormField label={t('finance.budgets.category')} required>
          <input className="field" list="recurring-categories" value={v.category ?? ''} onChange={e => setV({ ...v, category: e.target.value.toUpperCase() })} placeholder={t('finance.budgets.categoryPlaceholder')} />
          <datalist id="recurring-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
        </FormField>
        <FormField label={t('finance.budgets.description')}>
          <input className="field" value={v.description ?? ''} onChange={e => setV({ ...v, description: e.target.value.toUpperCase() })} placeholder={t('finance.budgets.descriptionPlaceholder')} />
        </FormField>
        <FormField label={t('finance.budgets.amountEachMonth')} required invalid={t('formCheck.moreThanZero', { field: t('finance.budgets.amountEachMonth') })}>
          <input className="field font-mono" inputMode="numeric" pattern=".*[1-9].*" value={v.price ? v.price.toLocaleString('id-ID') : ''} onChange={e => setV({ ...v, price: Number(e.target.value.replace(/\D/g, '').slice(0, 12)) })} onPaste={onAmountPaste(d => setV({ ...v, price: Number(d.slice(0, 12)) }))} />
        </FormField>
        <div className="form-actions flex items-center gap-2 pt-1">
          <button type="submit" className="btn-primary">{t('common.save')}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
          <span className="hidden dock:block flex-1" />
          {onDelete && <button type="button" className="btn-ghost text-red-600 dark:text-red-400" onClick={onDelete}><Trash2 size={14} /> {t('common.delete')}</button>}
        </div>
      </Form>
    </Modal>
  )
}
