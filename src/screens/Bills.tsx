// PLACEHOLDER: replaced by the Bills agent
import type { Transaction } from '../db'
export type Props = { onOpen: (t: Transaction) => void }
export default function Bills(_props: Props) { return <p className="p-4 text-mut">Bills</p> }
/** Home-screen card: bills due in the next 10 days. Placeholder. */
export function ComingUp(_props: { goToBills: () => void }) { return null }
