import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category, type Transaction } from '../db'
import { formatPaise } from '../money'
import { usualDay } from '../logic'
import { addMonths, monthRange, sameMonth, startOfMonth, useBudgets, useCatalog, useMonthTx, useSettings, useSwipe } from '../hooks'
import { Card, EmptyState, Money, MonthSwitcher, ScreenHeader, CountUpMoney } from '../ui'
import DailyBars from '../charts/DailyBars'
import Donut, { type Slice } from '../charts/Donut'
import { buildHighlights, compareSpend, monthStats, UNCATEGORISED, type Comparison, type Highlight, type MonthStats } from '../charts/insightsData'

export type Props = Record<string, never>

const OTHER_KEY = 'grp-other'
const OTHER_COLOUR = '#90a4ae'
const SMALL_SHARE = 0.03

const shortMonth = (d: Date) => d.toLocaleDateString('en-IN', { month: 'short' })

/** All derived numbers for the month on screen. */
function useInsights(month: Date, hide: boolean) {
  // Read the clock once per mount; the screen remounts when the tab is revisited.
  const [now] = useState(() => new Date())
  const { catById, billCatIds } = useCatalog()
  const txs = useMonthTx(month)
  const prevMonth = addMonths(month, -1)
  const prevTxs = useMonthTx(prevMonth)
  const allExpenses = useLiveQuery(() => db.transactions.where('type').equals('expense').toArray(), [], [] as Transaction[])

  const key = monthRange(month).from
  return useMemo(() => {
    const m = new Date(key + 'T00:00:00')
    const { days } = monthRange(m)
    const isCurrent = sameMonth(m, now)
    const elapsed = isCurrent ? now.getDate() : m < now ? days : 0
    const pm = addMonths(m, -1)
    const prevShort = shortMonth(pm)
    const cur = monthStats(txs, days)
    // Compare like with like: in the current month, only the same days of last month.
    const prev = monthStats(prevTxs, monthRange(pm).days, isCurrent ? now.getDate() : 31)
    const prevHadAny = prevTxs.some((t) => t.type === 'expense')
    const comparison = compareSpend(cur.spent, prev.spent, prevHadAny, prevShort)
    const usual = usualDay(allExpenses, billCatIds)
    const highlights = buildHighlights({ cur, prev, month: m, elapsed, isCurrent, prevShort, catById, hide })
    return { cur, comparison, usual, highlights, isCurrent, todayIdx: isCurrent ? now.getDate() - 1 : null, catById }
  }, [key, now, txs, prevTxs, allExpenses, billCatIds, catById, hide])
}

export default function Insights(_props: Props) {
  const [month, setMonth] = useState(() => startOfMonth())
  const { hide } = useSettings()
  const data = useInsights(month, hide)
  const swipeRef = useSwipe<HTMLDivElement>(() => setMonth((m) => addMonths(m, 1)), () => setMonth((m) => addMonths(m, -1)))
  const monthKey = monthRange(month).from
  const empty = data.cur.expenseCount === 0

  return (
    <div ref={swipeRef}>
      <ScreenHeader title="Insights" />
      <MonthSwitcher month={month} onChange={setMonth} />
      <div key={monthKey} className="anim-fade">
        <SummaryCard stats={data.cur} comparison={data.comparison} isCurrent={data.isCurrent} hide={hide} />
        {empty ? (
          <Card>
            <EmptyState emoji="📊" title={data.isCurrent ? 'No spending logged this month yet' : 'No spending logged this month'}
              body={data.isCurrent
                ? 'Tap + below to log a spend. Your daily pattern and category split will show up here.'
                : 'Swipe or use the arrows to look at another month.'} />
          </Card>
        ) : (
          <>
            <Card title="Day by day">
              <DailyBars values={data.cur.daily} month={month} todayIdx={data.todayIdx} usual={data.usual} hide={hide} />
            </Card>
            <CategoryCard byCat={data.cur.byCat} total={data.cur.spent} catById={data.catById} hide={hide} />
            {data.highlights.length > 0 && <HighlightsCard items={data.highlights} />}
          </>
        )}
      </div>
    </div>
  )
}

// ---------- Summary ----------
function SummaryCard({ stats, comparison, isCurrent, hide }: { stats: MonthStats; comparison: Comparison; isCurrent: boolean; hide: boolean }) {
  const net = stats.income - stats.spent
  const netSign = net > 0 ? '+' : net < 0 ? '−' : undefined
  const tone = comparison.kind === 'up' ? 'text-red' : comparison.kind === 'down' ? 'text-grn' : 'text-mut'
  return (
    <Card>
      <p className="text-sm text-mut">Spent</p>
      <CountUpMoney paise={stats.spent} hide={hide} className="block text-[32px] leading-tight font-bold tracking-tight" />
      <p className="mt-1 text-sm">
        <span className={`font-semibold ${tone}`}>{comparison.text}</span>
        {comparison.kind !== 'none' && <span className="text-mut">{isCurrent ? ' at this point' : ' overall'}</span>}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
        <div>
          <dt className="text-xs text-mut">Income</dt>
          <dd><Money paise={stats.income} hide={hide} className="font-semibold" /></dd>
        </div>
        <div>
          <dt className="text-xs text-mut">Net (income − spent)</dt>
          <dd>
            <Money paise={Math.abs(net)} hide={hide} sign={netSign}
              className={`font-semibold ${net > 0 ? 'text-grn' : net < 0 ? 'text-red' : ''}`} />
          </dd>
        </div>
      </dl>
    </Card>
  )
}

// ---------- Categories ----------
interface Row { id: number; cat?: Category; amount: number; pct: number; sliceKey: string }

function CategoryCard({ byCat, total, catById, hide }: { byCat: Map<number, number>; total: number; catById: Map<number, Category>; hide: boolean }) {
  const { byCat: budgets } = useBudgets()
  const [hl, setHl] = useState<string | null>(null)

  const { rows, slices } = useMemo(() => {
    const sorted = [...byCat.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
    const small = sorted.filter(([, v]) => v / total < SMALL_SHARE)
    const group = small.length >= 2
    const rows: Row[] = sorted.map(([id, amount]) => ({
      id, amount, cat: catById.get(id),
      pct: Math.round((amount * 100) / total),
      sliceKey: group && amount / total < SMALL_SHARE ? OTHER_KEY : String(id),
    }))
    const slices: Slice[] = rows.filter((r) => r.sliceKey !== OTHER_KEY)
      .map((r) => ({ key: r.sliceKey, colour: r.cat?.colour ?? OTHER_COLOUR, value: r.amount }))
    if (group) slices.push({ key: OTHER_KEY, colour: OTHER_COLOUR, value: small.reduce((s, [, v]) => s + v, 0) })
    return { rows, slices }
  }, [byCat, total, catById])

  const label = `Spending by category. ${rows.slice(0, 3).map((r) => `${r.cat?.name ?? 'Uncategorised'} ${r.pct}%`).join(', ')}.`

  return (
    <Card title="Where it went">
      <Donut slices={slices} highlight={hl} label={label} centre={
        <div>
          <Money paise={total} hide={hide} className="block text-lg font-bold" />
          <span className="text-xs text-mut">spent</span>
        </div>
      } />
      <ul className="mt-4 space-y-1">
        {rows.map((r) => (
          <li key={r.id}>
            <CategoryRow row={r} budget={budgets.get(r.id)} hide={hide} on={hl === r.sliceKey}
              onClick={() => setHl((h) => (h === r.sliceKey ? null : r.sliceKey))} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

function CategoryRow({ row, budget, hide, on, onClick }: { row: Row; budget?: number; hide: boolean; on: boolean; onClick: () => void }) {
  const name = row.id === UNCATEGORISED ? 'Uncategorised' : row.cat?.name ?? 'Unknown'
  const over = budget != null && row.amount > budget
  const fill = budget ? Math.min(100, (row.amount * 100) / budget) : 0
  return (
    <button onClick={onClick} aria-pressed={on}
      className={`press flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors ${on ? 'bg-card2' : ''}`}>
      <span className="grid h-10 w-10 flex-none place-items-center rounded-xl text-lg" aria-hidden="true"
        style={{ background: (row.cat?.colour ?? OTHER_COLOUR) + '26' }}>{row.cat?.icon ?? '📦'}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <b className="truncate font-semibold">{name}</b>
          <Money paise={row.amount} hide={hide} className="flex-none font-semibold" />
        </span>
        <span className="flex items-center justify-between gap-2 text-xs text-mut">
          <span>{row.pct < 1 ? '<1' : row.pct}% of spending</span>
          {budget != null && (
            <span className={over ? 'font-semibold text-red' : ''}>
              {formatPaise(row.amount, hide)} of {formatPaise(budget, hide)}{over ? ' · over' : ''}
            </span>
          )}
        </span>
        {budget != null && (
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-card2" aria-hidden="true">
            <span className={`block h-full rounded-full ${over ? 'bg-red' : 'bg-acc'}`} style={{ width: `${fill}%` }} />
          </span>
        )}
      </span>
    </button>
  )
}

// ---------- Highlights ----------
function HighlightsCard({ items }: { items: Highlight[] }) {
  return (
    <Card title="Highlights">
      <ul className="space-y-3">
        {items.map((h) => (
          <li key={h.text} className="flex gap-3 text-sm leading-snug">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-card2" aria-hidden="true">{h.emoji}</span>
            <span className="pt-1.5">{h.text}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
