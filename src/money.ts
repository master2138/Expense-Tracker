/** Parse a typed rupee string ("120.5") into integer paise without float math. */
export function toPaise(input: string): number | null {
  const s = input.trim()
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null
  const [r, p = ''] = s.split('.')
  return Number(r) * 100 + Number(p.padEnd(2, '0'))
}

const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₹1,250 for whole rupees, ₹1,064.50 when there are paise. */
export function formatPaise(paise: number, hide = false): string {
  if (hide) return '₹ ••••'
  const p = Math.round(paise)
  return (p % 100 === 0 ? inrWhole : inrPaise).format(p / 100)
}

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
