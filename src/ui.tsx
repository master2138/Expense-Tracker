import { useEffect, useState, type ReactNode } from 'react'
import type { Account, Category, Transaction } from './db'
import { formatPaise } from './money'
import { addMonths, dayLabel, monthLabel, sameMonth } from './hooks'

// ---------- Icons (inline SVG, 24px grid, stroke = currentColor) ----------
const PATHS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  chevronL: 'M15 18l-6-6 6-6',
  chevronR: 'M9 18l6-6-6-6',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  close: 'M18 6 6 18M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  upload: 'M12 21V9M7 14l5-5 5 5M5 3h14',
  backspace: 'M21 5H8l-6 7 6 7h13a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM16 9l-6 6M10 9l6 6',
  calendar: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14.5h.01',
  users: 'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.4M15.5 4.2a3.5 3.5 0 0 1 0 6.6',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 22, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

// ---------- Money ----------
export function Money({ paise, hide, sign, className = '' }: { paise: number; hide: boolean; sign?: '+' | '−'; className?: string }) {
  return <span className={className}>{sign && !hide ? sign : ''}{formatPaise(paise, hide)}</span>
}

// ---------- Layout ----------
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="flex items-center justify-between px-4 pt-4 pb-2">
      <h1 className="text-[22px] font-bold tracking-tight">{title}</h1>
      <div className="flex gap-2">{right}</div>
    </header>
  )
}

export function IconButton({ icon, label, onClick, active = false }: { icon: IconName; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} title={label}
      className={`press grid h-11 w-11 place-items-center rounded-xl border border-line ${active ? 'bg-acc-soft text-acc' : 'bg-card text-tx'}`}>
      <Icon name={icon} size={20} />
    </button>
  )
}

export function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mx-4 mt-4 rounded-2xl border border-line bg-card p-4 ${className}`}>
      {(title || action) && (
        <div className="mb-2 flex items-center justify-between">
          {title && <h2 className="text-xs font-semibold uppercase tracking-wider text-mut">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function EmptyState({ emoji, title, body, action }: { emoji: string; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-card2 text-2xl" aria-hidden="true">{emoji}</div>
      <p className="font-semibold">{title}</p>
      {body && <p className="mt-1 text-sm text-mut">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Pill-style segmented control. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-card2 p-1">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${value === o.value ? 'bg-acc text-white shadow' : 'text-mut'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on}
      className={`press flex-none whitespace-nowrap rounded-full border px-3 py-2 text-sm ${on ? 'border-acc bg-acc-soft font-semibold' : 'border-line bg-card2'}`}>
      {children}
    </button>
  )
}

export function MonthSwitcher({ month, onChange }: { month: Date; onChange: (d: Date) => void }) {
  const isNow = sameMonth(month, new Date())
  return (
    <div className="flex items-center justify-center gap-2">
      <button onClick={() => onChange(addMonths(month, -1))} aria-label="Previous month" className="press grid h-10 w-10 place-items-center rounded-full text-mut">
        <Icon name="chevronL" />
      </button>
      <button onClick={() => onChange(addMonths(new Date(), 0))} disabled={isNow}
        className="min-w-36 rounded-full px-3 py-1.5 text-center font-semibold" aria-label={isNow ? undefined : 'Jump to this month'}>
        {monthLabel(month)}
      </button>
      <button onClick={() => onChange(addMonths(month, 1))} aria-label="Next month" className="press grid h-10 w-10 place-items-center rounded-full text-mut">
        <Icon name="chevronR" />
      </button>
    </div>
  )
}

// ---------- Transactions ----------
export function DayHeader({ date, total, hide }: { date: string; total: number; hide: boolean }) {
  return (
    <div className="mt-3 mb-1 flex justify-between px-1 text-xs font-medium text-mut">
      <span>{dayLabel(date)}</span>
      {total > 0 && <Money paise={total} hide={hide} />}
    </div>
  )
}

/** Icon, sign and label for entry types other than plain expense/income. */
export function txStyle(t: Transaction): { icon?: string; sign: '+' | '−' | ''; label?: string; tone: string } {
  switch (t.type) {
    case 'income': return { sign: '+', tone: 'text-grn' }
    case 'transfer': return { icon: '🔁', sign: '', label: 'Transfer', tone: 'text-mut' }
    case 'lend': return { icon: '🤝', sign: '−', label: 'Lent', tone: 'text-amb' }
    case 'borrow': return { icon: '🤝', sign: '+', label: 'Borrowed', tone: 'text-amb' }
    case 'repay':
      if (t.forgiven) return { icon: '🕊️', sign: '', label: 'Forgiven', tone: 'text-mut' }
      return t.direction === 'out'
        ? { icon: '↩️', sign: '−', label: 'Paid back', tone: 'text-amb' }
        : { icon: '↩️', sign: '+', label: 'Got back', tone: 'text-grn' }
    default: return { sign: '−', tone: '' }
  }
}

export function TxRow({ t, cat, acc, hide, onClick }: { t: Transaction; cat?: Category; acc?: Account; hide: boolean; onClick: () => void }) {
  const st = txStyle(t)
  const title = t.payee || t.note || st.label || cat?.name || 'Entry'
  const meta = [st.label ?? cat?.name, acc?.name, t.billId ? 'bill' : '', t.isOneOff ? 'one-off' : ''].filter(Boolean).join(' · ')
  const bg = st.icon ? 'var(--color-card2)' : (cat?.colour ?? '#90a4ae') + '26'
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left active:bg-card2">
      <span className="grid h-11 w-11 flex-none place-items-center rounded-xl text-lg" style={{ background: bg }} aria-hidden="true">{st.icon ?? cat?.icon ?? '📦'}</span>
      <span className="min-w-0 flex-1">
        <b className="block truncate font-semibold">{title}</b>
        <span className="block truncate text-xs text-mut">{meta}</span>
      </span>
      <Money paise={t.amount} hide={hide} sign={st.sign || undefined} className={`font-semibold ${st.tone}`} />
    </button>
  )
}

/** Groups transactions (already sorted newest first) by date and renders headers + rows. */
export function TxList({ list, hide, catById, accById, onOpen }: {
  list: Transaction[]; hide: boolean; catById: Map<number, Category>; accById: Map<number, Account>; onOpen: (t: Transaction) => void
}) {
  const dayTotals = new Map<string, number>()
  for (const t of list) if (t.type === 'expense') dayTotals.set(t.date, (dayTotals.get(t.date) ?? 0) + t.amount)
  let last = ''
  return (
    <div>
      {list.map((t) => {
        const head = t.date !== last
        last = t.date
        return (
          <div key={t.id}>
            {head && <DayHeader date={t.date} total={dayTotals.get(t.date) ?? 0} hide={hide} />}
            <TxRow t={t} cat={catById.get(t.categoryId ?? -1)} acc={accById.get(t.accountId)} hide={hide} onClick={() => onOpen(t)} />
          </div>
        )
      })}
    </div>
  )
}

export const sortNewest = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt

// ---------- Bottom sheet ----------
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
  return (
    <div className="anim-fade fixed inset-0 z-30 flex items-end bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className="anim-sheet mx-auto flex max-h-[94dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-line bg-card">
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <span className="mx-auto h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        </div>
        <div className="flex items-center justify-between px-4 pb-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="press grid h-10 w-10 place-items-center rounded-full bg-card2 text-mut"><Icon name="close" size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-4">{children}</div>
        {footer && <div className="border-t border-line px-4 pt-3 safe-b">{footer}</div>}
        {!footer && <div className="safe-b" />}
      </div>
    </div>
  )
}

export function PrimaryButton({ children, onClick, disabled = false, tone = 'acc' }: { children: ReactNode; onClick: () => void; disabled?: boolean; tone?: 'acc' | 'ghost' | 'danger' }) {
  const cls = tone === 'acc' ? 'bg-acc text-white' : tone === 'danger' ? 'border border-red text-red' : 'border border-line bg-card2'
  return <button onClick={onClick} disabled={disabled} className={`press w-full rounded-2xl py-3.5 font-semibold disabled:opacity-40 ${cls}`}>{children}</button>
}

// ---------- Toast ----------
export const toast = (msg: string) => window.dispatchEvent(new CustomEvent('ledger-toast', { detail: msg }))
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const h = (e: Event) => { setMsg((e as CustomEvent<string>).detail); clearTimeout(t); t = setTimeout(() => setMsg(null), 2200) }
    window.addEventListener('ledger-toast', h)
    return () => { window.removeEventListener('ledger-toast', h); clearTimeout(t) }
  }, [])
  return (
    <div role="status" aria-live="polite"
      className={`pointer-events-none fixed left-1/2 z-50 -translate-x-1/2 rounded-xl bg-tx px-4 py-2.5 text-sm font-medium text-bg shadow-lg transition-opacity ${msg ? 'opacity-100' : 'opacity-0'}`}
      style={{ bottom: 'calc(96px + env(safe-area-inset-bottom))' }}>
      {msg}
    </div>
  )
}
