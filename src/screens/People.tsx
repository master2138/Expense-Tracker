import { useCallback, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Person, type Transaction } from '../db'
import { personBalances } from '../ledger'
import { dayLabel, useSettings } from '../hooks'
import { Card, EmptyState, Icon, Money, PrimaryButton, sortNewest } from '../ui'
import { balanceWords, inputCls } from './people/helpers'
import { Avatar } from './people/parts'
import PersonForm from './people/PersonForm'
import PersonDetail from './people/PersonDetail'
import RecordSheet, { type RecordMode } from './people/RecordSheet'

export type Props = { onOpen: (t: Transaction) => void }

type Open =
  | { s: 'detail'; id: number }
  | { s: 'record'; mode: RecordMode; back?: number }
  | { s: 'person'; id?: number; back?: number }
  | null

interface Row { person: Person; balance: number; last?: string }

/** Lent & borrowed: who owes you, whom you owe, and the history with each person. */
export default function People({ onOpen }: Props) {
  const { hide } = useSettings()
  const people = useLiveQuery(() => db.people.toArray(), [], [] as Person[])
  const txs = useLiveQuery(() => db.transactions.where('personId').above(0).toArray(), [], [] as Transaction[])
  const [open, setOpen] = useState<Open>(null)
  const [q, setQ] = useState('')

  const { balances, byPerson, owedToMe, iOwe } = useMemo(() => {
    const balances = personBalances(txs)
    const byPerson = new Map<number, Transaction[]>()
    for (const t of [...txs].sort(sortNewest)) {
      const list = byPerson.get(t.personId!) ?? []
      list.push(t)
      byPerson.set(t.personId!, list)
    }
    let owedToMe = 0, iOwe = 0
    for (const v of balances.values()) { if (v > 0) owedToMe += v; else iOwe -= v }
    return { balances, byPerson, owedToMe, iOwe }
  }, [txs])

  const { active, settled } = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const rows: Row[] = people
      .filter((p) => !needle || p.name.toLowerCase().includes(needle))
      .map((person) => ({ person, balance: balances.get(person.id!) ?? 0, last: byPerson.get(person.id!)?.[0]?.date }))
    return {
      active: rows.filter((r) => r.balance !== 0).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)),
      settled: rows.filter((r) => r.balance === 0)
        .sort((a, b) => (b.last ?? '').localeCompare(a.last ?? '') || a.person.name.localeCompare(b.person.name)),
    }
  }, [people, balances, byPerson, q])

  const close = useCallback(() => setOpen(null), [])
  const back = useCallback((id?: number) => setOpen(id != null ? { s: 'detail', id } : null), [])
  const recordLending = () => setOpen({ s: 'record', mode: { kind: 'lend' } })

  const detailPerson = open?.s === 'detail' ? people.find((p) => p.id === open.id) : undefined
  const editPerson = open?.s === 'person' && open.id != null ? people.find((p) => p.id === open.id) : undefined

  const renderRow = ({ person, balance, last }: Row) => {
    const words = balanceWords(balance, hide)
    return (
      <li key={person.id}>
        <button onClick={() => setOpen({ s: 'detail', id: person.id! })} aria-label={`${person.name}, ${words.text}`}
          className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left active:bg-card2">
          <Avatar name={person.name} />
          <span className="min-w-0 flex-1">
            <b className="block truncate font-semibold">{person.name}</b>
            <span className="block truncate text-xs text-mut">{last ? `Last: ${dayLabel(last)}` : 'No entries yet'}</span>
          </span>
          <span className="flex-none text-right">
            <span className={`block text-xs ${words.tone}`}>
              {balance > 0 ? 'owes you' : balance < 0 ? 'you owe' : 'settled up'}
            </span>
            {balance !== 0 && <Money paise={Math.abs(balance)} hide={hide} className={`block font-semibold ${words.tone}`} />}
          </span>
        </button>
      </li>
    )
  }

  const recordButton = (
    <button onClick={recordLending} className="press flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-acc px-4 font-semibold text-white">
      <Icon name="plus" size={18} />Record lending
    </button>
  )

  return (
    <div className="pb-28">
      {people.length === 0 ? (
        <EmptyState emoji="🤝" title="Lent & borrowed"
          body="Keep track of money you lend to friends or borrow from them. It stays out of your spending."
          action={<div className="mx-auto flex max-w-xs flex-col gap-2">
            {recordButton}
            <PrimaryButton tone="ghost" onClick={() => setOpen({ s: 'person' })}>Add person</PrimaryButton>
          </div>} />
      ) : (
        <>
          <Card>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-medium text-mut">Friends owe you</p>
                <Money paise={owedToMe} hide={hide} className="mt-0.5 block text-2xl font-bold text-grn" />
              </div>
              <div className="border-l border-line pl-3">
                <p className="text-xs font-medium text-mut">You owe</p>
                <Money paise={iOwe} hide={hide} className="mt-0.5 block text-2xl font-bold text-amb" />
              </div>
            </div>
            <p className="mt-3 text-xs text-mut">Not counted as spending or income.</p>
          </Card>

          <div className="mx-4 mt-3 flex gap-2">
            {recordButton}
            <button onClick={() => setOpen({ s: 'person' })}
              className="press flex min-h-12 items-center gap-1.5 rounded-2xl border border-line bg-card px-4 font-semibold">
              <Icon name="users" size={18} />Add person
            </button>
          </div>

          {people.length > 8 && (
            <div className="relative mx-4 mt-3">
              <label htmlFor="people-search" className="sr-only">Search people</label>
              <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mut" />
              <input id="people-search" type="search" value={q} onChange={(e) => setQ(e.target.value)}
                placeholder="Search people" autoComplete="off" className={`${inputCls} pl-10`} />
            </div>
          )}

          <Card>
            {active.length > 0 && (
              <>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-mut">Open balances</h2>
                <ul className="mt-1">{active.map(renderRow)}</ul>
              </>
            )}
            {settled.length > 0 && (
              <>
                <h2 className={`text-xs font-semibold uppercase tracking-wider text-mut ${active.length ? 'mt-4' : ''}`}>Settled</h2>
                <ul className="mt-1">{settled.map(renderRow)}</ul>
              </>
            )}
            {!active.length && !settled.length && <p className="py-4 text-center text-sm text-mut">No one matches “{q.trim()}”.</p>}
          </Card>
        </>
      )}

      {detailPerson && (
        <PersonDetail person={detailPerson} balance={balances.get(detailPerson.id!) ?? 0}
          entries={byPerson.get(detailPerson.id!) ?? []} onClose={close} onOpen={onOpen}
          onRecord={(mode) => setOpen({ s: 'record', mode, back: detailPerson.id })}
          onEdit={() => setOpen({ s: 'person', id: detailPerson.id, back: detailPerson.id })} />
      )}
      {open?.s === 'record' && (
        <RecordSheet mode={open.mode} people={people} balances={balances}
          onClose={() => back(open.back)} />
      )}
      {open?.s === 'person' && (open.id == null || editPerson) && (
        <PersonForm people={people} person={editPerson} onClose={() => back(open.back)} />
      )}
    </div>
  )
}
