import { useCallback, useEffect, useState } from 'react'
import { requestPersistence, type Transaction } from './db'
import { haptic, useSettings, type Tab } from './hooks'
import { Icon, Toaster, type IconName } from './ui'
import Home from './screens/Home'
import Activity from './screens/Activity'
import Insights from './screens/Insights'
import Settings from './screens/Settings'
import AddSheet from './screens/AddSheet'

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'activity', label: 'Activity', icon: 'list' },
  { id: 'insights', label: 'Insights', icon: 'chart' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
]
const tabFromHash = (): Tab => {
  const h = location.hash.slice(1) as Tab
  return TABS.some((t) => t.id === h) ? h : 'home'
}

export default function App() {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [editing, setEditing] = useState<Transaction | null | undefined>(undefined) // undefined = closed, null = new
  const { theme } = useSettings()

  useEffect(() => {
    requestPersistence()
    // Home-screen shortcut "Add expense" opens /?add=1
    if (new URLSearchParams(location.search).get('add') === '1') {
      setEditing(null)
      history.replaceState(null, '', '/' + location.hash)
    }
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Apply theme (system follows the OS setting live)
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const light = theme === 'light' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('light', light)
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#f4f5f8' : '#0e0f13')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])

  const goTo = (t: Tab) => {
    if (t === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    history.replaceState(null, '', '#' + t)
    setTab(t)
    window.scrollTo({ top: 0 })
  }
  const onAdd = () => { haptic(); setEditing(null) }
  const onOpen = (t: Transaction) => setEditing(t)
  const closeEditor = useCallback(() => setEditing(undefined), [])

  return (
    <div className="mx-auto min-h-screen max-w-md safe-t" style={{ paddingBottom: 'calc(96px + env(safe-area-inset-bottom))' }}>
      <main>
        {tab === 'home' && <Home onAdd={onAdd} onOpen={onOpen} goTo={goTo} />}
        {tab === 'activity' && <Activity onOpen={onOpen} />}
        {tab === 'insights' && <Insights />}
        {tab === 'settings' && <Settings />}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="relative mx-auto grid max-w-md grid-cols-5 items-end">
          {TABS.slice(0, 2).map((t) => <TabButton key={t.id} {...t} on={tab === t.id} onClick={() => goTo(t.id)} />)}
          <div className="flex justify-center">
            <button onClick={onAdd} aria-label="Add a transaction"
              className="press -mt-6 mb-2 grid h-15 w-15 place-items-center rounded-2xl bg-acc text-white shadow-[0_8px_24px_rgba(124,108,255,.45)]">
              <Icon name="plus" size={30} />
            </button>
          </div>
          {TABS.slice(2).map((t) => <TabButton key={t.id} {...t} on={tab === t.id} onClick={() => goTo(t.id)} />)}
        </div>
      </nav>

      {editing !== undefined && <AddSheet tx={editing} onClose={closeEditor} />}
      <Toaster />
    </div>
  )
}

function TabButton({ label, icon, on, onClick }: { label: string; icon: IconName; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-current={on ? 'page' : undefined}
      className={`flex flex-col items-center gap-0.5 pt-2 pb-2 text-[11px] font-medium ${on ? 'text-acc' : 'text-mut'}`}>
      <Icon name={icon} size={22} />
      {label}
    </button>
  )
}
