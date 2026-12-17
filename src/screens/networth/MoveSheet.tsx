import { useState } from 'react'
import { db, type Account } from '../../db'
import { formatPaise, toPaise, todayISO } from '../../money'
import { Chip, PrimaryButton, Sheet, toast } from '../../ui'
import { haptic } from '../../hooks'
import { Field, RupeeField } from './parts'
import { TYPE_META, inputCls } from './meta'

/** Record a transfer between two of the user's own accounts. Records only; never moves real money. */
export default function MoveSheet({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const firstAsset = accounts.find((a) => a.type === 'bank') ?? accounts[0]
  const [from, setFrom] = useState<number | undefined>(firstAsset?.id)
  const [to, setTo] = useState<number | undefined>(accounts.find((a) => a.id !== firstAsset?.id)?.id)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const paise = toPaise(amount)
  const valid = from != null && to != null && from !== to && paise != null && paise > 0 && !!date

  const pickFrom = (id: number) => { setFrom(id); if (id === to) setTo(accounts.find((a) => a.id !== id)?.id) }
  const pickTo = (id: number) => { setTo(id); if (id === from) setFrom(accounts.find((a) => a.id !== id)?.id) }

  const save = async () => {
    if (!valid) return
    const now = Date.now()
    await db.transactions.add({
      type: 'transfer', amount: paise!, accountId: from!, toAccountId: to!, note: note.trim() || undefined,
      date, source: 'manual', isOneOff: false, createdAt: now, updatedAt: now,
    })
    haptic()
    toast(`Moved ${formatPaise(paise!)}`)
    onClose()
  }

  const chips = (sel: number | undefined, pick: (id: number) => void, other: number | undefined) => (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {accounts.map((a) => (
        <Chip key={a.id} on={sel === a.id} onClick={() => pick(a.id!)}>
          <span aria-hidden="true">{TYPE_META[a.type].icon} </span>{a.name}
          {other === a.id && <span className="sr-only"> (selected on the other side)</span>}
        </Chip>
      ))}
    </div>
  )

  return (
    <Sheet title="Move money" onClose={onClose}
      footer={<PrimaryButton onClick={save} disabled={!valid}>Record transfer</PrimaryButton>}>
      <p className="text-sm text-mut">
        Records money moving between your own accounts. Paying a credit card bill from your bank? That's a transfer
        from the bank to the card.
      </p>
      {accounts.length < 2 ? (
        <p className="mt-4 rounded-xl bg-card2 p-3 text-sm">You need at least two accounts. Add one in Settings.</p>
      ) : (
        <>
          <p className="mt-4 mb-1 text-xs font-medium text-mut" id="nw-from">From</p>
          <div role="group" aria-labelledby="nw-from">{chips(from, pickFrom, to)}</div>
          <p className="mt-3 mb-1 text-xs font-medium text-mut" id="nw-to">To</p>
          <div role="group" aria-labelledby="nw-to">{chips(to, pickTo, from)}</div>
          <Field id="nw-amt" label="Amount">
            <RupeeField id="nw-amt" value={amount} onChange={setAmount} />
          </Field>
          <Field id="nw-date" label="Date">
            <input id="nw-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} className={inputCls} />
          </Field>
          <Field id="nw-note" label="Note (optional)">
            <input id="nw-note" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Card bill for Nov"
              enterKeyHint="done" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} className={inputCls} />
          </Field>
        </>
      )}
      <div className="h-4" />
    </Sheet>
  )
}
