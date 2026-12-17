import type { Account, AccountType } from '../../db'

export const TYPE_META: Record<AccountType, { icon: string; label: string; debt: boolean }> = {
  cash: { icon: '💵', label: 'Cash', debt: false },
  bank: { icon: '🏦', label: 'Bank account', debt: false },
  savings: { icon: '🐷', label: 'Savings', debt: false },
  investment: { icon: '📈', label: 'Investment', debt: false },
  credit: { icon: '💳', label: 'Credit card', debt: true },
  loan: { icon: '🧾', label: 'Loan', debt: true },
}

export const isDebt = (a: Account) => TYPE_META[a.type]?.debt ?? false

export const inputCls = 'h-11 w-full rounded-xl border border-line bg-card2 px-3 text-tx outline-none placeholder:text-mut focus:border-acc'

/** "17 Nov" (adds the year when it isn't this year). */
export function shortDate(iso: string) {
  const d = new Date(iso + 'T00:00:00')
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}
