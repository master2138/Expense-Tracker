// Pure money maths for Phase 3: balances, people, bills and net worth.
// No Dexie or React here, so it can be unit-tested with plain Node.
import type { Account, Bill, Transaction } from './db'

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`

// ---------- Accounts ----------

/** How much a transaction changes one account's balance (paise, signed). */
export function accountDelta(t: Transaction, accountId: number): number {
  let d = 0
  if (t.accountId === accountId) {
    switch (t.type) {
      case 'expense': case 'lend': d -= t.amount; break
      case 'income': case 'borrow': d += t.amount; break
      case 'transfer': d -= t.amount; break
      case 'repay': if (!t.forgiven) d += t.direction === 'out' ? -t.amount : t.amount; break
    }
  }
  if (t.type === 'transfer' && t.toAccountId === accountId) d += t.amount
  return d
}

/** Balance per account id: openingBalance + every transaction dated on or before `asOf` (default: all). */
export function accountBalances(accounts: Account[], txs: Transaction[], asOf?: string): Map<number, number> {
  const bal = new Map<number, number>(accounts.map((a) => [a.id!, a.openingBalance]))
  for (const t of txs) {
    if (asOf && t.date > asOf) continue
    for (const id of [t.accountId, t.toAccountId]) {
      if (id != null && bal.has(id)) bal.set(id, bal.get(id)! + accountDelta(t, id))
    }
  }
  return bal
}

// ---------- People (lent & borrowed) ----------

/**
 * How much a transaction changes what a person owes me (paise, signed).
 * Positive balance = they owe me. Negative = I owe them.
 */
export function personDelta(t: Transaction): number {
  switch (t.type) {
    case 'lend': return t.amount
    case 'borrow': return -t.amount
    case 'repay': return t.direction === 'out' ? t.amount : -t.amount
    default: return 0
  }
}

export function personBalances(txs: Transaction[], asOf?: string): Map<number, number> {
  const bal = new Map<number, number>()
  for (const t of txs) {
    if (t.personId == null || (asOf && t.date > asOf)) continue
    const d = personDelta(t)
    if (d) bal.set(t.personId, (bal.get(t.personId) ?? 0) + d)
  }
  return bal
}

/**
 * The repayment that settles a person's balance completely.
 * Balance > 0 (they owe me) → direction 'in'; balance < 0 (I owe them) → 'out'.
 */
export function settleDirection(balance: number): 'in' | 'out' {
  return balance > 0 ? 'in' : 'out'
}

// ---------- Net worth ----------

/** Net worth on a date: included accounts (credit cards and loans are usually negative) + net money with people. */
export function netWorthAt(accounts: Account[], txs: Transaction[], asOf?: string) {
  const included = accounts.filter((a) => a.includeInNetWorth)
  const bal = accountBalances(included, txs, asOf)
  let accountsTotal = 0
  for (const v of bal.values()) accountsTotal += v
  let people = 0
  for (const v of personBalances(txs, asOf).values()) people += v
  return { total: accountsTotal + people, accounts: accountsTotal, people, byAccount: bal }
}

/** Net worth at the end of each day from `from` to `to` (inclusive, ISO dates), in one pass. */
export function netWorthSeries(accounts: Account[], txs: Transaction[], from: string, to: string): { date: string; total: number }[] {
  const ids = new Set(accounts.filter((a) => a.includeInNetWorth).map((a) => a.id!))
  let total = accounts.filter((a) => a.includeInNetWorth).reduce((s, a) => s + a.openingBalance, 0)
  const byDate = new Map<string, number>()
  const add = (date: string, d: number) => byDate.set(date, (byDate.get(date) ?? 0) + d)
  for (const t of txs) {
    let d = personDelta(t)
    for (const id of new Set([t.accountId, t.toAccountId])) if (id != null && ids.has(id)) d += accountDelta(t, id)
    if (!d) continue
    if (t.date < from) total += d
    else if (t.date <= to) add(t.date, d)
  }
  const out: { date: string; total: number }[] = []
  const cur = new Date(from + 'T00:00:00'), end = new Date(to + 'T00:00:00')
  while (cur <= end) {
    const k = iso(cur.getFullYear(), cur.getMonth(), cur.getDate())
    total += byDate.get(k) ?? 0
    out.push({ date: k, total })
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

// ---------- Bills & EMIs ----------

/** The bill's due date in a given month (day clamped to the month's length, e.g. 31 → 28 Feb). */
export function dueDateIn(bill: Bill, year: number, month0: number): string {
  const last = new Date(year, month0 + 1, 0).getDate()
  return iso(year, month0, Math.min(Math.max(1, bill.dueDay), last))
}

/** Has this bill been marked paid (a transaction with its billId) in the given month? */
export function isPaidIn(bill: Bill, txs: Transaction[], year: number, month0: number): boolean {
  const prefix = `${year}-${pad(month0 + 1)}`
  return txs.some((t) => t.billId === bill.id && t.date.startsWith(prefix))
}

export interface DueItem { bill: Bill; due: string; daysLeft: number; paid: boolean; overdue: boolean }

/**
 * Bills due from `today` up to `days` ahead, plus unpaid ones already overdue this month.
 * Ended (past endDate) and archived bills are skipped. Sorted: overdue first, then by date.
 */
export function upcomingBills(bills: Bill[], txs: Transaction[], today: string, days = 10): DueItem[] {
  const t0 = new Date(today + 'T00:00:00')
  const out: DueItem[] = []
  for (const bill of bills) {
    if (bill.archived) continue
    for (const offset of [0, 1]) { // this month and next
      const y = t0.getFullYear(), m = t0.getMonth() + offset
      const due = dueDateIn(bill, new Date(y, m, 1).getFullYear(), new Date(y, m, 1).getMonth())
      if (bill.endDate && due > bill.endDate) continue
      const daysLeft = Math.round((new Date(due + 'T00:00:00').getTime() - t0.getTime()) / 86400000)
      const dm = new Date(due + 'T00:00:00')
      const paid = isPaidIn(bill, txs, dm.getFullYear(), dm.getMonth())
      const overdue = daysLeft < 0 && !paid && offset === 0
      if (overdue || (daysLeft >= 0 && daysLeft <= days)) out.push({ bill, due, daysLeft, paid, overdue })
    }
  }
  return out.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.due.localeCompare(b.due))
}

/**
 * Bills with autoLog that are due on or before today this month, have a fixed amount, aren't paid yet
 * and haven't ended. The caller logs an expense for each (once).
 */
export function billsToAutoLog(bills: Bill[], txs: Transaction[], today: string): { bill: Bill; due: string }[] {
  const t0 = new Date(today + 'T00:00:00')
  const y = t0.getFullYear(), m = t0.getMonth()
  return bills
    .filter((b) => b.autoLog && !b.archived && b.amount > 0)
    .map((bill) => ({ bill, due: dueDateIn(bill, y, m) }))
    .filter(({ bill, due }) => due <= today && !(bill.endDate && due > bill.endDate) && !isPaidIn(bill, txs, y, m))
}
