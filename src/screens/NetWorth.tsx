import { useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Account, type Transaction } from '../db'
import { todayISO } from '../money'
import { accountBalances, netWorthAt, netWorthSeries, personBalances } from '../ledger'
import { isoOf, useCatalog, useSettings } from '../hooks'
import { Card, Icon, Money, PrimaryButton, Segmented, CountUpMoney } from '../ui'
import NetWorthLine from '../charts/NetWorthLine'
import AccountSheet from './networth/AccountSheet'
import MoveSheet from './networth/MoveSheet'
import { TYPE_META, isDebt, shortDate } from './networth/meta'

export type Props = { onOpen: (t: Transaction) => void }

type Range = '1m' | '3m' | '6m' | 'all'
const RANGES: { value: Range; label: string }[] = [
  { value: '1m', label: '1M' }, { value: '3m', label: '3M' }, { value: '6m', label: '6M' }, { value: 'all', label: 'All' },
]
const MONTHS: Record<Exclude<Range, 'all'>, number> = { '1m': 1, '3m': 3, '6m': 6 }
const NO_TX: Transaction[] = []

function rangeStart(range: Range, today: string, txs: Transaction[]): string {
  const d = new Date(today + 'T00:00:00')
  if (range !== 'all') { d.setMonth(d.getMonth() - MONTHS[range]); return isoOf(d) }
  d.setDate(d.getDate() - 30)
  let first = isoOf(d)
  for (const t of txs) if (t.date < first) first = t.date
  return first
}

/** Net worth: total, trend, and what you have vs what you owe. Rendered under the Money tab. */
export default function NetWorth({ onOpen }: Props) {
  const { hide } = useSettings()
  const { accounts, catById, accById } = useCatalog()
  const live = useLiveQuery(() => db.transactions.toArray(), [])
  const txs = live ?? NO_TX
  const [today] = useState(todayISO)
  const [range, setRange] = useState<Range>('1m')
  const [openAcc, setOpenAcc] = useState<{ id: number; edit: boolean } | null>(null)
  const [moving, setMoving] = useState(false)

  const balances = useMemo(() => accountBalances(accounts, txs), [accounts, txs])
  const worth = useMemo(() => netWorthAt(accounts, txs), [accounts, txs])
  const from = useMemo(() => rangeStart(range, today, txs), [range, today, txs])
  const series = useMemo(() => netWorthSeries(accounts, txs, from, today), [accounts, txs, from, today])
  const friends = useMemo(() => {
    let s = 0
    for (const v of personBalances(txs).values()) s += v
    return s
  }, [txs])

  // Archived accounts stay hidden unless they still hold money.
  const shown = accounts.filter((a) => !a.archived || (balances.get(a.id!) ?? 0) !== 0)
  const owes = (a: Account) => isDebt(a) || (balances.get(a.id!) ?? 0) < 0
  const have = shown.filter((a) => !owes(a))
  const owe = shown.filter(owes)
  const sumCounted = (list: Account[]) => list.reduce((s, a) => s + (a.includeInNetWorth ? balances.get(a.id!) ?? 0 : 0), 0)
  const isNew = live != null && txs.length === 0 && accounts.every((a) => a.openingBalance === 0)

  const selected = openAcc ? accById.get(openAcc.id) : undefined
  const change = worth.total - (series[0]?.total ?? worth.total)
  const activeAccounts = accounts.filter((a) => !a.archived)

  if (live == null) return <div className="mx-4 mt-4 h-56 animate-pulse rounded-2xl bg-card motion-reduce:animate-none" aria-label="Loading" />

  return (
    <div className="pb-6">
      {isNew ? (
        <Card>
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-acc-soft text-acc" aria-hidden="true"><Icon name="wallet" /></span>
            <div>
              <h2 className="font-semibold">Set your account balances to see your net worth</h2>
              <p className="mt-1 text-sm text-mut">
                Enter what each account shows today. For a credit card or loan, enter what you owe. Ledger tracks the rest as you add entries.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-mut">Net worth</h2>
          <CountUpMoney paise={Math.abs(worth.total)} hide={hide} sign={worth.total < 0 ? '−' : undefined}
            className={`mt-1 block text-[34px] leading-tight font-bold tracking-tight tabular-nums ${worth.total < 0 && !hide ? 'text-red' : ''}`} />
          <p className="mt-0.5 text-sm">
            {change === 0 ? (
              <span className="text-mut">No change since {shortDate(from)}</span>
            ) : (
              <>
                <Money paise={Math.abs(change)} hide={hide} sign={change > 0 ? '+' : '−'}
                  className={`font-semibold tabular-nums ${hide ? '' : change > 0 ? 'text-grn' : 'text-red'}`} />
                <span className="text-mut"> since {shortDate(from)}</span>
              </>
            )}
          </p>
          <div className="mt-3">
            <NetWorthLine series={series} hide={hide} dateLabel={shortDate} />
          </div>
          <div className="mt-3">
            <Segmented label="Chart range" value={range} options={RANGES} onChange={setRange} />
          </div>
        </Card>
      )}

      <Group title="What you have" total={isNew ? null : sumCounted(have)} hide={hide}
        empty="No money in your accounts yet.">
        {have.map((a) => (
          <AccountRow key={a.id} a={a} balance={balances.get(a.id!) ?? 0} hide={hide} owe={false} setMode={isNew}
            onClick={() => setOpenAcc({ id: a.id!, edit: isNew })} />
        ))}
      </Group>

      <Group title="What you owe" total={isNew ? null : -sumCounted(owe)} hide={hide}
        empty="Nothing owed. Credit cards and loans show up here.">
        {owe.map((a) => (
          <AccountRow key={a.id} a={a} balance={balances.get(a.id!) ?? 0} hide={hide} owe setMode={isNew}
            onClick={() => setOpenAcc({ id: a.id!, edit: isNew })} />
        ))}
      </Group>

      {!isNew && (
        <section className="mx-4 mt-4 rounded-2xl border border-line bg-card px-3">
          <h2 className="sr-only">Money with friends</h2>
          <button onClick={() => { location.hash = 'money/people' }}
            className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
            <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-card2" aria-hidden="true"><Icon name="users" size={20} /></span>
            <span className="min-w-0 flex-1">
              <b className="block font-semibold">Money with friends</b>
              <span className="block text-xs text-mut">
                {friends > 0 ? 'Friends owe you, net' : friends < 0 ? 'You owe friends, net' : 'All settled up'}
              </span>
            </span>
            {friends !== 0 && (
              <Money paise={Math.abs(friends)} hide={hide} sign={friends > 0 ? '+' : '−'}
                className={`font-semibold tabular-nums ${hide ? '' : friends > 0 ? 'text-grn' : 'text-amb'}`} />
            )}
            <Icon name="chevronR" size={18} className="text-mut" />
          </button>
        </section>
      )}

      <div className="mx-4 mt-5">
        <PrimaryButton onClick={() => setMoving(true)} disabled={activeAccounts.length < 2}>Move money between accounts</PrimaryButton>
        <button onClick={() => { location.hash = 'preferences' }}
          className="mx-auto mt-2 flex min-h-11 items-center gap-1 px-3 text-sm font-semibold text-acc">
          <Icon name="plus" size={18} /> Add account
        </button>
      </div>

      {selected && openAcc && (
        <AccountSheet key={selected.id} account={selected} balance={balances.get(selected.id!) ?? 0} txs={txs} hide={hide}
          catById={catById} accById={accById} startEditing={openAcc.edit} onOpen={onOpen} onClose={() => setOpenAcc(null)} />
      )}
      {moving && <MoveSheet accounts={activeAccounts} onClose={() => setMoving(false)} />}
    </div>
  )
}

function Group({ title, total, hide, empty, children }: {
  title: string; total: number | null; hide: boolean; empty: string; children: ReactNode[]
}) {
  return (
    <Card title={title} action={total != null && <Money paise={total} hide={hide} className="text-sm font-semibold tabular-nums" />}>
      {children.length ? <div className="-mx-1">{children}</div> : <p className="py-2 text-sm text-mut">{empty}</p>}
    </Card>
  )
}

function AccountRow({ a, balance, hide, owe, setMode, onClick }: {
  a: Account; balance: number; hide: boolean; owe: boolean; setMode: boolean; onClick: () => void
}) {
  const meta = TYPE_META[a.type]
  const counted = a.includeInNetWorth
  // In "What you owe" show the amount owed as a positive number; a card in credit gets a "+".
  const shownPaise = owe ? Math.abs(balance) : balance
  const sign = owe && balance > 0 ? '+' : undefined
  return (
    <button onClick={onClick} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-1 py-2 text-left active:bg-card2">
      <span className={`grid h-11 w-11 flex-none place-items-center rounded-xl bg-card2 text-lg ${counted ? '' : 'opacity-50'}`} aria-hidden="true">{meta.icon}</span>
      <span className={`min-w-0 flex-1 ${counted ? '' : 'opacity-60'}`}>
        <b className="block truncate font-semibold">{a.name}</b>
        <span className="block truncate text-xs text-mut">
          {meta.label}{a.archived ? ' · archived' : ''}{counted ? '' : ' · Not counted'}
        </span>
      </span>
      {setMode ? (
        <span className="rounded-full bg-acc-soft px-3 py-1.5 text-sm font-semibold text-acc">Set balance</span>
      ) : (
        <Money paise={shownPaise} hide={hide} sign={sign}
          className={`font-semibold tabular-nums ${counted ? '' : 'text-mut'}`} />
      )}
    </button>
  )
}
