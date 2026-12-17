import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Transaction } from '../db'
import { dayLabel, useCatalog, useSettings } from '../hooks'
import { Money, PrimaryButton, Sheet, toast, txStyle, ask } from '../ui'

/** Read-only details for lend / borrow / repay / transfer entries, with delete. */
export default function EntrySheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { hide } = useSettings()
  const { accById } = useCatalog()
  const person = useLiveQuery(() => (tx.personId ? db.people.get(tx.personId) : undefined), [tx.personId])
  const st = txStyle(tx)
  const rows: [string, string | undefined][] = [
    ['Date', dayLabel(tx.date)],
    ['Person', person?.name],
    [tx.type === 'transfer' ? 'From' : 'Account', tx.forgiven ? 'No money moved' : accById.get(tx.accountId)?.name],
    ['To', tx.type === 'transfer' ? accById.get(tx.toAccountId ?? -1)?.name : undefined],
    ['Note', tx.note],
  ]
  const remove = async () => {
    if (!tx.id || !(await ask('Delete this entry? Balances will be recalculated.'))) return
    await db.transactions.delete(tx.id)
    toast('Deleted')
    onClose()
  }
  return (
    <Sheet title={st.label ?? 'Entry'} onClose={onClose}
      footer={<PrimaryButton tone="danger" onClick={remove}>Delete entry</PrimaryButton>}>
      <div className="py-2 text-center">
        <div className="text-3xl" aria-hidden="true">{st.icon}</div>
        <Money paise={tx.amount} hide={hide} sign={st.sign || undefined} className={`mt-1 block text-4xl font-bold ${st.tone}`} />
        {tx.payee && <p className="mt-1 text-mut">{tx.payee}</p>}
      </div>
      <dl className="my-3 divide-y divide-line rounded-2xl border border-line bg-card2 px-4">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-mut">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
        ))}
      </dl>
      <p className="pb-3 text-xs text-mut">To change it, delete this entry and record it again.</p>
    </Sheet>
  )
}
