import Dexie, { type EntityTable } from 'dexie'

// All money is stored as integer paise (₹1 = 100) to avoid rounding errors.

export type AccountType = 'cash' | 'bank' | 'savings' | 'investment' | 'credit' | 'loan'
export interface Account {
  id?: number
  name: string
  type: AccountType
  openingBalance: number // paise
  currency: string
  includeInNetWorth: boolean
  order: number
  archived: boolean
}

export type TxType = 'expense' | 'income' | 'transfer' | 'lend' | 'borrow' | 'repay'
export interface Transaction {
  id?: number
  type: TxType
  amount: number // paise, always positive
  accountId: number
  toAccountId?: number
  categoryId?: number
  payee?: string
  note?: string
  date: string // YYYY-MM-DD
  source: 'manual' | 'template' | 'import'
  personId?: number
  billId?: number
  /** For 'repay': 'in' = the person paid me back, 'out' = I paid the person back. */
  direction?: 'in' | 'out'
  /** For 'repay': written off. Settles the person's balance but moves no money. */
  forgiven?: boolean
  isOneOff: boolean
  createdAt: number
  updatedAt: number
}

export interface Category {
  id?: number
  name: string
  icon: string
  colour: string
  kind: 'expense' | 'income'
  parentId?: number
  isSystem: boolean
  isBill?: boolean // excluded from "usual day"
}

export interface Payee { name: string; categoryId: number; lastUsed: number }
export interface Template { id?: number; name: string; amount: number; categoryId: number; accountId: number }
export interface Person { id?: number; name: string; note?: string }
export type BillKind = 'bill' | 'emi' | 'card' | 'subscription'
export interface Bill {
  id?: number
  name: string
  kind?: BillKind
  accountId: number // pay-from account
  categoryId?: number // category used when it is marked paid (defaults to "Bills")
  dueDay: number // 1–31; clamped to the month's last day
  amount: number // paise; 0 = varies (asked when marking paid)
  endDate?: string // YYYY-MM-DD; last due date for EMIs
  autoLog: boolean // log it automatically on the due day
  archived?: boolean
}
export interface Budget { id?: number; categoryId?: number; period: 'month'; limit: number }
export interface NetWorthSnapshot { date: string; total: number; breakdown: Record<string, number> }
export interface Setting { key: string; value: unknown }

export const db = new Dexie('ledger') as Dexie & {
  accounts: EntityTable<Account, 'id'>
  transactions: EntityTable<Transaction, 'id'>
  categories: EntityTable<Category, 'id'>
  payees: EntityTable<Payee, 'name'>
  templates: EntityTable<Template, 'id'>
  people: EntityTable<Person, 'id'>
  bills: EntityTable<Bill, 'id'>
  budgets: EntityTable<Budget, 'id'>
  netWorthSnapshots: EntityTable<NetWorthSnapshot, 'date'>
  settings: EntityTable<Setting, 'key'>
}

db.version(1).stores({
  accounts: '++id, type, order, archived',
  transactions: '++id, date, type, accountId, categoryId, personId, billId, [type+date]',
  categories: '++id, kind, name',
  payees: 'name, lastUsed',
  templates: '++id',
  people: '++id, name',
  bills: '++id, dueDay',
  budgets: '++id, categoryId',
  netWorthSnapshots: 'date',
  settings: 'key',
})

const cat = (name: string, icon: string, colour: string, kind: Category['kind'] = 'expense', isBill = false): Omit<Category, 'id'> =>
  ({ name, icon, colour, kind, isSystem: true, isBill })

const DEFAULT_CATEGORIES = [
  cat('Food', '🍔', '#ff8a65'), cat('Groceries', '🛒', '#81c784'), cat('Travel', '🚗', '#64b5f6'),
  cat('Fuel', '⛽', '#ffb74d'), cat('Shopping', '🛍️', '#ba68c8'), cat('Recharge', '📱', '#4dd0e1'),
  cat('Health', '💊', '#e57373'), cat('Entertainment', '🎬', '#f06292'), cat('Education', '📚', '#9575cd'),
  cat('Rent', '🏠', '#a1887f', 'expense', true), cat('Bills', '💡', '#fff176', 'expense', true),
  cat('Other', '📦', '#90a4ae'),
  cat('Salary', '💰', '#3ecf8e', 'income'), cat('Other income', '➕', '#3ecf8e', 'income'),
]

db.on('populate', async () => {
  await db.accounts.bulkAdd([
    { name: 'Cash', type: 'cash', openingBalance: 0, currency: 'INR', includeInNetWorth: true, order: 0, archived: false },
    { name: 'Bank', type: 'bank', openingBalance: 0, currency: 'INR', includeInNetWorth: true, order: 1, archived: false },
  ])
  await db.categories.bulkAdd(DEFAULT_CATEGORIES)
})

/** Ask the browser not to evict our data. Call once on start. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return (row?.value as T) ?? fallback
}
export const setSetting = (key: string, value: unknown) => db.settings.put({ key, value })
