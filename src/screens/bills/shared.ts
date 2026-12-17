// Shared helpers for the Bills screen and the Home "Coming up" card.
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db, type Bill, type BillKind, type Category, type Transaction } from '../../db'
import { dueDateIn, isPaidIn, type DueItem } from '../../ledger'

export const KIND_ICON: Record<BillKind, string> = { bill: '💡', emi: '🏦', card: '💳', subscription: '🔁' }
export const KIND_OPTIONS: { value: BillKind; label: string }[] = [
  { value: 'bill', label: 'Bill' },
  { value: 'emi', label: 'EMI' },
  { value: 'card', label: 'Card' },
  { value: 'subscription', label: 'Subscription' },
]

const parse = (iso: string) => new Date(iso + 'T00:00:00')
/** "5 Dec" */
export const shortDate = (iso: string) => parse(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
/** "Mar 2027" */
export const monthYear = (iso: string) => parse(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${s}`
}

/** "Overdue · 5 Dec", "Due today", "Due tomorrow", "In 4 days · 21 Dec" */
export function dueText(item: DueItem): string {
  if (item.overdue) return `Overdue · ${shortDate(item.due)}`
  if (item.daysLeft === 0) return 'Due today'
  if (item.daysLeft === 1) return 'Due tomorrow'
  return `In ${item.daysLeft} days · ${shortDate(item.due)}`
}

/** 12345 paise → "123.45"; 50000 → "500" (integer maths, no floats). */
export function paiseToInput(p: number): string {
  if (!p) return ''
  const r = Math.floor(p / 100), d = p % 100
  return d ? `${r}.${String(d).padStart(2, '0')}` : String(r)
}

/** Remaining due dates for a bill with an end date, counting from today (this month counts only if unpaid). */
export function paymentsLeft(bill: Bill, txs: Transaction[], today: string): number {
  if (!bill.endDate) return 0
  const t0 = parse(today)
  let n = 0
  for (let i = 0; i < 600; i++) {
    const first = new Date(t0.getFullYear(), t0.getMonth() + i, 1)
    const due = dueDateIn(bill, first.getFullYear(), first.getMonth())
    if (due > bill.endDate) break
    if (i === 0 && isPaidIn(bill, txs, first.getFullYear(), first.getMonth())) continue
    n++
  }
  return n
}

/** Live bills and every transaction linked to a bill. undefined while loading. */
export function useBillData() {
  const bills = useLiveQuery(() => db.bills.toArray(), [])
  const billTx = useLiveQuery(() => db.transactions.where('billId').above(0).toArray(), [])
  return useMemo(() => ({ bills, billTx: billTx ?? [] }), [bills, billTx])
}

/** The default "Bills" expense category. */
export const billsCategoryId = (categories: Category[]) =>
  categories.find((c) => c.kind === 'expense' && c.name === 'Bills')?.id ?? categories.find((c) => c.kind === 'expense' && c.isBill)?.id

/** Record a bill as paid: an expense linked to the bill. Never moves real money. */
export async function logBillPaid(bill: Bill, opts: { amount: number; date: string; accountId: number; fallbackCat?: number }) {
  const now = Date.now()
  await db.transactions.add({
    type: 'expense', amount: opts.amount, accountId: opts.accountId, categoryId: bill.categoryId ?? opts.fallbackCat,
    payee: bill.name, date: opts.date, source: 'template', billId: bill.id, isOneOff: false, createdAt: now, updatedAt: now,
  })
}
