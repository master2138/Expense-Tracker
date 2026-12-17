import { useCallback, useMemo, useState } from 'react'
import { db, type Account, type Category, type Transaction } from '../../db'
import { formatPaise, toPaise } from '../../money'
import { Money, PrimaryButton, Sheet, TxList, sortNewest, toast } from '../../ui'
import { haptic } from '../../hooks'
import { Field, RupeeField, Switch } from './parts'
import { TYPE_META, isDebt } from './meta'

interface Props {
  account: Account
  balance: number
  txs: Transaction[]
  hide: boolean
  catById: Map<number, Category>
  accById: Map<number, Account>
  /** Open straight into "Set current balance". */
  startEditing?: boolean
  onOpen: (t: Transaction) => void
  onClose: () => void
}

/** Parse the typed balance; asset accounts may start with "-" (overdrawn). */
function parseBalance(s: string): number | null {
  const neg = s.trim().startsWith('-')
  const p = toPaise(s.replace('-', ''))
  return p == null ? null : neg ? -p : p
}

export default function AccountSheet({ account, balance, txs, hide, catById, accById, startEditing = false, onOpen, onClose }: Props) {
  const meta = TYPE_META[account.type]
  const debt = isDebt(account)
  const [editing, setEditing] = useState(startEditing)
  const [value, setValue] = useState('')
  const id = account.id!

  const recent = useMemo(
    () => txs.filter((t) => t.accountId === id || t.toAccountId === id).sort(sortNewest).slice(0, 30),
    [txs, id],
  )

  const toggleCounted = useCallback(async (v: boolean) => {
    await db.accounts.update(id, { includeInNetWorth: v })
    haptic()
    toast(v ? `${account.name} counts in net worth` : `${account.name} left out of net worth`)
  }, [id, account.name])

  const typed = debt ? toPaise(value) : parseBalance(value)
  const target = typed == null ? null : debt ? -typed : typed
  const save = async () => {
    if (target == null) return
    // Keep history intact: shift the opening balance so today's balance equals the target.
    await db.accounts.update(id, { openingBalance: account.openingBalance + (target - balance) })
    haptic()
    toast('Balance updated')
    setEditing(false)
    setValue('')
  }

  // Debt accounts read as "owed" (positive); a debt account in credit shows as a plain balance.
  const owed = debt && balance <= 0
  return (
    <Sheet title={account.name} onClose={onClose}>
      <div className="rounded-2xl bg-card2 p-4">
        <p className="text-xs font-medium text-mut">{meta.icon} {meta.label} · {owed ? 'Amount owed' : 'Current balance'}</p>
        <Money paise={owed ? -balance : balance} hide={hide}
          sign={!owed && balance < 0 ? '−' : undefined}
          className={`mt-1 block text-3xl font-bold tabular-nums ${!hide && !debt && balance < 0 ? 'text-red' : ''}`} />
        {!account.includeInNetWorth && <p className="mt-1 text-xs text-mut">Not counted in net worth</p>}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line px-3">
        <span className="py-3">
          <span className="block text-sm font-semibold">Count in net worth</span>
          <span className="block text-xs text-mut">Turn off for money that isn't really yours, like a shared account.</span>
        </span>
        <Switch checked={account.includeInNetWorth} onChange={toggleCounted} label="Count in net worth" />
      </div>

      {editing ? (
        <div className="mt-3 rounded-2xl border border-line p-3">
          <Field id="nw-set-bal" label={debt ? 'Amount owed today' : 'Balance today'}
            hint={debt
              ? 'Enter what the card or loan statement says you owe right now. Past entries stay as they are.'
              : 'Enter what this account shows right now. Past entries stay as they are. Start with "-" if overdrawn.'}>
            <RupeeField id="nw-set-bal" value={value} onChange={setValue} allowMinus={!debt} autoFocus
              placeholder={formatPaise(Math.abs(balance), false).replace('₹', '')} />
          </Field>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <PrimaryButton tone="ghost" onClick={() => { setEditing(false); setValue('') }}>Cancel</PrimaryButton>
            <PrimaryButton onClick={save} disabled={target == null}>Save</PrimaryButton>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <PrimaryButton tone="ghost" onClick={() => setEditing(true)}>{debt ? 'Set amount owed' : 'Set current balance'}</PrimaryButton>
        </div>
      )}

      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-mut">Recent entries</h3>
      {recent.length ? (
        <TxList list={recent} hide={hide} catById={catById} accById={accById} onOpen={onOpen} />
      ) : (
        <p className="py-6 text-center text-sm text-mut">Nothing recorded in {account.name} yet.</p>
      )}
      <div className="h-4" />
    </Sheet>
  )
}
