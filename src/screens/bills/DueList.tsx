import { useCallback, useState } from 'react'
import type { Bill } from '../../db'
import type { DueItem } from '../../ledger'
import { formatPaise, toPaise, todayISO } from '../../money'
import { haptic, useCatalog } from '../../hooks'
import { Chip, Money, PrimaryButton, Sheet, toast } from '../../ui'
import { KIND_ICON, billsCategoryId, dueText, logBillPaid } from './shared'

const inputCls = 'h-11 w-full rounded-xl border border-line bg-card2 px-3 text-tx placeholder:text-mut'

/** Rows of upcoming bills with a "Mark paid" action. Handles the ask-the-amount sheet itself. */
export function DueList({ items, hide, compact = false }: { items: DueItem[]; hide: boolean; compact?: boolean }) {
  const { categories, accounts } = useCatalog()
  const [busy, setBusy] = useState<number | null>(null)
  const [asking, setAsking] = useState<Bill | null>(null)
  const fallbackCat = billsCategoryId(categories)

  const markPaid = async (item: DueItem) => {
    const { bill } = item
    if (!bill.amount) { setAsking(bill); return }
    setBusy(bill.id!)
    try {
      await logBillPaid(bill, { amount: bill.amount, date: todayISO(), accountId: bill.accountId, fallbackCat })
      haptic()
      toast(`${bill.name} marked paid · ${formatPaise(bill.amount, hide)}`)
    } finally { setBusy(null) }
  }
  const close = useCallback(() => setAsking(null), [])

  return (
    <>
      <ul className={compact ? '' : '-mx-1'}>
        {items.map((it) => (
          <li key={`${it.bill.id}-${it.due}`} className={`flex items-center gap-3 ${compact ? 'py-1.5' : 'px-1 py-2.5'}`}>
            <span className={`grid flex-none place-items-center rounded-xl bg-card2 ${compact ? 'h-10 w-10 text-base' : 'h-11 w-11 text-lg'}`} aria-hidden="true">
              {KIND_ICON[it.bill.kind ?? 'bill']}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <b className={`truncate font-semibold ${it.paid ? 'text-mut' : ''}`}>{it.bill.name}</b>
                {it.bill.amount
                  ? <Money paise={it.bill.amount} hide={hide} className={`flex-none text-sm font-semibold ${it.paid ? 'text-mut' : ''}`} />
                  : <span className="flex-none text-sm text-mut">Varies</span>}
              </span>
              <span className={`block truncate text-xs ${it.overdue ? 'font-semibold text-red' : 'text-mut'}`}>
                {it.overdue && <span aria-hidden="true">⚠ </span>}{dueText(it)}
              </span>
            </span>
            {it.paid
              ? <span className="w-[5.5rem] flex-none text-center text-sm text-mut">Paid ✓</span>
              : (
                <button onClick={() => markPaid(it)} disabled={busy === it.bill.id}
                  aria-label={`Mark ${it.bill.name} paid`}
                  className="press h-11 w-[5.5rem] flex-none rounded-xl bg-acc-soft text-sm font-semibold text-acc disabled:opacity-50">
                  Mark paid
                </button>
              )}
          </li>
        ))}
      </ul>
      {asking && <AskAmountSheet bill={asking} hide={hide} accounts={accounts.filter((a) => !a.archived || a.id === asking.accountId)}
        fallbackCat={fallbackCat} onClose={close} />}
    </>
  )
}

function AskAmountSheet({ bill, hide, accounts, fallbackCat, onClose }: {
  bill: Bill; hide: boolean; accounts: { id?: number; name: string }[]; fallbackCat?: number; onClose: () => void
}) {
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO)
  const [accountId, setAccountId] = useState(bill.accountId)
  const [saving, setSaving] = useState(false)
  const paise = toPaise(amount)
  const ok = paise != null && paise > 0 && !!date && accounts.some((a) => a.id === accountId)

  const save = async () => {
    if (!ok || saving) return
    setSaving(true)
    try {
      await logBillPaid(bill, { amount: paise!, date, accountId, fallbackCat })
      haptic()
      toast(`${bill.name} marked paid · ${formatPaise(paise!, hide)}`)
      onClose()
    } finally { setSaving(false) }
  }

  return (
    <Sheet title={`Mark ${bill.name} paid`} onClose={onClose}
      footer={<PrimaryButton onClick={save} disabled={!ok || saving}>Mark paid</PrimaryButton>}>
      <div className="space-y-4 pb-4">
        <p className="text-sm text-mut">This amount changes each time. Enter what you paid; Ledger only records it.</p>
        <div>
          <label htmlFor="mp-amount" className="mb-1 block text-sm font-medium">Amount paid</label>
          <div className="flex h-12 items-center rounded-xl border border-line bg-card2 px-3 focus-within:outline-2 focus-within:outline-acc">
            <span className="text-mut" aria-hidden="true">₹</span>
            <input id="mp-amount" autoFocus inputMode="decimal" autoComplete="off" placeholder="0" value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
              onKeyDown={(e) => { if (e.key === 'Enter') void save() }}
              className="w-full min-w-0 bg-transparent pl-1 text-lg font-semibold outline-none" />
          </div>
          {amount !== '' && paise == null && <p className="mt-1 text-xs text-red">Use digits, with up to 2 decimal places.</p>}
        </div>
        <div>
          <label htmlFor="mp-date" className="mb-1 block text-sm font-medium">Paid on</label>
          <input id="mp-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Paid from</legend>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {accounts.map((a) => <Chip key={a.id} on={a.id === accountId} onClick={() => setAccountId(a.id!)}>{a.name}</Chip>)}
          </div>
        </fieldset>
      </div>
    </Sheet>
  )
}
