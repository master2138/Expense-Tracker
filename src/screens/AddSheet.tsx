import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, setSetting, type Transaction } from '../db'
import { toPaise, todayISO } from '../money'
import { guessCategory, rememberPayee } from '../logic'

interface Props { tx: Transaction | null; onClose: () => void }

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫']

export default function AddSheet({ tx, onClose }: Props) {
  const categories = useLiveQuery(() => db.categories.toArray(), [], [])
  const accounts = useLiveQuery(() => db.accounts.filter((a) => !a.archived).sortBy('order'), [], [])

  const [type, setType] = useState<'expense' | 'income'>(tx?.type === 'income' ? 'income' : 'expense')
  const [amount, setAmount] = useState(tx ? String(tx.amount / 100) : '')
  const [payee, setPayee] = useState(tx?.payee ?? '')
  const [note, setNote] = useState(tx?.note ?? '')
  const [date, setDate] = useState(tx?.date ?? todayISO())
  const [categoryId, setCategoryId] = useState<number | undefined>(tx?.categoryId)
  const [accountId, setAccountId] = useState<number | undefined>(tx?.accountId)
  const [oneOff, setOneOff] = useState(tx?.isOneOff ?? false)
  const [error, setError] = useState('')
  const userPickedCat = useRef(!!tx)

  // Pre-fill last-used category and account for new entries
  useEffect(() => {
    if (tx) return
    getSetting<number | undefined>('lastAccountId', undefined).then((v) => v && setAccountId(v))
    getSetting<number | undefined>('lastCategoryId', undefined).then((v) => v && !userPickedCat.current && setCategoryId(v))
  }, [tx])
  useEffect(() => { if (accountId == null && accounts.length) setAccountId(accounts[0].id) }, [accounts, accountId])

  // Auto-guess category from payee as the user types
  useEffect(() => {
    if (userPickedCat.current || !payee) return
    const t = setTimeout(() => guessCategory(payee, categories).then((id) => id && setCategoryId(id)), 250)
    return () => clearTimeout(t)
  }, [payee, categories])

  const visibleCats = categories.filter((c) => c.kind === type)
  useEffect(() => {
    if (categoryId && !visibleCats.some((c) => c.id === categoryId)) setCategoryId(visibleCats[0]?.id)
  }, [type]) // eslint-disable-line react-hooks/exhaustive-deps

  const press = (k: string) => {
    setError('')
    setAmount((a) => {
      if (k === '⌫') return a.slice(0, -1)
      if (k === '.' && a.includes('.')) return a
      const next = a === '0' && k !== '.' ? k : a + k
      return /^\d{0,9}(\.\d{0,2})?$/.test(next) ? next : a
    })
  }

  const save = async () => {
    const paise = toPaise(amount.endsWith('.') ? amount.slice(0, -1) : amount)
    if (!paise) return setError('Enter an amount above zero')
    if (!accountId) return setError('Pick an account')
    const now = Date.now()
    const record: Transaction = {
      type, amount: paise, accountId, categoryId, payee: payee.trim() || undefined, note: note.trim() || undefined,
      date, source: tx?.source ?? 'manual', isOneOff: oneOff, createdAt: tx?.createdAt ?? now, updatedAt: now,
    }
    if (tx?.id) await db.transactions.update(tx.id, record)
    else await db.transactions.add(record)
    if (categoryId && payee) await rememberPayee(payee, categoryId)
    await setSetting('lastAccountId', accountId)
    if (type === 'expense' && categoryId) await setSetting('lastCategoryId', categoryId)
    onClose()
  }

  const remove = async () => {
    if (tx?.id && confirm('Delete this entry?')) { await db.transactions.delete(tx.id); onClose() }
  }

  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm ${on ? 'border-acc bg-[#2b2560]' : 'border-line bg-card2'}`

  return (
    <div className="fixed inset-0 z-10 flex items-end bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto max-h-[94vh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-line bg-card px-4 pt-4 safe-b">
        <div className="flex rounded-xl bg-card2 p-1">
          {(['expense', 'income'] as const).map((t) => (
            <button key={t} onClick={() => setType(t)}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold capitalize ${type === t ? 'bg-acc text-white' : 'text-mut'}`}>{t}</button>
          ))}
        </div>

        <p className={`mt-4 text-center text-4xl font-bold ${amount ? '' : 'text-mut'}`}>₹{amount || '0'}</p>
        {error && <p className="mt-1 text-center text-sm text-red">{error}</p>}

        <input value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="Payee or shop (e.g. Swiggy)" maxLength={60}
          className="mt-4 w-full rounded-xl border border-line bg-card2 px-3 py-2.5 outline-none" />

        <div className="mt-3 flex flex-wrap gap-2">
          {visibleCats.map((c) => (
            <button key={c.id} onClick={() => { userPickedCat.current = true; setCategoryId(c.id) }} className={chip(c.id === categoryId)}>
              {c.icon} {c.name}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {accounts.map((a) => (
            <button key={a.id} onClick={() => setAccountId(a.id)} className={chip(a.id === accountId)}>{a.name}</button>
          ))}
        </div>

        <div className="mt-3 flex gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
            className="flex-1 rounded-xl border border-line bg-card2 px-3 py-2.5 outline-none" />
          {type === 'expense' && (
            <label className="flex items-center gap-2 rounded-xl border border-line bg-card2 px-3 text-sm">
              <input type="checkbox" checked={oneOff} onChange={(e) => setOneOff(e.target.checked)} /> One-off
            </label>
          )}
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" maxLength={120}
          className="mt-3 w-full rounded-xl border border-line bg-card2 px-3 py-2.5 outline-none" />

        <div className="mt-4 grid grid-cols-3 gap-2">
          {KEYS.map((k) => (
            <button key={k} onClick={() => press(k)} className="rounded-xl bg-card2 py-3.5 text-xl font-semibold active:bg-line">{k}</button>
          ))}
        </div>

        <button onClick={save} className="mt-4 w-full rounded-2xl bg-acc py-3.5 font-semibold text-white">Save</button>
        <div className="mt-2 flex gap-2">
          {tx?.id && <button onClick={remove} className="flex-1 rounded-2xl border border-red py-3 text-red">Delete</button>}
          <button onClick={onClose} className="flex-1 rounded-2xl border border-line bg-card2 py-3">Cancel</button>
        </div>
      </div>
    </div>
  )
}
