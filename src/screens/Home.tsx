import { useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category, type Transaction } from '../db'
import { formatPaise } from '../money'
import { usualDay } from '../logic'
import { netWorthAt, personBalances } from '../ledger'
import { budgetLine, greeting, todayLine, weekLine } from '../voice'
import { ComingUp } from './Bills'
import { InstallHint } from './Install'
import { isoOf, monthRange, startOfMonth, useBudgets, useCatalog, useMonthTx, useSettings, type Tab } from '../hooks'
import { Card, EmptyState, Icon, IconButton, Money, useCountUp, PrimaryButton, ScreenHeader, TxList, sortNewest } from '../ui'

export type Props = { onAdd: () => void; onOpen: (t: Transaction) => void; goTo: (t: Tab, sub?: string) => void }

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
type Period = 'week' | 'month'

/** Monday-start dates (ISO) of the week containing `d`. */
function weekDays(d = new Date()): string[] {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => isoOf(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)))
}
const shiftDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }

const actionCls = 'press -my-2 rounded-lg px-2 py-2 text-sm font-semibold text-acc'

/** All the numbers the Home screen needs. */
function useHomeData() {
  const [now] = useState(() => new Date()) // fixed per mount; Home remounts on every tab switch
  const today = isoOf(now)
  const [month] = useState(startOfMonth)
  const monthTx = useMonthTx(month)
  const week = useMemo(() => weekDays(now), [now])
  const lastWeekFrom = shiftDays(week[0], -7)
  const weekTx = useLiveQuery(() => db.transactions.where('date').between(lastWeekFrom, week[6], true, true).toArray(), [lastWeekFrom, week], [] as Transaction[])
  const all = useLiveQuery(() => db.transactions.toArray(), [], undefined as Transaction[] | undefined)
  const { accounts, billCatIds } = useCatalog()
  const people = useLiveQuery(() => db.people.count(), [], 0)

  return useMemo(() => {
    const txs = all ?? []
    let spent = 0, income = 0
    const byCat = new Map<number, number>()
    for (const t of monthTx) {
      if (t.type === 'income') income += t.amount
      if (t.type !== 'expense') continue
      spent += t.amount
      byCat.set(t.categoryId ?? -1, (byCat.get(t.categoryId ?? -1) ?? 0) + t.amount)
    }
    const perDay = new Map<string, number>()
    let weekIncome = 0
    for (const t of weekTx) {
      if (t.type === 'expense') perDay.set(t.date, (perDay.get(t.date) ?? 0) + t.amount)
      if (t.type === 'income' && t.date >= week[0]) weekIncome += t.amount
    }
    const weekTotals = week.map((d) => perDay.get(d) ?? 0)
    const todayIdx = week.indexOf(today)
    const lastWeekSoFar = week.slice(0, todayIdx + 1).reduce((s, d) => s + (perDay.get(shiftDays(d, -7)) ?? 0), 0)
    const recent = [...txs].sort(sortNewest).slice(0, 5)
    const expenses = txs.filter((t) => t.type === 'expense')
    return {
      loading: all === undefined, empty: txs.length === 0,
      today, week, weekTotals, weekTotal: weekTotals.reduce((a, b) => a + b, 0), lastWeekSoFar, weekIncome,
      todaySpent: weekTotals[todayIdx] ?? 0, spent, income, byCat,
      usual: usualDay(expenses, billCatIds),
      netWorth: netWorthAt(accounts, txs).total,
      owedToMe: [...personBalances(txs).values()].reduce((s, v) => s + Math.max(0, v), 0),
      iOwe: [...personBalances(txs).values()].reduce((s, v) => s + Math.max(0, -v), 0),
      hasPeople: people > 0,
      daysLeft: monthRange(month).days - now.getDate() + 1,
      monthName: now.toLocaleDateString('en-IN', { month: 'long' }),
      recent,
    }
  }, [all, monthTx, weekTx, week, today, accounts, billCatIds, people, month, now])
}

export default function Home({ onAdd, onOpen, goTo }: Props) {
  const { hide, setHide, name, installHintOff, hideInstallHint } = useSettings()
  const { catById, accById } = useCatalog()
  const { total: budget } = useBudgets()
  const [period, setPeriod] = useState<Period>('week')
  const d = useHomeData()

  const header = (
    <ScreenHeader title={greeting(name)} right={
      <>
        <IconButton icon={hide ? 'eyeOff' : 'eye'} label={hide ? 'Show amounts' : 'Hide amounts'} onClick={() => setHide(!hide)} active={hide} />
        <IconButton icon="gear" label="Settings" onClick={() => goTo('settings')} />
      </>
    } />
  )

  if (d.loading) return header // avoid flashing the empty state

  if (d.empty) {
    return (
      <div>
        {header}
        <Card className="anim-fade">
          <EmptyState emoji="👋" title="Let's start with today"
            body="What was the last thing you paid for? A chai, an auto ride, groceries — add it in a few taps. It stays on this phone, nowhere else."
            action={<PrimaryButton onClick={onAdd}>Add my first spend</PrimaryButton>} />
        </Card>
      </div>
    )
  }

  return (
    <div className="anim-fade">
      {header}
      <Hero d={d} period={period} setPeriod={setPeriod} budget={budget} hide={hide}
        onSetBudget={() => goTo('settings')} onNetWorth={() => goTo('money', 'networth')} />
      {!installHintOff && <InstallHint onDismiss={hideInstallHint} />}
      <ComingUp goToBills={() => goTo('money', 'bills')} />
      {d.hasPeople && (d.owedToMe > 0 || d.iOwe > 0) && (
        <button onClick={() => goTo('money', 'people')} className="press mx-4 mt-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border border-line bg-card p-4 text-left">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-sun text-lg" aria-hidden="true">🤝</span>
          <span className="min-w-0 flex-1 text-sm">
            <b className="block text-[15px]">Lent &amp; borrowed</b>
            <span className="text-mut">
              {d.owedToMe > 0 && <>Friends owe you <Money paise={d.owedToMe} hide={hide} className="font-semibold text-grn" /></>}
              {d.owedToMe > 0 && d.iOwe > 0 && ' · '}
              {d.iOwe > 0 && <>you owe <Money paise={d.iOwe} hide={hide} className="font-semibold text-amb" /></>}
            </span>
          </span>
          <Icon name="chevronR" size={18} className="text-mut" />
        </button>
      )}
      {d.spent > 0 && (
        <TopCategories byCat={d.byCat} spent={d.spent} catById={catById} hide={hide} onMore={() => goTo('insights')} />
      )}
      <Card title="Latest" action={<button onClick={() => goTo('activity')} className={actionCls}>See all</button>}>
        <TxList list={d.recent} hide={hide} catById={catById} accById={accById} onOpen={onOpen} />
      </Card>
    </div>
  )
}

type HomeData = ReturnType<typeof useHomeData>

// ---------- Hero: week or month at a glance, in words and numbers ----------
function Hero({ d, period, setPeriod, budget, hide, onSetBudget, onNetWorth }: {
  d: HomeData; period: Period; setPeriod: (p: Period) => void; budget: number | null; hide: boolean; onSetBudget: () => void; onNetWorth: () => void
}) {
  const fmt = (p: number) => formatPaise(p, hide)
  const isWeek = period === 'week'
  const total = isWeek ? d.weekTotal : d.spent
  const line = isWeek ? weekLine(d.weekTotal, d.lastWeekSoFar, fmt) : budget ? budgetLine(budget, d.spent, d.daysLeft, fmt) : null
  return (
    <section aria-labelledby="hero-h" className="mx-4 mt-2 overflow-hidden rounded-[28px] border border-line bg-linear-to-b from-sun to-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="hero-h" className="text-sm font-medium text-mut">{isWeek ? 'Spent this week' : `Spent in ${d.monthName}`}</h2>
        <div role="radiogroup" aria-label="Show week or month" className="flex rounded-full bg-card2 p-0.5 text-xs font-semibold">
          {(['week', 'month'] as const).map((p) => (
            <button key={p} role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}
              className={`rounded-full px-3 py-1.5 capitalize ${period === p ? 'bg-tx text-bg' : 'text-mut'}`}>{p}</button>
          ))}
        </div>
      </div>
      <BigAmount paise={total} hide={hide} />
      <p className="mt-1 text-[15px] text-tx/90" aria-live="polite">{todayLine(d.todaySpent, d.usual, fmt)}</p>

      {isWeek
        ? <WeekBars week={d.week} totals={d.weekTotals} today={d.today} usual={d.usual} hide={hide} />
        : budget
          ? <BudgetBar budget={budget} spent={d.spent} />
          : <button onClick={onSetBudget} className="press -mx-2 mt-3 rounded-lg px-2 py-2 text-sm font-semibold text-acc">Set a monthly budget</button>}
      {line && <p className="mt-2 text-sm text-mut">{line}</p>}

      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4">
        <Stat label="Income">{(isWeek ? d.weekIncome : d.income) > 0 ? <Money paise={isWeek ? d.weekIncome : d.income} hide={hide} className="text-grn" /> : <span className="font-normal text-mut">None yet</span>}</Stat>
        <Stat label="A usual day">{d.usual == null ? <span className="text-mut" title="Log a few more days">—</span> : <Money paise={d.usual} hide={hide} />}</Stat>
        <button onClick={onNetWorth} className="press -m-1 rounded-xl p-1 text-left" aria-label="Open net worth">
          <Stat label="Net worth"><Money paise={d.netWorth} hide={hide} /></Stat>
        </button>
      </dl>
    </section>
  )
}

/** Large amount with a smaller ₹, like a price tag. */
function BigAmount({ paise, hide }: { paise: number; hide: boolean }) {
  const v = useCountUp(paise)
  const text = formatPaise(paise, hide)
  const shown = formatPaise(v === paise ? v : Math.round(v / 100) * 100, hide)
  const [sym, ...rest] = shown
  return (
    <p className="mt-2 flex items-start font-bold tracking-tight" aria-label={text}>
      <span className="mt-1.5 mr-0.5 text-2xl text-mut" aria-hidden="true">{sym}</span>
      <span className="text-[44px] leading-none" aria-hidden="true">{rest.join('').trim()}</span>
    </p>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-mut">{label}</dt>
      <dd className="mt-0.5 truncate text-[15px] font-semibold">{children}</dd>
    </div>
  )
}

function BudgetBar({ budget, spent }: { budget: number; spent: number }) {
  const over = spent > budget
  const pct = Math.min(100, Math.round((spent / budget) * 100))
  return (
    <div role="progressbar" aria-label="Monthly budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
      className="mt-4 h-2.5 overflow-hidden rounded-full bg-card2">
      <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${over ? 'bg-red' : pct >= 85 ? 'bg-amb' : 'bg-acc'}`}
        style={{ width: `${pct}%` }} />
    </div>
  )
}

function WeekBars({ week, totals, today, usual, hide }: { week: string[]; totals: number[]; today: string; usual: number | null; hide: boolean }) {
  const todayIdx = week.indexOf(today)
  const [sel, setSel] = useState<number | null>(null)
  const max = Math.max(1, usual ?? 0, ...totals)
  const usualPct = usual ? (usual / max) * 100 : null
  const dayName = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' })
  return (
    <div className="mt-3">
      <div className="relative h-24" role="group" aria-label="Spending by day this week" onMouseLeave={() => setSel(null)}>
        {usualPct != null && (
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-mut/60" style={{ bottom: `${usualPct}%` }} aria-hidden="true" />
        )}
        <div className="grid h-full grid-cols-7 items-end gap-2">
          {week.map((iso, i) => {
            const v = totals[i], future = iso > today, isToday = i === todayIdx
            return (
              <button key={iso} onClick={() => setSel(i === sel ? null : i)} onFocus={() => setSel(i)} onMouseEnter={() => setSel(i)}
                aria-label={`${dayName(iso)}${isToday ? ' (today)' : ''}: ${future ? 'not yet' : hide ? 'amount hidden' : formatPaise(v)}`}
                className="flex h-full items-end justify-center">
                <span aria-hidden="true" style={{ animationDelay: `${i * 35}ms`, height: v > 0 ? `${Math.max(6, (v / max) * 100)}%` : '4px' }}
                  className={`bar-grow w-full max-w-9 rounded-lg transition-[height] duration-300 motion-reduce:transition-none ${isToday ? 'bg-acc' : v > 0 ? 'bg-tx/25' : 'bg-line'} ${sel === i ? 'ring-2 ring-acc/50' : ''} ${future ? 'opacity-40' : ''}`} />
              </button>
            )
          })}
        </div>
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-2 text-center text-[11px]" aria-hidden="true">
        {week.map((iso, i) => <span key={iso} className={i === todayIdx ? 'font-bold text-acc' : 'text-mut'}>{DAY_LETTERS[i]}</span>)}
      </div>
      <p className="mt-1 flex h-4 justify-between text-[11px] text-mut" aria-live="polite">
        <span>{usualPct != null && <><span aria-hidden="true">┄ </span>a usual day</>}</span>
        <span>{sel != null && <>{dayName(week[sel])} · <Money paise={totals[sel]} hide={hide} className="font-semibold text-tx" /></>}</span>
      </p>
    </div>
  )
}

// ---------- Top categories ----------
function TopCategories({ byCat, spent, catById, hide, onMore }: {
  byCat: Map<number, number>; spent: number; catById: Map<number, Category>; hide: boolean; onMore: () => void
}) {
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
  return (
    <Card title="Where it's going" action={<button onClick={onMore} className={actionCls}>See insights</button>}>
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
