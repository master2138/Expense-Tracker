import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, setSetting, type Category, type Transaction } from '../db'
import { toPaise, todayISO } from '../money'
import { guessCategory, rememberPayee } from '../logic'
import { entrySummary } from '../voice'
import { dayLabel, haptic, isoOf, useCatalog } from '../hooks'
import { Chip, Icon, Segmented, Sheet, toast, ask } from '../ui'

type Kind = 'expense' | 'income'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const
type Key = (typeof KEYS)[number]

/** Integer paise -> editable rupee string without trailing zeros ("120", "120.5", "120.05"). */
const paiseToInput = (p: number) => {
  const r = Math.floor(p / 100), d = p % 100
  if (!d) return String(r)
  return `${r}.${String(d).padStart(2, '0').replace(/0$/, '')}`
}

/** "120000.5" -> "1,20,000.5" while keeping a typed trailing dot or decimals. */
const groupIN = (a: string) => {
  if (!a) return '0'
  const [r, d] = a.split('.')
  const whole = Number(r || '0').toLocaleString('en-IN')
  return d === undefined ? whole : `${whole}.${d}`
}

const nextAmount = (a: string, k: Key | 'clear'): string => {
  if (k === 'clear') return ''
  if (k === 'back') return a.slice(0, -1)
  if (k === '.') return a.includes('.') ? a : (a || '0') + '.'
  const next = a === '0' ? k : a + k
  return /^\d{0,9}(\.\d{0,2})?$/.test(next) ? next : a
}

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase())
const isTextTarget = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

function yesterdayISO() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return isoOf(d)
}

export default function AddSheet({ tx, onClose }: { tx: Transaction | null; onClose: () => void }) {
  const { categories, accounts } = useCatalog()
  const editing = !!tx?.id

  const [type, setType] = useState<Kind>(tx?.type === 'income' ? 'income' : 'expense')
  const [amount, setAmount] = useState(tx ? paiseToInput(tx.amount) : '')
  const [payee, setPayee] = useState(tx?.payee ?? '')
  const [note, setNote] = useState(tx?.note ?? '')
  const [date, setDate] = useState(tx?.date ?? todayISO())
  const [categoryId, setCategoryId] = useState<number | undefined>(tx?.categoryId)
  const [pickedAccountId, setAccountId] = useState<number | undefined>(tx?.accountId)
  const [oneOff, setOneOff] = useState(tx?.isOneOff ?? false)
  const [error, setError] = useState('')
  const [more, setMore] = useState(!!(tx?.note || tx?.isOneOff))
  const [payeeFocus, setPayeeFocus] = useState(false)
  const [saving, setSaving] = useState(false)
  const userPickedCat = useRef(!!tx)
  const lastExpenseCat = useRef<number | undefined>(undefined)
  const payeeRef = useRef<HTMLInputElement>(null)

  const today = todayISO()
  const yesterday = yesterdayISO()
  const [picking, setPicking] = useState(date !== today && date !== yesterday)

  const visibleCats = useMemo(() => categories.filter((c) => c.kind === type), [categories, type])
  const catById = useMemo(() => new Map(categories.map((c) => [c.id!, c])), [categories])
  const liveAccounts = accounts.filter((a) => !a.archived || a.id === tx?.accountId)
  // Fall back to the first open account if none (or an unknown one) is chosen.
  const accountId = liveAccounts.some((a) => a.id === pickedAccountId) ? pickedAccountId : liveAccounts[0]?.id

  // Last-used category and account for new entries.
  useEffect(() => {
    if (tx) return
    getSetting<number | undefined>('lastAccountId', undefined).then((v) => { if (v) setAccountId((cur) => cur ?? v) })
    getSetting<number | undefined>('lastCategoryId', undefined).then((v) => {
      lastExpenseCat.current = v
      if (v && !userPickedCat.current) setCategoryId((cur) => cur ?? v)
    })
  }, [tx])

  // Auto-guess the category from the payee unless the user picked one.
  useEffect(() => {
    if (userPickedCat.current || !payee.trim()) return
    const t = setTimeout(() => {
      guessCategory(payee, categories).then((id) => {
        if (id && !userPickedCat.current && catById.get(id)?.kind === type) setCategoryId(id)
      })
    }, 250)
    return () => clearTimeout(t)
  }, [payee, categories, catById, type])

  // Payee suggestions: prefix match, most recent first.
  const q = payee.trim().toLowerCase()
  const payeeRows = useLiveQuery(
    () => db.payees.orderBy('lastUsed').reverse().filter((p) => p.name.startsWith(q) && p.name !== q).limit(12).toArray(),
    [q], [],
  )
  const suggestions = payeeRows.filter((p) => catById.get(p.categoryId)?.kind === type).slice(0, 4)

  const changeType = (t: Kind) => {
    setType(t)
    setError('')
    if (t === 'income') setOneOff(false)
    const inKind = (c?: Category) => c && c.kind === t
    if (!inKind(catById.get(categoryId ?? -1))) {
      const fallback = t === 'expense' && inKind(catById.get(lastExpenseCat.current ?? -1)) ? lastExpenseCat.current : undefined
      setCategoryId(fallback ?? categories.find((c) => c.kind === t)?.id)
      userPickedCat.current = false
    }
  }

  const press = (k: Key | 'clear') => {
    haptic()
    setError('')
    setAmount((a) => nextAmount(a, k))
  }

  const pickSuggestion = (name: string, catId: number) => {
    haptic()
    setPayee(titleCase(name))
    setCategoryId(catId)
    userPickedCat.current = true
    payeeRef.current?.blur()
  }

  const save = async () => {
    if (saving) return
    const paise = toPaise(amount.endsWith('.') ? amount.slice(0, -1) : amount)
    if (!paise) { setError('Enter an amount above zero'); haptic(30); return }
    if (!accountId) { setError('Pick an account'); haptic(30); return }
    setSaving(true)
    try {
      const now = Date.now()
      const record: Transaction = {
        type, amount: paise, accountId, categoryId, payee: payee.trim() || undefined, note: note.trim() || undefined,
        date, source: tx?.source ?? 'manual', isOneOff: type === 'expense' && oneOff, createdAt: tx?.createdAt ?? now, updatedAt: now,
      }
      if (tx?.id) await db.transactions.update(tx.id, record)
      else await db.transactions.add(record)
      if (categoryId && payee.trim()) await rememberPayee(payee, categoryId)
      await setSetting('lastAccountId', accountId)
      if (type === 'expense' && categoryId) await setSetting('lastCategoryId', categoryId)
      haptic(15)
      toast(editing ? 'Updated' : 'Saved')
      onClose()
    } catch {
      setError('Could not save. Please try again.')
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!tx?.id || !(await ask('Delete this entry?'))) return
    await db.transactions.delete(tx.id)
    haptic(15)
    toast('Deleted')
    onClose()
  }

  // Physical keyboard: digits, '.', Backspace, Enter (not while typing in a field).
  const saveRef = useRef(save)
  useEffect(() => { saveRef.current = save })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTextTarget(e.target)) return
      if (/^[0-9]$/.test(e.key) || e.key === '.') { e.preventDefault(); setError(''); setAmount((a) => nextAmount(a, e.key as Key)) }
      else if (e.key === 'Backspace') { e.preventDefault(); setAmount((a) => nextAmount(a, 'back')) }
      else if (e.key === 'Enter') { e.preventDefault(); void saveRef.current() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Keep the selected category visible in its scrolling row.
  const catRow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = catRow.current
    const el = row?.querySelector<HTMLElement>(`[data-cat="${categoryId}"]`)
    if (!row || !el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' })
  }, [categoryId, visibleCats])

  const title = `${editing ? 'Edit' : 'Add'} ${type}`
  const customDate = date !== today && date !== yesterday

  const footer = (
    <div>
      <Keypad onKey={press} />
      <div className="mt-2 flex gap-2">
        {editing && (
          <button onClick={remove} aria-label="Delete entry"
            className="press grid h-12 w-12 flex-none place-items-center rounded-2xl border border-red text-red">
            <Icon name="trash" size={20} />
          </button>
        )}
        <button onClick={save} disabled={saving}
          className="press flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-acc font-semibold text-white disabled:opacity-50">
          <Icon name="check" size={20} /> {editing ? 'Save changes' : 'Save'}
        </button>
      </div>
    </div>
  )

  return (
    <Sheet title={title.charAt(0).toUpperCase() + title.slice(1)} onClose={onClose} footer={footer}>
      <Segmented<Kind> label="Entry type" value={type} onChange={changeType}
        options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />

      {/* Amount, with a receipt-style read-back of what will be saved */}
      <div className="mt-3 rounded-3xl bg-linear-to-b from-sun to-card2 px-4 pt-3 pb-2 text-center" aria-live="polite">
        <p className={`flex items-baseline justify-center gap-1 font-bold tracking-tight ${amount ? (type === 'income' ? 'text-grn' : 'text-tx') : 'text-mut'}`}>
          <span className="text-2xl">₹</span>
          <span className="text-[40px] leading-[48px]" aria-label={`Amount ${groupIN(amount)} rupees`}>{groupIN(amount)}</span>
        </p>
        {error
          ? <p className="min-h-5 pb-1 text-sm text-red" role="alert">{error}</p>
          : <p className="min-h-5 truncate pb-1 text-sm text-mut">{payee.trim() ? entrySummary([titleCase(payee), catById.get(categoryId ?? -1)?.name, accounts.find((a) => a.id === accountId)?.name]) : (type === 'income' ? 'What came in?' : 'What did you spend on?')}</p>}
      </div>

      {/* Payee */}
      <label htmlFor="add-payee" className="sr-only">{type === 'income' ? 'From (payer)' : 'Payee or shop'}</label>
      <input id="add-payee" ref={payeeRef} value={payee} maxLength={60} autoComplete="off" enterKeyHint="done"
        onChange={(e) => setPayee(e.target.value)} onFocus={() => setPayeeFocus(true)} onBlur={() => setPayeeFocus(false)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        placeholder={type === 'income' ? 'Who paid you? (e.g. Salary)' : 'Where, or what for? (e.g. Chai & samosa)'}
        className="mt-3 h-11 w-full rounded-xl border border-line bg-card2 px-3 text-tx outline-none placeholder:text-mut focus:border-acc" />
      {payeeFocus && suggestions.length > 0 && (
        <div role="group" aria-label="Recent payees" className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
          {suggestions.map((s) => (
            <button key={s.name} onPointerDown={(e) => e.preventDefault()} onClick={() => pickSuggestion(s.name, s.categoryId)}
              className="press flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-card px-3 py-1.5 text-sm">
              <span aria-hidden="true">{catById.get(s.categoryId)?.icon}</span>{titleCase(s.name)}
            </button>
          ))}
        </div>
      )}

      {/* Category */}
      <ChipRow label="Category" rowRef={catRow}>
        {visibleCats.map((c) => (
          <span key={c.id} data-cat={c.id} className="flex-none">
            <Chip on={c.id === categoryId} onClick={() => { haptic(); userPickedCat.current = true; setCategoryId(c.id) }}>
              <span aria-hidden="true">{c.icon}</span> {c.name}
            </Chip>
          </span>
        ))}
        {!visibleCats.length && <span className="py-2 text-sm text-mut">No {type} categories yet</span>}
      </ChipRow>

      {/* Account */}
      <ChipRow label={type === 'income' ? 'Received in' : 'Paid from'} visibleLabel>
        {liveAccounts.map((a) => (
          <Chip key={a.id} on={a.id === accountId} onClick={() => { haptic(); setError(''); setAccountId(a.id) }}>{a.name}</Chip>
        ))}
      </ChipRow>

      {/* Date */}
      <ChipRow label="Date" visibleLabel>
        <Chip on={date === today} onClick={() => { haptic(); setDate(today); setPicking(false) }}>Today</Chip>
        <Chip on={date === yesterday} onClick={() => { haptic(); setDate(yesterday); setPicking(false) }}>Yesterday</Chip>
        <Chip on={customDate} onClick={() => { haptic(); setPicking(true) }}>
          <span className="inline-flex items-center gap-1.5">
            <Icon name="calendar" size={16} />{customDate ? dayLabel(date) : 'Pick date'}
          </span>
        </Chip>
      </ChipRow>
      {picking && (
        <div className="mt-2 flex items-center gap-3">
          <label htmlFor="add-date" className="text-sm text-mut">On</label>
          <input id="add-date" type="date" value={date} max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-11 flex-1 rounded-xl border border-line bg-card2 px-3 text-tx outline-none focus:border-acc" />
        </div>
      )}

      {/* More */}
      <button onClick={() => setMore((m) => !m)} aria-expanded={more} aria-controls="add-more"
        className="mt-2 flex min-h-11 items-center gap-1 text-sm font-medium text-mut">
        <Icon name="chevronR" size={16} className={`transition-transform ${more ? 'rotate-90' : ''}`} />
        More
        {!more && (note.trim() || oneOff) && <span className="text-xs">· {[note.trim() && 'note', oneOff && 'one-off'].filter(Boolean).join(', ')}</span>}
      </button>
      {more && (
        <div id="add-more" className="pb-3">
          <label htmlFor="add-note" className="mb-1 block text-xs font-medium text-mut">Note (optional)</label>
          <input id="add-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} enterKeyHint="done"
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            className="mt-3 h-11 w-full rounded-xl border border-line bg-card2 px-3 text-tx outline-none focus:border-acc" />
          {type === 'expense' && (
            <label className="mt-2 flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-card2 px-3">
              <span className="text-sm">One-off <span className="text-mut">(leave out of usual day)</span></span>
              <input type="checkbox" role="switch" checked={oneOff} onChange={(e) => setOneOff(e.target.checked)}
                className="h-5 w-5 flex-none accent-acc" />
            </label>
          )}
        </div>
      )}
    </Sheet>
  )
}

function ChipRow({ label, visibleLabel = false, rowRef, children }: {
  label: string; visibleLabel?: boolean; rowRef?: RefObject<HTMLDivElement | null>; children: ReactNode
}) {
  return (
    <div ref={rowRef} role="group" aria-label={label}
      className="no-scrollbar relative -mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4">
      {visibleLabel && <span className="w-[72px] flex-none text-xs font-medium text-mut" aria-hidden="true">{label}</span>}
      {children}
    </div>
  )
}

function Keypad({ onKey }: { onKey: (k: Key | 'clear') => void }) {
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  const startHold = () => {
    held.current = false
    hold.current = setTimeout(() => { held.current = true; onKey('clear') }, 500)
  }
  const endHold = () => clearTimeout(hold.current)
  useEffect(() => () => clearTimeout(hold.current), [])

  return (
    <div className="grid grid-cols-3 gap-1.5" aria-label="Amount keypad" role="group">
      {KEYS.map((k) => k === 'back' ? (
        <button key={k} aria-label="Delete last digit (hold to clear)" title="Hold to clear"
          onPointerDown={startHold} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => { if (held.current) { held.current = false; return } onKey('back') }}
          className="press grid h-11 select-none place-items-center rounded-xl bg-card2 text-mut active:bg-line">
          <Icon name="backspace" size={22} />
        </button>
      ) : (
        <button key={k} onClick={() => onKey(k)} aria-label={k === '.' ? 'Decimal point' : k}
          className="press h-11 select-none rounded-xl bg-card2 text-xl font-semibold text-tx active:bg-line">
          {k}
        </button>
      ))}
    </div>
  )
}
