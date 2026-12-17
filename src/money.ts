/** Parse a typed rupee string ("120.5") into integer paise without float math. */
export function toPaise(input: string): number | null {
  const s = input.trim()
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null
  const [r, p = ''] = s.split('.')
  return Number(r) * 100 + Number(p.padEnd(2, '0'))
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 })

export function formatPaise(paise: number, hide = false): string {
  if (hide) return '₹ ••••'
  return inr.format(paise / 100)
}

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
