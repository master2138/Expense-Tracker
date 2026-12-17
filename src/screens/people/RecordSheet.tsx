import { useMemo, useState } from 'react'
import { db, type Person } from '../../db'
import { settleDirection } from '../../ledger'
import { formatPaise, toPaise, todayISO } from '../../money'
import { dayLabel, haptic, isoOf, useCatalog, useSettings } from '../../hooks'
import { Chip, Icon, PrimaryButton, Segmented, Sheet, toast } from '../../ui'
import { addPersonEntry, inputCls, nameTaken, normName } from './helpers'
import { Avatar, ChipRow, Field } from './parts'

export type RecordMode =
  | { kind: 'lend' | 'borrow'; personId?: number; lockPerson?: boolean }
  | { kind: 'repay'; personId: number }

const KIND_OPTS = [{ value: 'lend' as const, label: 'Lent' }, { value: 'borrow' as const, label: 'Borrowed' }]
const NEW = -1

/** "1250.5" style string from paise, without float maths. */
const rupeeString = (p: number) => `${Math.floor(p / 100)}${p % 100 ? '.' + String(p % 100).padStart(2, '0') : ''}`

/** Record lending, borrowing or a repayment with a person. */
export default function RecordSheet({ mode, people, balances, onClose, onSaved }: {
  mode: RecordMode; people: Person[]; balances: Map<number, number>; onClose: () => void; onSaved?: (personId: number) => void
}) {
  const { hide } = useSettings()
  const { accounts } = useCatalog()
  const live = useMemo(() => accounts.filter((a) => !a.archived), [accounts])
  const isRepay = mode.kind === 'repay'
  const startBal = balances.get(mode.personId ?? NEW) ?? 0

  const [kind, setKind] = useState<'lend' | 'borrow'>(mode.kind === 'repay' ? 'lend' : mode.kind)
  const [personId, setPersonId] = useState<number | undefined>(mode.personId ?? (people.length ? undefined : NEW))
  const [newName, setNewName] = useState('')
  const [amount, setAmount] = useState(isRepay ? rupeeString(Math.abs(startBal)) : '')
  const [accountId, setAccountId] = useState<number | undefined>()
  const [date, setDate] = useState(todayISO())
  const [picking, setPicking] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const [{ today, yesterday }] = useState(() => {
    const y = new Date(); y.setDate(y.getDate() - 1)
    return { today: todayISO(), yesterday: isoOf(y) }
  })
  const accId = accountId ?? live[0]?.id
  const person = people.find((p) => p.id === personId)
  const outstanding = Math.abs(balances.get(personId ?? NEW) ?? 0)
  const direction = settleDirection(balances.get(personId ?? NEW) ?? 0)
  const moneyIn = isRepay ? direction === 'in' : kind === 'borrow'
  const showPicker = !(mode.kind === 'repay' || ('lockPerson' in mode && mode.lockPerson))

  const title = isRepay
    ? `Repayment · ${person?.name ?? ''}`
    : showPicker ? 'Record lending' : `${kind === 'lend' ? 'Lend to' : 'Borrow from'} ${person?.name ?? ''}`

  const save = async () => {
    const paise = toPaise(amount)
    if (!paise) return setError('Enter an amount, like 500 or 120.50')
    if (personId == null) return setError('Pick who this is with')
    if (personId === NEW && !normName(newName)) return setError('Enter the new person’s name')
    if (personId === NEW && nameTaken(people, newName)) return setError('That name is already in your list — pick their chip instead')
    if (accId == null) return setError('Add an account in Settings first')
    if (isRepay && paise > outstanding) return setError(`That’s more than the ${formatPaise(outstanding, hide)} outstanding`)

    const entry = isRepay
      ? { type: 'repay' as const, direction, amount: paise, accountId: accId, date, note }
      : { type: kind, amount: paise, accountId: accId, date, note }
    const savedId = await db.transaction('rw', db.people, db.transactions, async () => {
      let p = person
      if (personId === NEW) {
        const name = normName(newName)
        p = { id: await db.people.add({ name }), name }
      }
      await addPersonEntry(p!, entry)
      return p!.id!
    })
    haptic(12)
    const who = personId === NEW ? normName(newName) : person!.name
    toast(isRepay ? 'Repayment recorded' : kind === 'lend' ? `Lent to ${who}` : `Borrowed from ${who}`)
    onSaved?.(savedId)
    onClose()
  }

  const accountLabel = moneyIn ? 'Received in' : 'Paid from'

  return (
    <Sheet title={title} onClose={onClose}
      footer={<PrimaryButton onClick={save}>{isRepay ? 'Save repayment' : 'Save'}</PrimaryButton>}>
      {!isRepay && (
        <div className="mt-1">
          <Segmented label="Direction" value={kind} options={KIND_OPTS} onChange={(v) => { haptic(); setKind(v) }} />
          <p className="mt-2 text-sm text-mut">
            {kind === 'lend' ? 'You gave money. They owe you.' : 'They gave you money. You owe them.'}
          </p>
        </div>
      )}
      {isRepay && (
        <p className="mt-1 text-sm text-mut">
          {direction === 'in' ? `${person?.name} paid you back.` : `You paid ${person?.name} back.`}{' '}
          Outstanding: <span className="font-semibold text-tx">{formatPaise(outstanding, hide)}</span>
        </p>
      )}

      {showPicker && (
        <ChipRow label={kind === 'lend' ? 'Lent to' : 'Borrowed from'}>
          {people.map((p) => (
            <Chip key={p.id} on={p.id === personId} onClick={() => { haptic(); setError(''); setPersonId(p.id) }}>
              <span className="inline-flex items-center gap-2"><Avatar name={p.name} size={22} />{p.name}</span>
            </Chip>
          ))}
          <Chip on={personId === NEW} onClick={() => { haptic(); setError(''); setPersonId(NEW) }}>
            <span className="inline-flex items-center gap-1"><Icon name="plus" size={16} />New person</span>
          </Chip>
        </ChipRow>
      )}
      {showPicker && personId === NEW && (
        <Field id="rec-new-name" label="New person’s name">
          <input id="rec-new-name" value={newName} maxLength={40} autoComplete="off" enterKeyHint="next"
            autoFocus={people.length > 0} onChange={(e) => { setError(''); setNewName(e.target.value) }}
            placeholder="e.g. Rahul" className={inputCls} />
        </Field>
      )}

      <Field id="rec-amount" label="Amount (₹)">
        <input id="rec-amount" value={amount} inputMode="decimal" autoComplete="off" enterKeyHint="done"
          autoFocus={!showPicker} placeholder="0"
          onChange={(e) => { setError(''); setAmount(e.target.value.replace(/[^\d.]/g, '')) }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className={`${inputCls} text-xl font-semibold`} />
      </Field>

      <ChipRow label={accountLabel}>
        {live.map((a) => (
          <Chip key={a.id} on={a.id === accId} onClick={() => { haptic(); setAccountId(a.id) }}>{a.name}</Chip>
        ))}
      </ChipRow>

      <ChipRow label="Date">
        <Chip on={date === today && !picking} onClick={() => { haptic(); setDate(today); setPicking(false) }}>Today</Chip>
        <Chip on={date === yesterday && !picking} onClick={() => { haptic(); setDate(yesterday); setPicking(false) }}>Yesterday</Chip>
        <Chip on={picking || (date !== today && date !== yesterday)} onClick={() => { haptic(); setPicking(true) }}>
          <span className="inline-flex items-center gap-1.5">
            <Icon name="calendar" size={16} />{date !== today && date !== yesterday ? dayLabel(date) : 'Pick date'}
          </span>
        </Chip>
      </ChipRow>
      {picking && (
        <Field id="rec-date" label="On">
          <input id="rec-date" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} className={inputCls} />
        </Field>
      )}

      <Field id="rec-note" label="Note (optional)">
        <input id="rec-note" value={note} maxLength={120} enterKeyHint="done" placeholder="e.g. Movie tickets"
          onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className={inputCls} />
      </Field>
      <p role="alert" className="mt-2 min-h-5 pb-3 text-sm text-red">{error}</p>
    </Sheet>
  )
}
