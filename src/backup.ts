import { db } from './db'
import { todayISO } from './money'

/** Name of every table we back up, taken from the live schema. */
const tableNames = () => db.tables.map((t) => t.name)

// ---------- CSV ----------

/** Paise to a plain decimal string without float math: 12050 -> "120.50". */
export function paiseToDecimal(p: number): string {
  const neg = p < 0
  const a = Math.abs(Math.trunc(p))
  return `${neg ? '-' : ''}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`
}

/** RFC 4180 cell with protection against spreadsheet formula injection. */
function cell(value: string, numeric = false): string {
  let v = value
  if (!numeric && /^[=+\-@\t\r]/.test(v)) v = "'" + v
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export async function exportCsv(): Promise<string> {
  const [txs, cats, accs] = await Promise.all([db.transactions.toArray(), db.categories.toArray(), db.accounts.toArray()])
  const catName = new Map(cats.map((c) => [c.id!, c.name]))
  const accName = new Map(accs.map((a) => [a.id!, a.name]))
  txs.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  const rows: string[] = [['Date', 'Type', 'Amount (₹)', 'Category', 'Account', 'Payee', 'Note', 'One-off'].join(',')]
  for (const t of txs) {
    const from = accName.get(t.accountId) ?? ''
    const account = t.toAccountId != null ? `${from} → ${accName.get(t.toAccountId) ?? ''}` : from
    rows.push([
      cell(t.date),
      cell(t.type),
      cell(paiseToDecimal(t.amount), true),
      cell(t.categoryId != null ? catName.get(t.categoryId) ?? '' : ''),
      cell(account),
      cell(t.payee ?? ''),
      cell(t.note ?? ''),
      cell(t.isOneOff ? 'yes' : 'no'),
    ].join(','))
  }
  return rows.join('\r\n') + '\r\n'
}

// ---------- JSON backup ----------

export interface BackupFile {
  app: 'ledger'
  version: number
  exportedAt: string
  tables: Record<string, unknown[]>
}

export async function exportJson(): Promise<string> {
  const tables: Record<string, unknown[]> = {}
  await db.transaction('r', db.tables, async () => {
    for (const t of db.tables) tables[t.name] = await t.toArray()
  })
  const file: BackupFile = { app: 'ledger', version: db.verno, exportedAt: new Date().toISOString(), tables }
  return JSON.stringify(file)
}

const BAD = "This file doesn't look like a Ledger backup. Pick a file named like ledger-backup-YYYY-MM-DD.json."
const DAMAGED = 'Some records in this backup are damaged, so nothing was restored.'

/** Largest backup we will read: far above any real ledger, small enough to keep the tab responsive. */
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024

type Row = Record<string, unknown>
type Check = (v: unknown) => boolean

const str: Check = (v) => typeof v === 'string' && v.length <= 20000
const bool: Check = (v) => typeof v === 'boolean'
const id: Check = (v) => Number.isSafeInteger(v) && (v as number) > 0
const int: Check = (v) => Number.isSafeInteger(v)
const paise: Check = (v) => Number.isSafeInteger(v) && (v as number) >= 0
const isoDate: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const oneOf = (...xs: string[]): Check => (v) => typeof v === 'string' && xs.includes(v)
const opt = (c: Check): Check => (v) => v === undefined || v === null || c(v)
const range = (lo: number, hi: number): Check => (v) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi

/** What every stored record must look like. Unknown extra fields are dropped on restore. */
const SCHEMA: Record<string, Record<string, Check>> = {
  accounts: { id, name: str, type: oneOf('cash', 'bank', 'savings', 'investment', 'credit', 'loan'), openingBalance: int, currency: opt(str), includeInNetWorth: opt(bool), order: opt(int), archived: opt(bool) },
  transactions: {
    id, type: oneOf('expense', 'income', 'transfer', 'lend', 'borrow', 'repay'), amount: paise, accountId: id,
    toAccountId: opt(id), categoryId: opt(id), payee: opt(str), note: opt(str), date: isoDate,
    source: opt(oneOf('manual', 'template', 'import')), personId: opt(id), billId: opt(id),
    direction: opt(oneOf('in', 'out')), forgiven: opt(bool), isOneOff: opt(bool), createdAt: opt(int), updatedAt: opt(int),
  },
  categories: { id, name: str, icon: opt(str), colour: opt(str), kind: oneOf('expense', 'income'), parentId: opt(id), isSystem: opt(bool), isBill: opt(bool) },
  payees: { name: str, categoryId: id, lastUsed: opt(int) },
  templates: { id, name: str, amount: paise, categoryId: id, accountId: id },
  people: { id, name: str, note: opt(str) },
  bills: { id, name: str, kind: opt(oneOf('bill', 'emi', 'card', 'subscription')), accountId: id, categoryId: opt(id), dueDay: range(1, 31), amount: paise, endDate: opt(isoDate), autoLog: opt(bool), archived: opt(bool) },
  budgets: { id, categoryId: opt(id), period: opt(oneOf('month')), limit: paise },
  netWorthSnapshots: { date: isoDate, total: int, breakdown: opt((v) => !!v && typeof v === 'object' && !Array.isArray(v)) },
  settings: { key: str, value: (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v) },
}

/** Keep only the known, well-typed fields of a record, or return null if a field is wrong. */
function cleanRow(table: string, r: unknown): Row | null {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null
  const shape = SCHEMA[table]
  if (!shape) return null
  const out: Row = {}
  for (const [k, check] of Object.entries(shape)) {
    const v = (r as Row)[k]
    if (!check(v)) return null
    if (v !== undefined && v !== null) out[k] = v
  }
  return out
}

/** Validate and clean a backup without touching the database. Throws a friendly Error. */
export function parseBackup(text: string): { file: BackupFile; entries: number } {
  if (text.length > MAX_BACKUP_BYTES) throw new Error('This file is too large to be a Ledger backup.')
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error(BAD) }
  if (!raw || typeof raw !== 'object') throw new Error(BAD)
  const f = raw as Partial<BackupFile>
  if (f.app !== 'ledger' || typeof f.version !== 'number' || !f.tables || typeof f.tables !== 'object' || Array.isArray(f.tables)) throw new Error(BAD)
  if (f.version > db.verno) throw new Error('This backup was made by a newer version of Ledger. Update the app, then try again.')
  for (const need of ['accounts', 'categories', 'transactions']) {
    if (!Array.isArray(f.tables[need])) throw new Error(BAD)
  }
  const tables: Record<string, Row[]> = {}
  for (const name of tableNames()) {
    const rows = f.tables[name]
    if (rows === undefined) continue
    if (!Array.isArray(rows)) throw new Error(BAD)
    const clean = rows.map((r) => cleanRow(name, r))
    if (clean.some((r) => r === null)) throw new Error(DAMAGED)
    tables[name] = clean as Row[]
  }
  const file: BackupFile = { app: 'ledger', version: f.version, exportedAt: typeof f.exportedAt === 'string' ? f.exportedAt : '', tables }
  return { file, entries: tables.transactions.length }
}

/** Replace every table with the backup's contents. Returns the number of entries restored. */
export async function importJson(text: string): Promise<number> {
  const { file, entries } = parseBackup(text)
  try {
    await db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) {
        await t.clear()
        const rows = file.tables[t.name]
        if (Array.isArray(rows) && rows.length) await t.bulkPut(rows)
      }
    })
  } catch {
    throw new Error('Restore failed and your data was left as it was. The backup may be damaged.')
  }
  return entries
}

// ---------- Download ----------

export function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([mime.startsWith('text/csv') ? '\uFEFF' + text : text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const csvFilename = () => `ledger-${todayISO()}.csv`
export const backupFilename = () => `ledger-backup-${todayISO()}.json`
