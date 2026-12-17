import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Account, type AccountType, type Category } from '../db'
import { formatPaise, toPaise } from '../money'
import { setBudget, useBudgets, useCatalog, useSettings, type Theme } from '../hooks'
import { Card, Icon, IconButton, PrimaryButton, ScreenHeader, Segmented, Sheet, toast, type IconName, ask } from '../ui'
import { InstallPanel } from './Install'
import { MAX_BACKUP_BYTES, backupFilename, csvFilename, downloadText, exportCsv, exportJson, importJson, paiseToDecimal, parseBackup } from '../backup'

export type Props = Record<string, never>

// ---------- Small building blocks ----------

function Row({ label, hint, children, htmlFor }: { label: string; hint?: string; children?: ReactNode; htmlFor?: string }) {
  const Lbl = htmlFor ? 'label' : 'span'
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line py-2 last:border-b-0">
      <Lbl htmlFor={htmlFor} className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-mut">{hint}</span>}
      </Lbl>
      {children}
    </div>
  )
}

/** Full-width tappable row that opens something. */
function NavRow({ label, hint, icon, onClick, tone }: { label: string; hint?: string; icon?: IconName; onClick: () => void; tone?: 'danger' }) {
  return (
    <button onClick={onClick}
      className={`flex min-h-12 w-full items-center gap-3 border-b border-line py-2 text-left last:border-b-0 active:opacity-70 ${tone === 'danger' ? 'text-red' : ''}`}>
      {icon && <Icon name={icon} size={20} className={tone === 'danger' ? '' : 'text-mut'} />}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-mut">{hint}</span>}
      </span>
      <Icon name="chevronR" size={18} className="text-mut" />
    </button>
  )
}

function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string }) {
  return (
    <button id={id} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className="grid h-11 w-14 flex-none place-items-center">
      <span className={`relative block h-7 w-12 rounded-full transition-colors ${checked ? 'bg-acc' : 'bg-card2 border border-line'}`}>
        <span className={`absolute top-1/2 left-0.5 h-6 w-6 -translate-y-1/2 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

const inputCls = 'h-11 rounded-xl border border-line bg-card2 px-3 text-tx placeholder:text-mut'

/** ₹ input: shows a leading rupee sign. */
function RupeeInput({ id, value, onChange, onCommit, label }: {
  id: string; value: string; onChange: (v: string) => void; onCommit?: () => void; label?: string
}) {
  return (
    <div className="flex h-11 w-36 flex-none items-center rounded-xl border border-line bg-card2 px-3 focus-within:outline-2 focus-within:outline-acc">
      <span className="text-mut" aria-hidden="true">₹</span>
      <input id={id} aria-label={label} inputMode="decimal" autoComplete="off" placeholder="No limit" value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
        onBlur={onCommit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        className="w-full min-w-0 bg-transparent pl-1 text-right outline-none" />
    </div>
  )
}

const toInput = (p: number | null | undefined) => (p ? paiseToDecimal(p).replace(/\.00$/, '') : '')

// ---------- Budget ----------

function TotalBudget() {
  const { total } = useBudgets()
  const [v, setV] = useState(() => toInput(total))
  const [seen, setSeen] = useState(total)
  if (seen !== total) { setSeen(total); setV(toInput(total)) } // sync when the stored budget changes
  const commit = () => {
    if (v.trim() === '') { if (total != null) { setBudget(undefined, null); toast('Monthly budget cleared') } return }
    const p = toPaise(v)
    if (p == null) { toast('Enter an amount like 15000'); setV(toInput(total)); return }
    if (p === total) return
    setBudget(undefined, p || null)
    toast(p ? 'Monthly budget saved' : 'Monthly budget cleared')
  }
  return (
    <Row label="Monthly budget" hint="All spending in a month" htmlFor="budget-total">
      <RupeeInput id="budget-total" value={v} onChange={setV} onCommit={commit} />
    </Row>
  )
}

function CategoryBudgetsSheet({ byCat, onClose }: { byCat: Map<number, number>; onClose: () => void }) {
  const { categories } = useCatalog()
  const expense = categories.filter((c) => c.kind === 'expense')
  const [vals, setVals] = useState<Record<number, string>>(() => Object.fromEntries([...byCat].map(([k, p]) => [k, toInput(p)])))
  const bad = expense.filter((c) => (vals[c.id!] ?? '').trim() !== '' && toPaise(vals[c.id!]) == null)
  const save = async () => {
    for (const c of expense) {
      const s = (vals[c.id!] ?? '').trim()
      const p = s === '' ? null : toPaise(s)
      if ((p || null) !== (byCat.get(c.id!) ?? null)) await setBudget(c.id!, p || null)
    }
    toast('Category budgets saved')
    onClose()
  }
  return (
    <Sheet title="Category budgets" onClose={onClose}
      footer={<PrimaryButton onClick={save} disabled={bad.length > 0}>{bad.length ? 'Fix the highlighted amounts' : 'Save budgets'}</PrimaryButton>}>
      <p className="mb-2 text-sm text-mut">Leave blank for no limit. Limits reset each month.</p>
      {expense.map((c) => (
        <Row key={c.id} label={`${c.icon} ${c.name}`} htmlFor={`cb-${c.id}`}
          hint={bad.includes(c) ? 'Not a valid amount' : undefined}>
          <RupeeInput id={`cb-${c.id}`} value={vals[c.id!] ?? ''} onChange={(s) => setVals((o) => ({ ...o, [c.id!]: s }))} />
        </Row>
      ))}
      <div className="h-3" />
    </Sheet>
  )
}

// ---------- Categories ----------

const PALETTE = ['#ff8a65', '#ffb74d', '#fff176', '#81c784', '#3ecf8e', '#4dd0e1', '#64b5f6', '#9575cd', '#ba68c8', '#f06292', '#e57373', '#90a4ae']

/** Keep only the first visible character (emoji may be several code units). */
function firstGrapheme(s: string): string {
  const t = s.trim()
  if (!t) return ''
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter
  if (Seg) for (const g of new Seg(undefined, { granularity: 'grapheme' }).segment(t)) return g.segment
  return Array.from(t)[0]
}

function CategoryEditor({ cat, onDone }: { cat: Category | null; onDone: () => void }) {
  const [name, setName] = useState(cat?.name ?? '')
  const [icon, setIcon] = useState(cat?.icon ?? '📦')
  const [colour, setColour] = useState(cat?.colour ?? PALETTE[6])
  const [kind, setKind] = useState<Category['kind']>(cat?.kind ?? 'expense')
  const [isBill, setIsBill] = useState(cat?.isBill ?? false)
  const uses = useLiveQuery(() => (cat?.id != null ? db.transactions.where('categoryId').equals(cat.id).count() : 0), [cat?.id], 0)
  const ok = name.trim().length > 0 && icon.length > 0

  const save = async () => {
    const row = { name: name.trim(), icon, colour, kind, isBill: kind === 'expense' && isBill }
    if (cat?.id != null) await db.categories.update(cat.id, row)
    else await db.categories.add({ ...row, isSystem: false })
    toast(cat ? 'Category updated' : 'Category added')
    onDone()
  }
  const remove = async () => {
    if (cat?.id == null || uses > 0) return
    if (!(await ask(`Delete “${cat.name}”?`))) return
    await db.transaction('rw', db.categories, db.budgets, async () => {
      await db.categories.delete(cat.id!)
      await db.budgets.where('categoryId').equals(cat.id!).delete()
    })
    toast('Category deleted')
    onDone()
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="flex gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="cat-icon" className="text-xs font-medium text-mut">Icon</label>
          <input id="cat-icon" value={icon} onChange={(e) => setIcon(firstGrapheme(e.target.value) || '')}
            className={`${inputCls} w-14 text-center text-xl`} style={{ background: colour + '26' }} />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="cat-name" className="text-xs font-medium text-mut">Name</label>
          <input id="cat-name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pets" className={inputCls} />
        </div>
      </div>
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-mut">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {PALETTE.map((c, i) => (
            <button key={c} onClick={() => setColour(c)} aria-label={`Colour ${i + 1}`} aria-pressed={colour === c}
              className={`press grid h-11 w-11 place-items-center rounded-full border-2 ${colour === c ? 'border-tx' : 'border-transparent'}`}>
              <span className="grid h-8 w-8 place-items-center rounded-full" style={{ background: c }}>
                {colour === c && <Icon name="check" size={16} className="text-black/70" />}
              </span>
            </button>
          ))}
        </div>
      </fieldset>
      <Segmented label="Kind" value={kind} onChange={setKind}
        options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
      {kind === 'expense' && (
        <Row label="Counts as a bill" hint="Left out of your usual day" htmlFor="cat-bill">
          <Switch id="cat-bill" checked={isBill} onChange={setIsBill} label="Counts as a bill" />
        </Row>
      )}
      <PrimaryButton onClick={save} disabled={!ok}>{cat ? 'Save changes' : 'Add category'}</PrimaryButton>
      {cat && (
        <div>
          <PrimaryButton tone="danger" onClick={remove} disabled={uses > 0}>Delete category</PrimaryButton>
          {uses > 0 && <p className="mt-2 text-center text-xs text-mut">In use by {uses} {uses === 1 ? 'entry' : 'entries'} — move them first</p>}
        </div>
      )}
    </div>
  )
}

function CategoriesSheet({ onClose }: { onClose: () => void }) {
  const { categories } = useCatalog()
  const [edit, setEdit] = useState<Category | null | undefined>(undefined) // undefined = list, null = new
  const back = useCallback(() => setEdit(undefined), [])
  const groups: [string, Category[]][] = [
    ['Spending', categories.filter((c) => c.kind === 'expense')],
    ['Income', categories.filter((c) => c.kind === 'income')],
  ]
  if (edit !== undefined) {
    return (
      <Sheet title={edit ? 'Edit category' : 'New category'} onClose={back}>
        <CategoryEditor key={edit?.id ?? 'new'} cat={edit} onDone={back} />
      </Sheet>
    )
  }
  return (
    <Sheet title="Categories" onClose={onClose} footer={<PrimaryButton onClick={() => setEdit(null)}>Add category</PrimaryButton>}>
      {groups.map(([title, list]) => (
        <section key={title} className="mb-3">
          <h3 className="mt-2 mb-1 text-[13px] font-semibold text-mut">{title}</h3>
          {list.map((c) => (
            <button key={c.id} onClick={() => setEdit(c)} className="flex min-h-12 w-full items-center gap-3 rounded-xl py-1.5 text-left active:bg-card2">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-xl text-lg" style={{ background: c.colour + '26' }} aria-hidden="true">{c.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                {c.isBill && <span className="block text-xs text-mut">Bill</span>}
              </span>
              <span className="h-3 w-3 flex-none rounded-full" style={{ background: c.colour }} aria-hidden="true" />
              <Icon name="chevronR" size={18} className="text-mut" />
            </button>
          ))}
        </section>
      ))}
    </Sheet>
  )
}

// ---------- Accounts ----------

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'savings', label: 'Savings' },
  { value: 'investment', label: 'Investment' }, { value: 'credit', label: 'Credit card' }, { value: 'loan', label: 'Loan' },
]
const typeLabel = (t: AccountType) => ACCOUNT_TYPES.find((x) => x.value === t)?.label ?? t

function AccountEditor({ acc, nextOrder, onDone }: { acc: Account | null; nextOrder: number; onDone: () => void }) {
  const [name, setName] = useState(acc?.name ?? '')
  const [type, setType] = useState<AccountType>(acc?.type ?? 'bank')
  const [archived, setArchived] = useState(acc?.archived ?? false)
  const save = async () => {
    const n = name.trim()
    if (acc?.id != null) await db.accounts.update(acc.id, { name: n, type, archived })
    else await db.accounts.add({ name: n, type, archived: false, openingBalance: 0, currency: 'INR', includeInNetWorth: true, order: nextOrder })
    toast(acc ? 'Account updated' : 'Account added')
    onDone()
  }
  return (
    <div className="space-y-4 pb-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="acc-name" className="text-xs font-medium text-mut">Name</label>
        <input id="acc-name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="e.g. HDFC savings" className={inputCls} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="acc-type" className="text-xs font-medium text-mut">Type</label>
        <select id="acc-type" value={type} onChange={(e) => setType(e.target.value as AccountType)} className={inputCls}>
          {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      {acc && (
        <Row label="Archived" hint="Hidden when adding entries. Past entries stay." htmlFor="acc-arch">
          <Switch id="acc-arch" checked={archived} onChange={setArchived} label="Archived" />
        </Row>
      )}
      <PrimaryButton onClick={save} disabled={!name.trim()}>{acc ? 'Save changes' : 'Add account'}</PrimaryButton>
    </div>
  )
}

function AccountsSheet({ onClose }: { onClose: () => void }) {
  const { accounts } = useCatalog()
  const [edit, setEdit] = useState<Account | null | undefined>(undefined)
  const back = useCallback(() => setEdit(undefined), [])
  const nextOrder = accounts.reduce((m, a) => Math.max(m, a.order), -1) + 1
  if (edit !== undefined) {
    return (
      <Sheet title={edit ? 'Edit account' : 'New account'} onClose={back}>
        <AccountEditor key={edit?.id ?? 'new'} acc={edit} nextOrder={nextOrder} onDone={back} />
      </Sheet>
    )
  }
  const sorted = [...accounts].sort((a, b) => Number(a.archived) - Number(b.archived) || a.order - b.order)
  return (
    <Sheet title="Accounts" onClose={onClose} footer={<PrimaryButton onClick={() => setEdit(null)}>Add account</PrimaryButton>}>
      <p className="mb-2 text-sm text-mut">Accounts with entries can be archived, not deleted, so your history stays intact.</p>
      {sorted.map((a) => (
        <button key={a.id} onClick={() => setEdit(a)} className={`flex min-h-12 w-full items-center gap-3 rounded-xl py-1.5 text-left active:bg-card2 ${a.archived ? 'opacity-60' : ''}`}>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{a.name}</span>
            <span className="block text-xs text-mut">{typeLabel(a.type)}{a.archived ? ' · Archived' : ''}</span>
          </span>
          <Icon name="chevronR" size={18} className="text-mut" />
        </button>
      ))}
      <div className="h-3" />
    </Sheet>
  )
}

// ---------- Backup & data ----------

function useStorageStatus() {
  const [s, setS] = useState<{ persisted: boolean | null; usage?: number; quota?: number }>({ persisted: null })
  useEffect(() => {
    let live = true
    ;(async () => {
      const persisted = navigator.storage?.persisted ? await navigator.storage.persisted().catch(() => false) : false
      const est = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => undefined) : undefined
      if (live) setS({ persisted, usage: est?.usage, quota: est?.quota })
    })()
    return () => { live = false }
  }, [])
  return s
}

const fmtBytes = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

function BackupCard() {
  const storage = useStorageStatus()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try { await fn() } catch (e) { toast(e instanceof Error ? e.message : 'Something went wrong') } finally { setBusy(false) }
  }
  const onCsv = () => run(async () => { downloadText(csvFilename(), await exportCsv(), 'text/csv;charset=utf-8'); toast('CSV saved to downloads') })
  const onJson = () => run(async () => { downloadText(backupFilename(), await exportJson(), 'application/json'); toast('Backup saved to downloads') })
  const onFile = (f: File | undefined) => run(async () => {
    if (fileRef.current) fileRef.current.value = ''
    if (!f) return
    if (f.size > MAX_BACKUP_BYTES) throw new Error('This file is too large to be a Ledger backup.')
    const text = await f.text()
    const { entries } = parseBackup(text)
    if (!(await ask(`Restore this backup with ${entries} ${entries === 1 ? 'entry' : 'entries'}?\n\nEverything currently in Ledger will be replaced.`))) return
    const n = await importJson(text)
    toast(`Restored ${n} ${n === 1 ? 'entry' : 'entries'}`)
  })
  const onErase = async () => {
    if (!(await ask('Erase all data on this phone?\n\nEntries, categories, accounts and settings will be removed.'))) return
    if (!(await ask('Erase everything for good?\n\nThis cannot be undone. Export a backup first if you might want it back.'))) return
    run(async () => { await db.delete(); location.reload() })
  }

  const status = storage.persisted == null ? 'Checking storage…'
    : storage.persisted ? 'Protected from automatic clean-up'
      : 'Your browser may clear this data when space is low — export a backup now and then'

  return (
    <Card title="Backup & data">
      <p className="mb-2 text-sm text-mut">Everything stays on this phone. Nothing is uploaded.</p>
      <div className="mb-1 flex items-start gap-2 rounded-xl bg-card2 p-3 text-sm" role="status">
        <span aria-hidden="true">{storage.persisted ? '🔒' : storage.persisted === false ? '⚠️' : '…'}</span>
        <span>
          <span className="block">{status}</span>
          {storage.usage != null && <span className="block text-xs text-mut">Using {fmtBytes(storage.usage)} on this device</span>}
        </span>
      </div>
      <NavRow icon="download" label="Export CSV" hint="Open in a spreadsheet" onClick={onCsv} />
      <NavRow icon="download" label="Export backup" hint="A full copy you can restore later" onClick={onJson} />
      <NavRow icon="upload" label="Restore from backup" hint="Replaces what's here now" onClick={() => fileRef.current?.click()} />
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" aria-hidden="true" tabIndex={-1}
        onChange={(e) => onFile(e.target.files?.[0])} />
      <NavRow icon="trash" label="Erase all data" tone="danger" onClick={onErase} />
    </Card>
  )
}

// ---------- Screen ----------

export default function Settings(_props: Props) {
  const { hide, setHide, theme, setTheme, name, setName } = useSettings()
  const { byCat } = useBudgets()
  const { categories, accounts } = useCatalog()
  const [sheet, setSheet] = useState<'budgets' | 'categories' | 'accounts' | null>(null)
  const close = useCallback(() => setSheet(null), [])
  const catBudgetSum = [...byCat.values()].reduce((s, p) => s + p, 0)
  const activeAcc = accounts.filter((a) => !a.archived).length

  return (
    <div className="pb-6">
      <ScreenHeader title="Settings" right={<IconButton icon="home" label="Back to home" onClick={() => { location.hash = "home" }} />} />

      <Card title="You">
        <label htmlFor="set-name" className="block text-sm text-mut">What should we call you?</label>
        <input id="set-name" defaultValue={name} key={name} maxLength={40} autoComplete="given-name" placeholder="Your first name (optional)"
          onBlur={(e) => { if (e.target.value.trim() !== name) { setName(e.target.value); toast(e.target.value.trim() ? 'Nice to meet you' : 'Name removed') } }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className="mt-2 h-11 w-full rounded-xl border border-line bg-card2 px-3 text-tx outline-none placeholder:text-mut focus:border-acc" />
        <p className="mt-2 text-xs text-mut">Only used for the greeting on Home. It stays on this phone.</p>
      </Card>
      <Card title="Install the app">
        <InstallPanel />
      </Card>
      <Card title="Appearance">
        <div className="py-2">
          <Segmented<Theme> label="Theme" value={theme} onChange={setTheme}
            options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'System' }]} />
        </div>
        <Row label="Hide amounts" hint="Shows ₹ •••• instead of numbers" htmlFor="set-hide">
          <Switch id="set-hide" checked={hide} onChange={setHide} label="Hide amounts" />
        </Row>
      </Card>

      <Card title="Budget">
        <TotalBudget />
        <NavRow label="Category budgets"
          hint={byCat.size ? `${byCat.size} set · ${formatPaise(catBudgetSum, hide)} a month` : 'Set a limit for any category'}
          onClick={() => setSheet('budgets')} />
      </Card>

      <Card title="Categories">
        <NavRow label="Manage categories" hint={`${categories.length} categories`} onClick={() => setSheet('categories')} />
      </Card>

      <Card title="Accounts">
        <NavRow label="Manage accounts" hint={`${activeAcc} active${accounts.length > activeAcc ? `, ${accounts.length - activeAcc} archived` : ''}`}
          onClick={() => setSheet('accounts')} />
      </Card>

      <BackupCard />

      <Card title="About">
        <p className="font-semibold">Ledger</p>
        <p className="text-sm text-mut">Version 0.1</p>
        <p className="mt-2 text-sm text-mut">Records money only. It never makes payments.</p>
      </Card>

      {sheet === 'budgets' && <CategoryBudgetsSheet byCat={byCat} onClose={close} />}
      {sheet === 'categories' && <CategoriesSheet onClose={close} />}
      {sheet === 'accounts' && <AccountsSheet onClose={close} />}
    </div>
  )
}
