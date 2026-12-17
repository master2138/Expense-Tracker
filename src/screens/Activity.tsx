import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Account, type Category, type Transaction } from '../db'
import { addMonths, haptic, startOfMonth, useCatalog, useMonthTx, useSettings, useSwipe } from '../hooks'
import { Chip, EmptyState, Icon, Money, MonthSwitcher, PrimaryButton, ScreenHeader, Sheet, TxList, sortNewest } from '../ui'

export type Props = { onOpen: (t: Transaction) => void }

type Kind = 'all' | 'expense' | 'income'
const PAGE = 200
const NO_TX: Transaction[] = []

/** Rupee value of integer paise as a plain string, e.g. 25000 -> "250", 12050 -> "120.5". No float math. */
function rupeeString(paise: number): string {
  const r = Math.floor(paise / 100), p = paise % 100
  if (!p) return String(r)
  return `${r}.${String(p).padStart(2, '0').replace(/0$/, '')}`
}

/** Strips ₹, commas and spaces so "₹1,250" and "1250" compare equal. Returns null if not a number. */
function numericQuery(q: string): string | null {
  const s = q.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '')
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null
  return s.replace(/\.0*$/, '').replace(/(\.\d)0$/, '$1')
}

function useFilters() {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [catIds, setCatIds] = useState<number[]>([])
  const [accId, setAccId] = useState<number | null>(null)
  const active = kind !== 'all' || catIds.length > 0 || accId != null
  const clear = useCallback(() => { setKind('all'); setCatIds([]); setAccId(null); setQuery('') }, [])
  return { query, setQuery, kind, setKind, catIds, setCatIds, accId, setAccId, active, clear }
}

function useResults(month: Date, f: ReturnType<typeof useFilters>, catById: Map<number, Category>, accById: Map<number, Account>) {
  const q = useDeferredValue(f.query.trim().toLowerCase())
  const searching = q.length > 0
  const monthTx = useMonthTx(month)
  const allTx = useLiveQuery(() => (searching ? db.transactions.toArray() : NO_TX), [searching], NO_TX)
  const source = searching ? allTx : monthTx

  return useMemo(() => {
    const num = searching ? numericQuery(q) : null
    const cats = new Set(f.catIds)
    const list = source.filter((t) => {
      if (f.kind !== 'all' && t.type !== f.kind) return false
      if (cats.size && !cats.has(t.categoryId ?? -1)) return false
      if (f.accId != null && t.accountId !== f.accId && t.toAccountId !== f.accId) return false
      if (!searching) return true
      if (num != null) {
        const r = rupeeString(t.amount)
        if (r === num || r.split('.')[0] === num) return true
      }
      const hay = [t.payee, t.note, catById.get(t.categoryId ?? -1)?.name, accById.get(t.accountId)?.name,
        t.toAccountId != null ? accById.get(t.toAccountId)?.name : undefined]
      return hay.some((s) => s?.toLowerCase().includes(q))
    }).sort(sortNewest)
    let spent = 0, income = 0
    for (const t of list) {
      if (t.type === 'expense') spent += t.amount
      else if (t.type === 'income') income += t.amount
    }
    return { list, spent, income, searching, monthEmpty: !searching && monthTx.length === 0 }
  }, [source, monthTx.length, searching, q, f.kind, f.catIds, f.accId, catById, accById])
}

export default function Activity({ onOpen }: Props) {
  const { hide } = useSettings()
  const { categories, accounts, catById, accById } = useCatalog()
  const [month, setMonth] = useState(() => startOfMonth())
  const f = useFilters()
  const { list, spent, income, searching, monthEmpty } = useResults(month, f, catById, accById)
  const [sheet, setSheet] = useState<'cat' | 'acc' | null>(null)

  // Reset pagination whenever the result scope changes.
  const scopeKey = `${month.getTime()}|${f.query}|${f.kind}|${f.catIds.join(',')}|${f.accId}`
  const [page, setPage] = useState({ key: scopeKey, n: PAGE })
  const limit = page.key === scopeKey ? page.n : PAGE

  const shift = useCallback((n: number) => { if (!searching) { haptic(); setMonth((m) => addMonths(m, n)) } }, [searching])
  const swipeRef = useSwipe<HTMLDivElement>(() => shift(1), () => shift(-1))
  const closeSheet = useCallback(() => setSheet(null), [])

  const catLabel = f.catIds.length === 0 ? 'Category'
    : f.catIds.length === 1 ? (catById.get(f.catIds[0])?.name ?? 'Category') : `${f.catIds.length} categories`
  const accLabel = f.accId == null ? 'Account' : (accById.get(f.accId)?.name ?? 'Account')
  const shown = list.length > limit ? list.slice(0, limit) : list

  return (
    <div>
      <ScreenHeader title="Activity" />

      <div className="sticky top-0 z-10 bg-bg safe-t pb-2">
        <div className="px-4 pt-1">
          <div className="relative">
            <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mut" />
            <input type="search" value={f.query} onChange={(e) => f.setQuery(e.target.value)} aria-label="Search entries"
              placeholder="Search shop, note or amount" enterKeyHint="search" autoComplete="off"
              className="h-11 w-full rounded-xl border border-line bg-card pr-11 pl-10 text-[15px] text-tx placeholder:text-mut focus:border-acc focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
            {f.query && (
              <button onClick={() => f.setQuery('')} aria-label="Clear search"
                className="press absolute top-0 right-0 grid h-11 w-11 place-items-center text-mut">
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        </div>
        <div className="no-scrollbar mt-2 flex items-center gap-2 overflow-x-auto px-4" role="group" aria-label="Filters">
          <Chip on={f.kind === 'all'} onClick={() => f.setKind('all')}>All</Chip>
          <Chip on={f.kind === 'expense'} onClick={() => f.setKind('expense')}>Expenses</Chip>
          <Chip on={f.kind === 'income'} onClick={() => f.setKind('income')}>Income</Chip>
          <Chip on={f.catIds.length > 0} onClick={() => setSheet('cat')}>{catLabel} ▾</Chip>
          <Chip on={f.accId != null} onClick={() => setSheet('acc')}>{accLabel} ▾</Chip>
          {f.active && (
            <button onClick={() => { f.setKind('all'); f.setCatIds([]); f.setAccId(null) }}
              className="press flex-none px-2 py-2 text-sm font-semibold whitespace-nowrap text-acc">Clear filters</button>
          )}
        </div>
      </div>

      {searching
        ? <p className="px-4 pt-1 text-center text-xs text-mut" aria-live="polite">Searching all months</p>
        : <div className="pt-1"><MonthSwitcher month={month} onChange={(d) => setMonth(startOfMonth(d))} /></div>}

      <div ref={swipeRef} className="min-h-[50vh] px-4">
        {list.length > 0 && (
          <p className="mt-2 rounded-xl bg-card2 px-3 py-2 text-xs text-mut" aria-live="polite">
            {list.length} {list.length === 1 ? 'entry' : 'entries'} · Spent <Money paise={spent} hide={hide} className="font-semibold text-tx" />
            {' '}· Income <Money paise={income} hide={hide} className="font-semibold text-grn" />
          </p>
        )}

        {monthEmpty && !f.active ? (
          <EmptyState emoji="🗓️" title="No entries this month"
            body="Tap + below to log a spend, or swipe to see another month." />
        ) : list.length === 0 ? (
          <EmptyState emoji="🔍" title="Nothing matches"
            body={searching ? 'Try a different word or amount, or clear the filters.' : 'No entries this month match these filters.'}
            action={<button onClick={f.clear} className="press rounded-xl border border-line bg-card2 px-4 py-2.5 text-sm font-semibold">Clear filters</button>} />
        ) : (
          <>
            <TxList list={shown} hide={hide} catById={catById} accById={accById} onOpen={onOpen} />
            {list.length > limit && (
              <div className="mt-3">
                <PrimaryButton tone="ghost" onClick={() => setPage({ key: scopeKey, n: limit + PAGE })}>
                  Show more ({list.length - limit} left)
                </PrimaryButton>
              </div>
            )}
          </>
        )}
      </div>

      {sheet === 'cat' && (
        <CategorySheet categories={categories} selected={f.catIds} onChange={f.setCatIds} onClose={closeSheet} />
      )}
      {sheet === 'acc' && (
        <Sheet title="Account" onClose={closeSheet}>
          <ul className="pb-3">
            <PickRow label="Any account" on={f.accId == null} onClick={() => { f.setAccId(null); closeSheet() }} />
            {accounts.filter((a) => !a.archived || a.id === f.accId).map((a) => (
              <PickRow key={a.id} label={a.name} on={f.accId === a.id} onClick={() => { f.setAccId(a.id!); closeSheet() }} />
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  )
}

function CategorySheet({ categories, selected, onChange, onClose }: {
  categories: Category[]; selected: number[]; onChange: (ids: number[]) => void; onClose: () => void
}) {
  const sel = new Set(selected)
  const toggle = (id: number) => onChange(sel.has(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const groups: [string, Category[]][] = [
    ['Spending', categories.filter((c) => c.kind === 'expense')],
    ['Income', categories.filter((c) => c.kind === 'income')],
  ]
  return (
    <Sheet title="Categories" onClose={onClose} footer={
      <div className="flex gap-2 pb-3">
        <PrimaryButton tone="ghost" onClick={() => onChange([])} disabled={selected.length === 0}>Clear</PrimaryButton>
        <PrimaryButton onClick={onClose}>Done{selected.length ? ` (${selected.length})` : ''}</PrimaryButton>
      </div>
    }>
      <p className="pb-2 text-sm text-mut">Pick one or more.</p>
      {groups.map(([title, list]) => list.length > 0 && (
        <section key={title} className="pb-3">
          <h3 className="pb-1 text-xs font-semibold tracking-wider text-mut uppercase">{title}</h3>
          <ul>
            {list.map((c) => (
              <PickRow key={c.id} label={c.name} icon={c.icon} colour={c.colour} on={sel.has(c.id!)} onClick={() => toggle(c.id!)} />
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  )
}

function PickRow({ label, icon, colour, on, onClick }: { label: string; icon?: string; colour?: string; on: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} aria-pressed={on}
        className={`press flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-2 text-left ${on ? 'bg-acc-soft' : 'active:bg-card2'}`}>
        {icon && (
          <span className="grid h-9 w-9 flex-none place-items-center rounded-lg" style={{ background: (colour ?? '#90a4ae') + '26' }} aria-hidden="true">{icon}</span>
        )}
        <span className={`flex-1 ${on ? 'font-semibold' : ''}`}>{label}</span>
        <span className={`grid h-6 w-6 place-items-center rounded-full border ${on ? 'border-acc bg-acc text-white' : 'border-line'}`} aria-hidden="true">
          {on && <Icon name="check" size={14} />}
        </span>
      </button>
    </li>
  )
}
