// Pure helpers shared by the People screen and its sheets.
import { db, type Person, type Transaction } from '../../db'
import { formatPaise } from '../../money'

/** "Asha Rao" → "AR", "ravi" → "RA". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/** Stable hue from the name. Mid-dark fill + white text reads well on both themes. */
export function hueOf(name: string): number {
  let h = 0
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % 360
}

/** Plain-words balance: "owes you ₹500" / "you owe ₹300" / "settled up". */
export function balanceWords(balance: number, hide: boolean): { text: string; tone: string } {
  if (balance > 0) return { text: `owes you ${formatPaise(balance, hide)}`, tone: 'text-grn' }
  if (balance < 0) return { text: `you owe ${formatPaise(-balance, hide)}`, tone: 'text-amb' }
  return { text: 'settled up', tone: 'text-mut' }
}

export const normName = (s: string) => s.trim().replace(/\s+/g, ' ')
export const nameTaken = (people: Person[], name: string, exceptId?: number) =>
  people.some((p) => p.id !== exceptId && p.name.toLowerCase() === normName(name).toLowerCase())

export const inputCls = 'h-11 w-full rounded-xl border border-line bg-card2 px-3 text-tx outline-none placeholder:text-mut focus:border-acc'

export type PersonEntry = Pick<Transaction, 'type' | 'amount' | 'accountId' | 'date'> &
  Partial<Pick<Transaction, 'direction' | 'forgiven' | 'note'>>

/** Adds a lend / borrow / repay entry for a person (payee = their name, so lists and search read well). */
export function addPersonEntry(person: Person, e: PersonEntry) {
  const now = Date.now()
  return db.transactions.add({
    ...e,
    note: e.note?.trim() || undefined,
    personId: person.id!,
    payee: person.name,
    source: 'manual',
    isOneOff: false,
    createdAt: now,
    updatedAt: now,
  })
}
