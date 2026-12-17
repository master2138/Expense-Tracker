// Small UI pieces shared by the People screen and its sheets.
import type { ReactNode } from 'react'
import { hueOf, initials } from './helpers'

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <span aria-hidden="true" className="grid flex-none place-items-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.36, background: `hsl(${hueOf(name)} 55% 36%)` }}>
      {initials(name)}
    </span>
  )
}

export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="mt-3">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-mut">{label}</label>
      {children}
    </div>
  )
}

/** Labelled horizontal chip row. */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs font-medium text-mut">{label}</p>
      <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">{children}</div>
    </div>
  )
}
