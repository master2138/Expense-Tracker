// PLACEHOLDER: replaced by the screen agent
import type { Transaction } from '../db'
import type { Tab } from '../hooks'
export type Props = { onAdd: () => void; onOpen: (t: Transaction) => void; goTo: (t: Tab) => void }
export default function Home(_props: Props) { void (null as unknown as Transaction | Tab); return <p className="p-4">Home</p> }
