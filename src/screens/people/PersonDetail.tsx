import { db, type Person, type Transaction } from '../../db'
import { formatPaise, todayISO } from '../../money'
import { haptic, useCatalog, useSettings } from '../../hooks'
import { Icon, Money, Sheet, TxList, toast, ask } from '../../ui'
import { addPersonEntry, balanceWords } from './helpers'
import { Avatar } from './parts'
import type { RecordMode } from './RecordSheet'

/** One person: balance, quick actions and their history. */
export default function PersonDetail({ person, balance, entries, onClose, onRecord, onEdit, onOpen }: {
  person: Person; balance: number; entries: Transaction[]
  onClose: () => void; onRecord: (m: RecordMode) => void; onEdit: () => void; onOpen: (t: Transaction) => void
}) {
  const { hide } = useSettings()
  const { accounts, catById, accById } = useCatalog()
  const words = balanceWords(balance, hide)
  const id = person.id!

  const forgive = async () => {
    const acc = accounts.find((a) => !a.archived) ?? accounts[0]
    if (!acc || balance <= 0) return
    if (!(await ask(`Forgive the ${formatPaise(balance, hide)} ${person.name} owes you? Their balance will be settled. No money moves.`))) return
    await addPersonEntry(person, { type: 'repay', direction: 'in', forgiven: true, amount: balance, accountId: acc.id!, date: todayISO() })
    haptic(12)
    toast(`Forgave ${person.name}`)
  }

  const remove = async () => {
    if (entries.length || !(await ask(`Remove ${person.name} from your list?`))) return
    await db.people.delete(id)
    toast('Person removed')
    onClose()
  }

  const action = (label: string, onClick: () => void, primary = false) => (
    <button onClick={onClick}
      className={`press min-h-12 rounded-2xl px-3 text-sm font-semibold ${primary ? 'bg-acc text-white' : 'border border-line bg-card2'}`}>
      {label}
    </button>
  )

  return (
    <Sheet title={person.name} onClose={onClose}>
      <div className="flex flex-col items-center py-2 text-center">
        <Avatar name={person.name} size={64} />
        {person.note && <p className="mt-2 text-sm text-mut">{person.note}</p>}
        <p className="mt-3 text-xs font-medium uppercase tracking-wider text-mut">
          {balance > 0 ? `${person.name} owes you` : balance < 0 ? `You owe ${person.name}` : 'Balance'}
        </p>
        <Money paise={Math.abs(balance)} hide={hide} className={`mt-1 text-4xl font-bold ${words.tone}`} />
        {balance === 0 && <p className="mt-1 text-sm text-mut">All settled up</p>}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {balance !== 0 && <div className="col-span-2">{action('Record repayment', () => onRecord({ kind: 'repay', personId: id }), true)}</div>}
        {action('Lend more', () => onRecord({ kind: 'lend', personId: id, lockPerson: true }), balance === 0)}
        {action('Borrow', () => onRecord({ kind: 'borrow', personId: id, lockPerson: true }))}
        {balance > 0 && <div className="col-span-2">{action('Forgive', forgive)}</div>}
      </div>
      {balance > 0 && <p className="mt-2 text-xs text-mut">Forgive writes off what they owe without moving any money.</p>}

      {!entries.length && (
        <div className="mt-4 rounded-2xl border border-line bg-card2 p-4 text-sm text-mut">
          No entries with {person.name} yet. Use Lend more or Borrow to record one.
          <div className="mt-3 flex gap-2">
            <button onClick={onEdit} className="press inline-flex min-h-11 items-center rounded-xl border border-line bg-card px-3 font-medium text-tx">Rename</button>
            <button onClick={remove} className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red px-3 font-medium text-red">
              <Icon name="trash" size={16} />Delete
            </button>
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <section className="mt-4 pb-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-mut">History</h3>
          <TxList list={entries} hide={hide} catById={catById} accById={accById} onOpen={onOpen} />
          <p className="mt-2 text-xs text-mut">Names can be changed only before any entries are recorded.</p>
        </section>
      )}
      {!entries.length && <div className="h-4" />}
    </Sheet>
  )
}
