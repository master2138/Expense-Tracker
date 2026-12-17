import { useState } from 'react'
import { db, type Bill, type BillKind } from '../../db'
import { toPaise } from '../../money'
import { useCatalog } from '../../hooks'
import { Chip, PrimaryButton, Segmented, Sheet, toast, ask } from '../../ui'
import { KIND_OPTIONS, billsCategoryId, ordinal, paiseToInput } from './shared'

const inputCls = 'h-11 w-full rounded-xl border border-line bg-card2 px-3 text-tx placeholder:text-mut'
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

function Switch({ checked, onChange, id }: { checked: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="grid h-11 w-14 flex-none place-items-center">
      <span className={`relative block h-7 w-12 rounded-full transition-colors ${checked ? 'bg-acc' : 'border border-line bg-card2'}`}>
        <span className={`absolute top-1/2 left-0.5 h-6 w-6 -translate-y-1/2 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

/** Add or edit a bill / EMI / card / subscription. `bill` undefined = new. */
export function BillEditor({ bill, onClose }: { bill?: Bill; onClose: () => void }) {
  const { categories, accounts } = useCatalog()
  const liveAccounts = accounts.filter((a) => !a.archived || a.id === bill?.accountId)
  const expenseCats = categories.filter((c) => c.kind === 'expense')
  const defaultCat = billsCategoryId(categories)

  const [name, setName] = useState(bill?.name ?? '')
  const [kind, setKind] = useState<BillKind>(bill?.kind ?? 'bill')
  const [amount, setAmount] = useState(paiseToInput(bill?.amount ?? 0))
  const [dueDay, setDueDay] = useState(() => bill?.dueDay ?? new Date().getDate())
  const [accountId, setAccountId] = useState<number | undefined>(bill?.accountId)
  const [categoryId, setCategoryId] = useState<number | undefined>(bill?.categoryId)
  const [endDate, setEndDate] = useState(bill?.endDate ?? '')
  const [showEnd, setShowEnd] = useState(!!bill?.endDate)
  const [autoLog, setAutoLog] = useState(bill?.autoLog ?? false)
  const [saving, setSaving] = useState(false)

  const accId = accountId ?? liveAccounts[0]?.id
  const catId = categoryId ?? defaultCat
  const paise = amount.trim() === '' ? 0 : toPaise(amount)
  const endVisible = showEnd || kind === 'emi'
  const ok = name.trim() !== '' && paise != null && accId != null

  const save = async () => {
    if (!ok || saving) return
    setSaving(true)
    try {
      const data: Omit<Bill, 'id'> = {
        name: name.trim(), kind, accountId: accId!, categoryId: catId, dueDay, amount: paise!,
        endDate: endVisible && endDate ? endDate : undefined, autoLog: autoLog && paise! > 0, archived: bill?.archived ?? false,
      }
      if (bill?.id != null) await db.bills.put({ ...data, id: bill.id })
      else await db.bills.add(data)
      toast(bill ? 'Bill updated' : 'Bill added')
      onClose()
    } finally { setSaving(false) }
  }

  const toggleArchive = async () => {
    if (!bill?.id) return
    await db.bills.update(bill.id, { archived: !bill.archived })
    toast(bill.archived ? 'Bill restored' : 'Bill archived')
    onClose()
  }

  const remove = async () => {
    if (!bill?.id) return
    const used = await db.transactions.where('billId').equals(bill.id).count()
    if (used > 0) {
      const msg = `${used} payment${used === 1 ? ' is' : 's are'} linked to this bill, so it can't be deleted without breaking your history.`
      if (!bill.archived && (await ask(`${msg}\n\nArchive it instead? It will stop showing as due.`))) await toggleArchive()
      else if (bill.archived) alert(msg)
      return
    }
    if (!(await ask(`Delete "${bill.name}"? This can't be undone.`))) return
    await db.bills.delete(bill.id)
    toast('Bill deleted')
    onClose()
  }

  return (
    <Sheet title={bill ? 'Edit bill' : 'Add a bill'} onClose={onClose}
      footer={<PrimaryButton onClick={save} disabled={!ok || saving}>{bill ? 'Save changes' : 'Add bill'}</PrimaryButton>}>
      <div className="space-y-5 pb-5">
        <div>
          <label htmlFor="bill-name" className="mb-1 block text-sm font-medium">Name</label>
          <input id="bill-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Electricity, Home loan EMI" className={inputCls} autoFocus={!bill} />
        </div>

        <div>
          <span className="mb-1 block text-sm font-medium" aria-hidden="true">Type</span>
          <Segmented label="Bill type" value={kind} options={KIND_OPTIONS} onChange={setKind} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="bill-amount" className="mb-1 block text-sm font-medium">Amount</label>
            <div className="flex h-11 items-center rounded-xl border border-line bg-card2 px-3 focus-within:outline-2 focus-within:outline-acc">
              <span className="text-mut" aria-hidden="true">₹</span>
              <input id="bill-amount" inputMode="decimal" autoComplete="off" placeholder="Varies" value={amount}
                aria-describedby="bill-amount-hint"
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                className="w-full min-w-0 bg-transparent pl-1 outline-none placeholder:text-mut" />
            </div>
            <p id="bill-amount-hint" className={`mt-1 text-xs ${paise == null ? 'text-red' : 'text-mut'}`}>
              {paise == null ? 'Use digits, up to 2 decimals.' : 'Leave empty if it changes.'}
            </p>
          </div>
          <div>
            <label htmlFor="bill-day" className="mb-1 block text-sm font-medium">Due day</label>
            <select id="bill-day" value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))}
              aria-describedby="bill-day-hint" className={inputCls}>
              {DAYS.map((d) => <option key={d} value={d}>{ordinal(d)}</option>)}
            </select>
            <p id="bill-day-hint" className="mt-1 text-xs text-mut">If a month is shorter, it's due on the last day.</p>
          </div>
        </div>

        <fieldset>
          <legend className="mb-1 text-sm font-medium">Pay from</legend>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {liveAccounts.map((a) => <Chip key={a.id} on={a.id === accId} onClick={() => setAccountId(a.id)}>{a.name}</Chip>)}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1 text-sm font-medium">Category</legend>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {expenseCats.map((c) => (
              <Chip key={c.id} on={c.id === catId} onClick={() => setCategoryId(c.id)}>
                <span aria-hidden="true">{c.icon}</span> {c.name}
              </Chip>
            ))}
          </div>
        </fieldset>

        {endVisible ? (
          <div>
            <label htmlFor="bill-end" className="mb-1 block text-sm font-medium">
              End date <span className="font-normal text-mut">(optional)</span>
            </label>
            <input id="bill-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
            <p className="mt-1 text-xs text-mut">The last due date, e.g. your final EMI. It stops showing after that.</p>
          </div>
        ) : (
          <button type="button" onClick={() => setShowEnd(true)} className="press min-h-11 text-sm font-semibold text-acc">
            + Set an end date
          </button>
        )}

        <div className="flex items-start justify-between gap-3">
          <div>
            <label htmlFor="bill-auto" className="block text-sm font-medium">Log automatically on the due day</label>
            <p className="mt-0.5 text-xs text-mut">
              {paise ? 'Runs when you open the app on or after the due day. Ledger only records it; it never pays.'
                : 'Only works for a fixed amount. Add an amount to turn this on.'}
            </p>
          </div>
          <Switch id="bill-auto" checked={autoLog && !!paise} onChange={(v) => paise && setAutoLog(v)} />
        </div>

        {bill && (
          <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
            <PrimaryButton tone="ghost" onClick={toggleArchive}>{bill.archived ? 'Restore' : 'Archive'}</PrimaryButton>
            <PrimaryButton tone="danger" onClick={remove}>Delete</PrimaryButton>
          </div>
        )}
      </div>
    </Sheet>
  )
}
