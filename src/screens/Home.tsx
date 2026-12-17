import { useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category, type Transaction } from '../db'
import { formatPaise } from '../money'
import { usualDay } from '../logic'
import { isoOf, monthRange, startOfMonth, useBudgets, useCatalog, useMonthTx, useSettings, type Tab } from '../hooks'
import { Card, EmptyState, IconButton, Money, PrimaryButton, ScreenHeader, TxList, sortNewest } from '../ui'

export type Props = { onAdd: () => void; onOpen: (t: Transaction) => void; goTo: (t: Tab, sub?: string) => void }

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function greeting(h = new Date().getHours()) {
  if (h >= 5 && h < 12) return 'Good morning'
  if (h >= 12 && h < 17) return 'Good afternoon'
  if (h >= 17 && h < 22) return 'Good evening'
  return 'Good night'
}

/** Monday-start dates (ISO) of the week containing `d`. */
function weekDays(d = new Date()): string[] {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => isoOf(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)))
}

const actionCls = 'press -my-2 rounded-lg px-2 py-2 text-sm font-semibold text-acc'

/** All the numbers the Home screen needs, for the current month and week. */
function useHomeData() {
  const [now] = useState(() => new Date()) // fixed per mount; Home remounts on every tab switch
  const today = isoOf(now)
  const [month] = useState(startOfMonth)
  const monthTx = useMonthTx(month)
  const week = useMemo(() => weekDays(now), [now])
  const weekFrom = week[0], weekTo = week[6]
  const weekTx = useLiveQuery(() => db.transactions.where('date').between(weekFrom, weekTo, true, true).toArray(), [weekFrom, weekTo], [] as Transaction[])
  const expenses = useLiveQuery(() => db.transactions.where('type').equals('expense').toArray(), [], [] as Transaction[])
  // Last 5 overall. Fetch the newest 5 by date, then everything on/after the oldest of those, so same-day ties sort by createdAt.
  const recent = useLiveQuery(async () => {
    const top = await db.transactions.orderBy('date').reverse().limit(5).toArray()
    if (top.length === 0) return []
    const floor = top[top.length - 1].date
    return (await db.transactions.where('date').aboveOrEqual(floor).toArray()).sort(sortNewest).slice(0, 5)
  }, [])
  const { billCatIds } = useCatalog()

  const { spent, byCat } = useMemo(() => {
    let spent = 0
    const byCat = new Map<number, number>()
    for (const t of monthTx) {
      if (t.type !== 'expense') continue
      spent += t.amount
      const k = t.categoryId ?? -1
      byCat.set(k, (byCat.get(k) ?? 0) + t.amount)
    }
    return { spent, byCat }
  }, [monthTx])

  const weekTotals = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of weekTx) if (t.type === 'expense') m.set(t.date, (m.get(t.date) ?? 0) + t.amount)
    return week.map((iso) => m.get(iso) ?? 0)
  }, [weekTx, week])

  const usual = useMemo(() => usualDay(expenses, billCatIds), [expenses, billCatIds])
  const { days } = monthRange(month)
  const daysLeft = days - now.getDate() + 1

  return { today, week, weekTotals, todaySpent: weekTotals[week.indexOf(today)] ?? 0, spent, byCat, usual, daysLeft, recent }
}

export default function Home({ onAdd, onOpen, goTo }: Props) {
  const { hide, setHide } = useSettings()
  const { catById, accById } = useCatalog()
  const { total: budget } = useBudgets()
  const d = useHomeData()

  const header = (
    <>
      <ScreenHeader title="Ledger" right={
        <>
          <IconButton icon={hide ? 'eyeOff' : 'eye'} label={hide ? 'Show amounts' : 'Hide amounts'} onClick={() => setHide(!hide)} active={hide} />
          <IconButton icon="gear" label="Settings" onClick={() => goTo('settings')} />
        </>
      } />
      <p className="-mt-2 px-4 text-sm text-mut">{greeting()}</p>
    </>
  )

  if (d.recent === undefined) return header // still loading; avoid flashing the empty state

  if (d.recent.length === 0) {
    return (
      <div>
        {header}
        <Card className="anim-fade">
          <EmptyState emoji="📒" title="Start your ledger"
            body="Log what you spend in a few taps. Everything stays on this phone: no account, no bank access, no uploads."
            action={<PrimaryButton onClick={onAdd}>Log your first spend</PrimaryButton>} />
        </Card>
      </div>
    )
  }

  return (
    <div className="anim-fade">
      {header}
      <Hero spent={d.spent} todaySpent={d.todaySpent} usual={d.usual} budget={budget} daysLeft={d.daysLeft} hide={hide} onSetBudget={() => goTo('settings')} />
      <WeekCard week={d.week} totals={d.weekTotals} today={d.today} hide={hide} />
      {d.spent > 0 && (
        <TopCategories byCat={d.byCat} spent={d.spent} catById={catById} hide={hide} onMore={() => goTo('insights')} />
      )}
      <Card title="Recent" action={<button onClick={() => goTo('activity')} className={actionCls}>See all</button>}>
        <TxList list={d.recent} hide={hide} catById={catById} accById={accById} onOpen={onOpen} />
      </Card>
    </div>
  )
}

// ---------- Hero ----------
function Hero({ spent, todaySpent, usual, budget, daysLeft, hide, onSetBudget }: {
  spent: number; todaySpent: number; usual: number | null; budget: number | null; daysLeft: number; hide: boolean; onSetBudget: () => void
}) {
  return (
    <section aria-labelledby="hero-h" className="mx-4 mt-3 rounded-3xl border border-line bg-linear-to-br from-acc-soft to-card p-5">
      <h2 id="hero-h" className="text-sm text-mut">Spent this month</h2>
      <Money paise={spent} hide={hide} className="mt-1 block text-4xl font-bold tracking-tight" />

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat label="A usual day" hint={usual == null ? 'Log a few more days' : undefined}>
          {usual == null ? '—' : <Money paise={usual} hide={hide} />}
        </Stat>
        <Stat label="Today"><Money paise={todaySpent} hide={hide} /></Stat>
      </div>

      {budget != null && budget > 0
        ? <BudgetBar budget={budget} spent={spent} daysLeft={daysLeft} hide={hide} />
        : (
          <button onClick={onSetBudget} className="press -mx-2 mt-3 rounded-lg px-2 py-2 text-sm font-medium text-acc">
            Set a monthly budget
          </button>
        )}
    </section>
  )
}

function Stat({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-card/70 px-3 py-2.5">
      <p className="text-xs text-mut">{label}</p>
      <p className="mt-0.5 text-lg font-semibold">{children}</p>
      {hint && <p className="text-xs text-mut">{hint}</p>}
    </div>
  )
}

function BudgetBar({ budget, spent, daysLeft, hide }: { budget: number; spent: number; daysLeft: number; hide: boolean }) {
  const left = budget - spent
  const over = left < 0
  const pct = Math.min(100, Math.round((spent / budget) * 100))
  const perDay = over ? 0 : Math.floor(left / Math.max(1, daysLeft))
  return (
    <div className="mt-4">
      <div role="progressbar" aria-label="Monthly budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
        className="h-2 overflow-hidden rounded-full bg-card2">
        <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${over ? 'bg-red' : pct >= 85 ? 'bg-amb' : 'bg-acc'}`}
          style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        {over
          ? <span className="font-semibold text-red">Over by <Money paise={-left} hide={hide} /></span>
          : <span><Money paise={left} hide={hide} className="font-semibold" /> <span className="text-mut">left · {daysLeft} {daysLeft === 1 ? 'day' : 'days'} to go</span></span>}
        {!over && (
          <span className="text-mut">Safe to spend <Money paise={perDay} hide={hide} className="font-semibold text-tx" />/day</span>
        )}
      </div>
    </div>
  )
}

// ---------- This week ----------
function WeekCard({ week, totals, today, hide }: { week: string[]; totals: number[]; today: string; hide: boolean }) {
  const todayIdx = week.indexOf(today)
  const [sel, setSel] = useState(todayIdx)
  const max = Math.max(1, ...totals)
  const selDate = week[sel]
  const selLabel = sel === todayIdx ? 'Today' : new Date(selDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })
  const weekTotal = totals.reduce((a, b) => a + b, 0)

  return (
    <Card title="This week" action={<span className="text-xs text-mut">Total <Money paise={weekTotal} hide={hide} /></span>}>
      <p className="text-sm text-mut" aria-live="polite">
        {selLabel}{' · '}<Money paise={totals[sel]} hide={hide} className="font-semibold text-tx" />
        {selDate > today && <span> (not yet)</span>}
      </p>
      <div className="mt-3 grid grid-cols-7 gap-1.5" role="group" aria-label="Spending by day this week">
        {week.map((iso, i) => {
          const v = totals[i]
          const h = v > 0 ? Math.max(8, Math.round((v / max) * 100)) : 4
          const isToday = i === todayIdx
          const on = i === sel
          const name = new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' })
          return (
            <button key={iso} onClick={() => setSel(i)} onFocus={() => setSel(i)} onMouseEnter={() => setSel(i)} aria-pressed={on}
              aria-label={`${name}${isToday ? ' (today)' : ''}: ${hide ? 'amount hidden' : formatPaise(v)}`}
              className="flex flex-col items-center gap-1.5 rounded-lg pt-1">
              <span className="flex h-24 w-full items-end justify-center" aria-hidden="true">
                <span className={`w-full max-w-7 rounded-md transition-[height,opacity] duration-300 motion-reduce:transition-none ${v > 0 ? 'bg-acc' : 'bg-line'}`}
                  style={{ height: `${h}%`, opacity: v > 0 ? (on || isToday ? 1 : 0.55) : 1 }} />
              </span>
              <span aria-hidden="true"
                className={`grid h-6 w-6 place-items-center rounded-full text-xs ${isToday ? 'bg-acc font-bold text-white' : on ? 'bg-card2 font-semibold text-tx' : 'text-mut'}`}>
                {DAY_LETTERS[i]}
              </span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

// ---------- Top categories ----------
function TopCategories({ byCat, spent, catById, hide, onMore }: {
  byCat: Map<number, number>; spent: number; catById: Map<number, Category>; hide: boolean; onMore: () => void
}) {
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
  return (
    <Card title="Top categories" action={<button onClick={onMore} className={actionCls}>See insights</button>}>
      <ul className="space-y-3 pt-1">
        {top.map(([id, v]) => {
          const c = catById.get(id)
          const pct = Math.round((v / spent) * 100)
          return (
            <li key={id}>
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-xl text-base" aria-hidden="true"
                  style={{ background: (c?.colour ?? '#90a4ae') + '26' }}>{c?.icon ?? '📦'}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{c?.name ?? 'Uncategorised'}</span>
                <span className="text-right">
                  <Money paise={v} hide={hide} className="font-semibold" />
                  <span className="ml-1.5 text-xs text-mut">{pct}%</span>
                </span>
              </div>
              <div className="mt-1.5 ml-12 h-1.5 overflow-hidden rounded-full bg-card2" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${Math.max(2, pct)}%`, background: c?.colour ?? '#90a4ae' }} />
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
