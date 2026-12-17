import type { Category, Transaction } from '../db'
import { formatPaise } from '../money'

/** Key used for expenses with no (or an unknown) category. */
export const UNCATEGORISED = -1

export interface MonthStats {
  spent: number // paise
  income: number // paise
  /** Expense paise per day of month; index 0 = day 1. */
  daily: number[]
  /** Expense paise per category id (UNCATEGORISED for none). */
  byCat: Map<number, number>
  biggest: Transaction | null
  expenseCount: number
}

const dayOf = (iso: string) => Number(iso.slice(8, 10))

/** Totals for one month. `cutoffDay` limits to days 1..cutoffDay (inclusive). */
export function monthStats(txs: Transaction[], days: number, cutoffDay = 31): MonthStats {
  const daily = new Array<number>(days).fill(0)
  const byCat = new Map<number, number>()
  let spent = 0, income = 0, expenseCount = 0
  let biggest: Transaction | null = null
  for (const t of txs) {
    const d = dayOf(t.date)
    if (d > cutoffDay) continue
    if (t.type === 'income') income += t.amount
    if (t.type !== 'expense') continue
    spent += t.amount
    expenseCount++
    if (d >= 1 && d <= days) daily[d - 1] += t.amount
    const c = t.categoryId ?? UNCATEGORISED
    byCat.set(c, (byCat.get(c) ?? 0) + t.amount)
    if (!biggest || t.amount > biggest.amount) biggest = t
  }
  return { spent, income, daily, byCat, biggest, expenseCount }
}

export interface Comparison { kind: 'none' | 'up' | 'down' | 'same'; text: string }

/** "↑ 12% vs Nov" style comparison of spend against the previous month. */
export function compareSpend(cur: number, prev: number, prevHadAny: boolean, prevShort: string): Comparison {
  if (prev <= 0) {
    return { kind: 'none', text: prevHadAny ? `Nothing spent by now in ${prevShort}` : `No data for ${prevShort}` }
  }
  const pct = Math.round(((cur - prev) * 100) / prev)
  if (pct === 0) return { kind: 'same', text: `Same as ${prevShort}` }
  return pct > 0
    ? { kind: 'up', text: `↑ ${pct}% vs ${prevShort}` }
    : { kind: 'down', text: `↓ ${Math.abs(pct)}% vs ${prevShort}` }
}

export interface Highlight { emoji: string; text: string }

const WEEKDAYS_PLURAL = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']

interface HighlightInput {
  cur: MonthStats
  prev: MonthStats
  month: Date
  /** Days of the month that have already happened (0 for a future month). */
  elapsed: number
  isCurrent: boolean
  prevShort: string
  catById: Map<number, Category>
  hide: boolean
}

/** 0–4 plain-language observations; only those backed by data. */
export function buildHighlights({ cur, prev, month, elapsed, isCurrent, prevShort, catById, hide }: HighlightInput): Highlight[] {
  const out: Highlight[] = []
  const fmt = (p: number) => formatPaise(p, hide)
  const y = month.getFullYear(), m = month.getMonth()

  // Biggest single spend
  const b = cur.biggest
  if (b) {
    const who = b.payee || b.note || catById.get(b.categoryId ?? UNCATEGORISED)?.name || 'one entry'
    const when = new Date(b.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    out.push({ emoji: '🏷️', text: `Biggest single spend: ${fmt(b.amount)} on ${who}, ${when}.` })
  }

  // Busiest weekday (needs spending on at least 3 different days to mean anything)
  const spendDays = cur.daily.filter((v) => v > 0).length
  if (spendDays >= 3) {
    const byWd = new Array<number>(7).fill(0)
    cur.daily.forEach((v, i) => { byWd[new Date(y, m, i + 1).getDay()] += v })
    let wd = 0
    for (let i = 1; i < 7; i++) if (byWd[i] > byWd[wd]) wd = i
    out.push({ emoji: '📅', text: `${WEEKDAYS_PLURAL[wd]} cost you the most: ${fmt(byWd[wd])} in total.` })
  }

  // Category that grew most vs last month
  if (prev.spent > 0) {
    let bestId: number | null = null, bestDelta = 0
    for (const [id, v] of cur.byCat) {
      const d = v - (prev.byCat.get(id) ?? 0)
      if (d > bestDelta) { bestDelta = d; bestId = id }
    }
    if (bestId != null) {
      const name = catById.get(bestId)?.name ?? 'Uncategorised'
      const span = isCurrent ? `the same point in ${prevShort}` : prevShort
      out.push({ emoji: '📈', text: `${name} grew the most: up ${fmt(bestDelta)} on ${span}.` })
    }
  }

  // No-spend days so far
  if (elapsed > 0) {
    const none = cur.daily.slice(0, elapsed).filter((v) => v === 0).length
    const so = isCurrent ? ' so far' : ''
    out.push({
      emoji: '🌿',
      text: none === 0
        ? `You spent something every day${so}.`
        : `${none} no-spend ${none === 1 ? 'day' : 'days'}${so} out of ${elapsed}.`,
    })
  }
  return out
}
