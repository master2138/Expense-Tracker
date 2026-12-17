import { useRef, useState, type KeyboardEvent } from 'react'
import { formatPaise } from '../money'

const SLOT = 12 // viewBox units per day
const BAR = 8
const H = 96 // drawable height
const TOP = 6 // headroom above the tallest bar

interface Props {
  /** Expense paise per day; index 0 = day 1. */
  values: number[]
  month: Date
  /** 0-based index of today when viewing the current month. */
  todayIdx: number | null
  /** "A usual day" in paise, or null when there is not enough history. */
  usual: number | null
  hide: boolean
}

const biggestIdx = (v: number[]) => v.reduce((best, x, i) => (x > v[best] ? i : best), 0)

/** One bar per day with a readout, a "usual day" guide line and roving keyboard focus. */
export default function DailyBars({ values, month, todayIdx, usual, hide }: Props) {
  // null = follow the biggest day (stays right while live data loads or changes)
  const [picked, setSel] = useState<number | null>(null)
  const refs = useRef<(SVGRectElement | null)[]>([])
  const n = values.length
  const sel = picked != null && picked < n ? picked : biggestIdx(values)
  // One huge day (rent, a laptop) would flatten every other bar, so cap the scale
  // just above the second-biggest day and mark clipped bars with a break.
  const sorted = [...values].sort((a, b) => b - a)
  const rawMax = Math.max(1, usual ?? 0, sorted[0] ?? 0)
  const max = Math.min(rawMax, Math.max(1, (sorted[1] ?? 0) * 1.25, (usual ?? 0) * 3))
  const W = n * SLOT
  const scale = (p: number) => (Math.min(p, max) / max) * H
  const mon = month.toLocaleDateString('en-IN', { month: 'short' })
  const label = (i: number) => `${i + 1} ${mon}`
  const amountText = (i: number) => (values[i] > 0 ? formatPaise(values[i], hide) : 'nothing spent')

  const move = (i: number) => {
    const next = Math.min(n - 1, Math.max(0, i))
    setSel(next)
    refs.current[next]?.focus()
  }
  const onKey = (e: KeyboardEvent) => {
    const k = e.key
    if (k === 'ArrowRight' || k === 'ArrowUp') move(sel + 1)
    else if (k === 'ArrowLeft' || k === 'ArrowDown') move(sel - 1)
    else if (k === 'Home') move(0)
    else if (k === 'End') move(n - 1)
    else return
    e.preventDefault()
  }

  const ticks = [0, 7, 14, 21, n - 1]
  const usualY = usual != null ? TOP + H - scale(usual) : null

  return (
    <div>
      <p className="mb-2 flex items-baseline gap-1.5 text-sm" aria-hidden="true">
        <b className="font-semibold">{label(sel)}{todayIdx === sel ? ' (today)' : ''}</b>
        <span className="text-mut">·</span>
        <span className={values[sel] > 0 ? 'font-semibold' : 'text-mut'}>{amountText(sel)}</span>
      </p>

      <svg viewBox={`0 0 ${W} ${TOP + H + 6}`} className="block h-auto w-full overflow-visible"
        role="group" aria-label={`Daily spending in ${month.toLocaleDateString('en-IN', { month: 'long' })}. Use arrow keys to move between days.`}
        onKeyDown={onKey}>
        <line x1={0} x2={W} y1={TOP + H + 0.5} y2={TOP + H + 0.5} className="stroke-line" strokeWidth={1} />
        {values.map((v, i) => {
          const h = v > 0 ? Math.max(2, scale(v)) : 1.5
          const x = i * SLOT + (SLOT - BAR) / 2
          const isSel = i === sel, isToday = i === todayIdx
          const fill = v === 0 ? 'fill-line' : isSel ? 'fill-acc' : isToday ? 'fill-acc/70' : 'fill-acc/35'
          return (
            <g key={i}>
              <rect x={x} y={TOP + H - h} width={BAR} height={h} rx={Math.min(2.5, h / 2)}
                style={{ animationDelay: `${i * 12}ms` }} className={`${fill} bar-grow transition-[fill] duration-150 motion-reduce:transition-none`} />
              {v > max && <line x1={x - 1} x2={x + BAR + 1} y1={TOP + 5} y2={TOP + 3} className="stroke-card" strokeWidth={1.6} />}
              {isToday && <circle cx={x + BAR / 2} cy={TOP + H + 4} r={1.6} className="fill-tx" />}
              <rect ref={(el) => { refs.current[i] = el }} x={i * SLOT} y={0} width={SLOT} height={TOP + H + 6}
                fill="transparent" tabIndex={isSel ? 0 : -1} role="button" aria-pressed={isSel}
                aria-label={`${label(i)}${isToday ? ', today' : ''}: ${amountText(i)}`}
                className="cursor-pointer outline-none focus-visible:stroke-acc"
                strokeWidth={1}
                onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => setSel(i)} />
            </g>
          )
        })}
        {usualY != null && (
          <line x1={0} x2={W} y1={usualY} y2={usualY} className="pointer-events-none stroke-mut"
            strokeWidth={1} strokeDasharray="3 3" />
        )}
      </svg>

      <div className="relative mt-1 h-4 text-[11px] text-mut" aria-hidden="true">
        {ticks.map((i) => (
          <span key={i} className="absolute -translate-x-1/2" style={{ left: `${((i + 0.5) / n) * 100}%` }}>{i + 1}</span>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mut">
        {todayIdx != null && (
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-tx" aria-hidden="true" /> Today
          </span>
        )}
        {usual != null && (
          <span className="flex items-center gap-1.5">
            <svg width="18" height="4" aria-hidden="true"><line x1="0" x2="18" y1="2" y2="2" className="stroke-mut" strokeWidth="1.5" strokeDasharray="3 3" /></svg>
            A usual day · {formatPaise(usual, hide)}
          </span>
        )}
      </div>
    </div>
  )
}
