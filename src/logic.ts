import { db, type Category, type Transaction } from './db'

// --- Auto-category: payee memory first, then keyword rules ---------------

const KEYWORD_RULES: [RegExp, string][] = [
  [/swiggy|zomato|restaurant|cafe|chai|lunch|dinner|pizza|domino/i, 'Food'],
  [/blinkit|zepto|bigbasket|dmart|instamart|kirana|grocer|milk|vegetable/i, 'Groceries'],
  [/uber|ola|rapido|metro|irctc|train|bus|auto|cab|flight|indigo/i, 'Travel'],
  [/petrol|diesel|fuel|hpcl|bpcl|indian oil|cng/i, 'Fuel'],
  [/jio|airtel|vi |vodafone|recharge|dth|broadband/i, 'Recharge'],
  [/amazon|flipkart|myntra|ajio|meesho|nykaa/i, 'Shopping'],
  [/pharma|medic|apollo|doctor|hospital|clinic|1mg|lab/i, 'Health'],
  [/netflix|hotstar|prime video|spotify|bookmyshow|movie|pvr|inox/i, 'Entertainment'],
  [/rent/i, 'Rent'],
  [/electric|msedcl|adani elec|tata power|bill|gas|water|maintenance/i, 'Bills'],
]

export async function guessCategory(text: string, categories: Category[]): Promise<number | undefined> {
  const key = text.trim().toLowerCase()
  if (!key) return undefined
  const remembered = await db.payees.get(key)
  if (remembered) return remembered.categoryId
  for (const [re, name] of KEYWORD_RULES) {
    if (re.test(key)) return categories.find((c) => c.name === name)?.id
  }
  return undefined
}

export async function rememberPayee(text: string, categoryId: number) {
  const name = text.trim().toLowerCase()
  if (name) await db.payees.put({ name, categoryId, lastUsed: Date.now() })
}

// --- "A usual day": median daily spend over the last 30 days with spending,
// excluding bill categories and one-offs ---------------------------------

export function usualDay(txs: Transaction[], billCategoryIds: Set<number>): number | null {
  const byDay = new Map<string, number>()
  for (const t of txs) {
    if (t.type !== 'expense' || t.isOneOff) continue
    if (t.categoryId != null && billCategoryIds.has(t.categoryId)) continue
    byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount)
  }
  const days = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 30).map(([, v]) => v)
  if (days.length < 3) return null // not enough data to be meaningful
  days.sort((a, b) => a - b)
  const mid = Math.floor(days.length / 2)
  return days.length % 2 ? days[mid] : Math.round((days[mid - 1] + days[mid]) / 2)
}
