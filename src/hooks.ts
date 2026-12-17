import { useEffect, useMemo, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting, type Account, type Category, type Transaction } from './db'

export type Theme = 'dark' | 'light' | 'system'
export type Tab = 'home' | 'activity' | 'insights' | 'money' | 'settings'
export type MoneyView = 'networth' | 'people' | 'bills'

export const pad = (n: number) => String(n).padStart(2, '0')
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const startOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1)
export const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)
export const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()
export const monthLabel = (d: Date, short = false) =>
  d.toLocaleDateString('en-IN', { month: short ? 'short' : 'long', year: 'numeric' })
export const dayLabel = (iso: string) => {
  const today = isoOf(new Date())
  const y = new Date(); y.setDate(y.getDate() - 1)
  if (iso === today) return 'Today'
  if (iso === isoOf(y)) return 'Yesterday'
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** First and last ISO date of a month, plus its length. */
export function monthRange(month: Date) {
  const y = month.getFullYear(), m = month.getMonth()
  const days = new Date(y, m + 1, 0).getDate()
  return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(days)}`, days }
}

/** App-wide settings, live from IndexedDB. */
export function useSettings() {
  const rows = useLiveQuery(() => db.settings.toArray(), [], [])
  return useMemo(() => {
    const map = new Map(rows.map((r) => [r.key, r.value]))
    return {
      hide: (map.get('hideAmounts') as boolean) ?? false,
      theme: (map.get('theme') as Theme) ?? 'system',
      name: (map.get('name') as string) ?? '',
      installHintOff: (map.get('installHintOff') as boolean) ?? false,
      hideInstallHint: () => setSetting('installHintOff', true),
      setName: (v: string) => setSetting('name', v.trim().slice(0, 40)),
      setHide: (v: boolean) => setSetting('hideAmounts', v),
      setTheme: (v: Theme) => setSetting('theme', v),
    }
  }, [rows])
}

/** Categories and accounts with lookup maps. */
export function useCatalog() {
  const categories = useLiveQuery(() => db.categories.toArray(), [], [] as Category[])
  const accounts = useLiveQuery(() => db.accounts.orderBy('order').toArray(), [], [] as Account[])
  return useMemo(() => ({
    categories,
    accounts,
    catById: new Map(categories.map((c) => [c.id!, c])),
    accById: new Map(accounts.map((a) => [a.id!, a])),
    billCatIds: new Set(categories.filter((c) => c.isBill).map((c) => c.id!)),
  }), [categories, accounts])
}

/** All transactions dated inside the given month. */
export function useMonthTx(month: Date): Transaction[] {
  const { from, to } = monthRange(month)
  return useLiveQuery(() => db.transactions.where('date').between(from, to, true, true).toArray(), [from, to], [] as Transaction[])
}

/** Budgets: one row with no categoryId is the overall monthly budget. Amounts in paise. */
export function useBudgets() {
  const rows = useLiveQuery(() => db.budgets.toArray(), [], [])
  return useMemo(() => {
    const total = rows.find((b) => b.categoryId == null)?.limit ?? null
    const byCat = new Map<number, number>()
    for (const b of rows) if (b.categoryId != null) byCat.set(b.categoryId, b.limit)
    return { total, byCat }
  }, [rows])
}

/** Set (limit > 0) or clear (null) the overall budget or a category budget. */
export async function setBudget(categoryId: number | undefined, limit: number | null) {
  const existing = (await db.budgets.toArray()).filter((b) => (b.categoryId ?? null) === (categoryId ?? null))
  await db.budgets.bulkDelete(existing.map((b) => b.id!))
  if (limit && limit > 0) await db.budgets.add({ categoryId, period: 'month', limit })
}

/** Horizontal swipe on an element: calls onLeft/onRight. Ignores mostly-vertical drags. */
export function useSwipe<T extends HTMLElement>(onLeft: () => void, onRight: () => void) {
  const ref = useRef<T>(null)
  const cb = useRef({ onLeft, onRight })
  cb.current = { onLeft, onRight }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let x0 = 0, y0 = 0, active = false
    const start = (e: TouchEvent) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; active = true }
    const end = (e: TouchEvent) => {
      if (!active) return
      active = false
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? cb.current.onLeft : cb.current.onRight)()
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchend', end, { passive: true })
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchend', end) }
  }, [])
  return ref
}

/** Light haptic tap where supported (Android Chrome); a no-op elsewhere. */
export const haptic = (ms = 8) => { try { navigator.vibrate?.(ms) } catch { /* ignore */ } }
