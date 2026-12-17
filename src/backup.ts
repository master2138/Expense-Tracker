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

/** Validate a backup file's shape without touching the database. Throws a friendly Error. */
export function parseBackup(text: string): { file: BackupFile; entries: number } {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error(BAD) }
  if (!raw || typeof raw !== 'object') throw new Error(BAD)
  const f = raw as Partial<BackupFile>
  if (f.app !== 'ledger' || typeof f.version !== 'number' || !f.tables || typeof f.tables !== 'object') throw new Error(BAD)
  if (f.version > db.verno) throw new Error('This backup was made by a newer version of Ledger. Update the app, then try again.')
  const known = new Set(tableNames())
  for (const [name, rows] of Object.entries(f.tables)) {
    if (!known.has(name)) continue
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object')) throw new Error(BAD)
  }
  for (const need of ['accounts', 'categories', 'transactions']) {
    if (!Array.isArray(f.tables[need])) throw new Error(BAD)
  }
  const txs = f.tables.transactions as Record<string, unknown>[]
  if (txs.some((t) => typeof t.amount !== 'number' || !Number.isInteger(t.amount) || typeof t.date !== 'string')) {
    throw new Error('Some entries in this backup are damaged, so nothing was restored.')
  }
  return { file: f as BackupFile, entries: txs.length }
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
