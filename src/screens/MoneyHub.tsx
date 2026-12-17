import { useEffect, useState } from 'react'
import type { Transaction } from '../db'
import type { MoneyView } from '../hooks'
import { ScreenHeader, Segmented } from '../ui'
import NetWorth from './NetWorth'
import People from './People'
import Bills from './Bills'

const VIEWS: { value: MoneyView; label: string }[] = [
  { value: 'networth', label: 'Net worth' },
  { value: 'people', label: 'People' },
  { value: 'bills', label: 'Bills' },
]
const viewFromHash = (): MoneyView => {
  const v = location.hash.split('/')[1] as MoneyView
  return VIEWS.some((x) => x.value === v) ? v : 'networth'
}

/** The Money tab: net worth, lent & borrowed, and bills & EMIs. Sub-view lives in the URL (#money/people). */
export default function MoneyHub({ onOpen }: { onOpen: (t: Transaction) => void }) {
  const [view, setView] = useState<MoneyView>(viewFromHash)
  useEffect(() => {
    const h = () => setView(viewFromHash())
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])
  const pick = (v: MoneyView) => { history.replaceState(null, '', '#money/' + v); setView(v) }
  return (
    <div>
      <ScreenHeader title="Money" />
      <div className="px-4 pb-1"><Segmented label="Money views" value={view} options={VIEWS} onChange={pick} /></div>
      {view === 'networth' && <NetWorth onOpen={onOpen} />}
      {view === 'people' && <People onOpen={onOpen} />}
      {view === 'bills' && <Bills onOpen={onOpen} />}
    </div>
  )
}
