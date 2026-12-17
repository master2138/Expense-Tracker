import type { ReactNode } from 'react'

export function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="mt-3">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-mut">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-mut">{hint}</p>}
    </div>
  )
}

/** ₹ text input that only accepts digits and one decimal point (optionally a leading minus). */
export function RupeeField({ id, value, onChange, allowMinus = false, placeholder = '0', autoFocus }: {
  id: string; value: string; onChange: (v: string) => void; allowMinus?: boolean; placeholder?: string; autoFocus?: boolean
}) {
  const clean = (s: string) => {
    const neg = allowMinus && s.trim().startsWith('-')
    return (neg ? '-' : '') + s.replace(/[^\d.]/g, '')
  }
  return (
    <div className="flex h-12 items-center rounded-xl border border-line bg-card2 px-3 focus-within:border-acc">
      <span className="text-mut" aria-hidden="true">₹</span>
      <input id={id} inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder={placeholder} value={value}
        autoFocus={autoFocus} onChange={(e) => onChange(clean(e.target.value))}
        className="w-full min-w-0 bg-transparent pl-1 text-lg font-semibold outline-none placeholder:text-mut" />
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className="grid h-11 w-14 flex-none place-items-center">
      <span className={`relative block h-7 w-12 rounded-full transition-colors motion-reduce:transition-none ${checked ? 'bg-acc' : 'border border-line bg-card2'}`}>
        <span className={`absolute top-1/2 left-0.5 h-6 w-6 -translate-y-1/2 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}
