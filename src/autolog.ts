import { db } from './db'
import { todayISO } from './money'
import { billsToAutoLog } from './ledger'

/** On start-up, log this month's auto-log bills that are due and not yet recorded. Safe to call repeatedly. */
export async function autoLogBills(): Promise<number> {
  const today = todayISO()
  const [bills, billTx, cats] = await Promise.all([
    db.bills.toArray(),
    db.transactions.where('billId').above(0).toArray(),
    db.categories.toArray(),
  ])
  const due = billsToAutoLog(bills, billTx, today)
  if (!due.length) return 0
  const fallbackCat = cats.find((c) => c.name === 'Bills')?.id
  const now = Date.now()
  await db.transaction('rw', db.transactions, async () => {
    // Re-check inside the transaction so two open tabs can't double-log.
    const fresh = await db.transactions.where('billId').above(0).toArray()
    for (const { bill, due: date } of billsToAutoLog(due.map((d) => d.bill), fresh, today)) {
      await db.transactions.add({
        type: 'expense', amount: bill.amount, accountId: bill.accountId, categoryId: bill.categoryId ?? fallbackCat,
        payee: bill.name, note: 'Logged automatically on the due day', date, source: 'template', billId: bill.id,
        isOneOff: false, createdAt: now, updatedAt: now,
      })
    }
  })
  return due.length
}
