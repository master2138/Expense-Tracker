import { useCallback, useMemo, useState } from 'react'
import type { Bill, Transaction } from '../db'
import { upcomingBills } from '../ledger'
import { todayISO } from '../money'
import { useCatalog, useSettings } from '../hooks'
import { Card, EmptyState, Icon, Money, PrimaryButton } from '../ui'
import { DueList } from './bills/DueList'
import { BillEditor } from './bills/BillEditor'
import { KIND_ICON, monthYear, ordinal, paymentsLeft, useBillData } from './bills/shared'

export type Props = { onOpen: (t: Transaction) => void }

/** Bills & EMIs: what's coming up, and every recurring bill. Lives under the Money tab (no header of its own). */
export default function Bills(_props: Props) {
  const { hide } = useSettings()
  const { accById } = useCatalog()
  const { bills, billTx } = useBillData()
  const [editing, setEditing] = useState<Bill | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const today = todayISO()

  const upcoming = useMemo(() => (bills ? upcomingBills(bills, billTx, today, 10) : []), [bills, billTx, today])
  const sorted = useMemo(() => [...(bills ?? [])].sort((a, b) => a.dueDay - b.dueDay || a.name.localeCompare(b.name)), [bills])
  const active = sorted.filter((b) => !b.archived)
  const archived = sorted.filter((b) => b.archived)

  if (!bills) return null

  const editor = editing && <BillEditor bill={editing === 'new' ? undefined : editing} onClose={close} />

  if (!bills.length) {
    return (
      <div className="anim-fade">
        <EmptyState emoji="🧾" title="Keep track of bills and EMIs"
          body="Add rent, electricity, loan EMIs, card bills and subscriptions. Ledger reminds you what's due in the next 10 days and records it when you mark it paid. It never makes payments."
          action={<div className="mx-auto max-w-60"><PrimaryButton onClick={() => setEditing('new')}>Add a bill</PrimaryButton></div>} />
        {editor}
      </div>
    )
  }

  const row = (b: Bill) => {
    const left = paymentsLeft(b, billTx, today)
    const ended = !!b.endDate && left === 0
    const meta = [`Every month on the ${ordinal(b.dueDay)}`, accById.get(b.accountId)?.name && `from ${accById.get(b.accountId)!.name}`]
      .filter(Boolean).join(' · ')
    return (
      <li key={b.id}>
        <button onClick={() => setEditing(b)} className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left active:bg-card2"
          aria-label={`Edit ${b.name}`}>
          <span className={`grid h-11 w-11 flex-none place-items-center rounded-xl bg-card2 text-lg ${b.archived ? 'opacity-60' : ''}`} aria-hidden="true">
            {KIND_ICON[b.kind ?? 'bill']}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <b className={`truncate font-semibold ${b.archived ? 'text-mut' : ''}`}>{b.name}</b>
              {b.amount
                ? <Money paise={b.amount} hide={hide} className="flex-none text-sm font-semibold" />
                : <span className="flex-none text-sm text-mut">Varies</span>}
            </span>
            <span className="block truncate text-xs text-mut">{meta}</span>
            {(b.endDate || b.autoLog) && (
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                {b.endDate && (
                  <span className="text-mut">
                    {ended ? `Ended ${monthYear(b.endDate)}` : `${left} payment${left === 1 ? '' : 's'} left · ends ${monthYear(b.endDate)}`}
                  </span>
                )}
                {b.autoLog && b.amount > 0 && (
                  <span className="rounded-full bg-acc-soft px-2 py-0.5 font-medium text-acc">Auto-log</span>
                )}
              </span>
            )}
          </span>
          <Icon name="chevronR" size={18} className="flex-none text-mut" />
        </button>
      </li>
    )
  }

  return (
    <div className="anim-fade pb-6">
      <Card title="Coming up">
        {upcoming.length
          ? <DueList items={upcoming} hide={hide} />
          : <p className="py-2 text-sm text-mut">Nothing due in the next 10 days.</p>}
      </Card>

      <Card title="All bills" action={
        <button onClick={() => setEditing('new')} className="press -my-2 flex min-h-11 items-center gap-1 px-1 text-sm font-semibold text-acc">
          <Icon name="plus" size={16} /> Add bill
        </button>
      }>
        {active.length
          ? <ul className="-mx-1">{active.map(row)}</ul>
          : <p className="py-2 text-sm text-mut">All your bills are archived.</p>}
        {archived.length > 0 && (
          <>
            <h3 className="mt-4 mb-1 text-xs font-semibold uppercase tracking-wider text-mut">Archived</h3>
            <ul className="-mx-1">{archived.map(row)}</ul>
          </>
        )}
      </Card>
      <p className="mx-6 mt-3 text-center text-xs text-mut">Ledger only records bills you mark paid. It never makes payments.</p>
      {editor}
    </div>
  )
}

/** Home-screen card: the next few unpaid bills. Renders nothing if the user has no bills. */
export function ComingUp({ goToBills }: { goToBills: () => void }) {
  const { hide } = useSettings()
  const { bills, billTx } = useBillData()
  const today = todayISO()
  const next = useMemo(
    () => (bills ? upcomingBills(bills, billTx, today, 10).filter((i) => !i.paid).slice(0, 3) : []),
    [bills, billTx, today],
  )
  if (!bills || !bills.some((b) => !b.archived)) return null
  return (
    <Card title="Coming up" action={
      <button onClick={goToBills} className="press -my-2 min-h-11 px-1 text-sm font-semibold text-acc">All bills</button>
    }>
      {next.length
        ? <DueList items={next} hide={hide} compact />
        : <p className="py-1 text-sm text-mut">Nothing due in the next 10 days</p>}
    </Card>
  )
}
