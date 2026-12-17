import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { formatPaise } from '../money'

const W = 320
const H = 120
const PAD_T = 8
const PAD_B = 8

interface Props {
  series: { date: string; total: number }[]
  hide: boolean
  /** Formats an ISO date for the readout. */
  dateLabel: (iso: string) => string
}

/** Net worth over time: line + soft area, zero line when it crosses zero, scrub by pointer or arrow keys. */
export default function NetWorthLine({ series, hide, dateLabel }: Props) {
  const gid = useId().replace(/:/g, '')
  const svgRef = useRef<SVGSVGElement>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const n = series.length
  if (n === 0) return null
  const sel = picked != null && picked < n ? picked : n - 1

  let lo = Infinity, hi = -Infinity
  for (const p of series) { if (p.total < lo) lo = p.total; if (p.total > hi) hi = p.total }
  const crosses = lo < 0 && hi > 0
  if (hi === lo) { hi += 100; lo -= 100 } // flat line sits in the middle
  const span = hi - lo
  const yMin = lo - span * 0.08, yMax = hi + span * 0.08
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W)
  const y = (v: number) => PAD_T + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD_T - PAD_B)

  let line = ''
  for (let i = 0; i < n; i++) line += `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(series[i].total).toFixed(2)}`
  if (n === 1) line = `M0 ${y(series[0].total).toFixed(2)}L${W} ${y(series[0].total).toFixed(2)}`
  // Fill down to zero when it is in view, otherwise to the bottom edge.
  const base = crosses ? y(0) : H
  const area = `${line}L${n === 1 ? W : x(n - 1).toFixed(2)} ${base.toFixed(2)}L0 ${base.toFixed(2)}Z`

  const pickFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r || r.width === 0) return
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
    setPicked(Math.round(f * (n - 1)))
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = e.shiftKey ? 7 : 1
    let next = sel
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = sel + step
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = sel - step
    else if (e.key === 'PageUp') next = sel + 7
    else if (e.key === 'PageDown') next = sel - 7
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = n - 1
    else return
    e.preventDefault()
    setPicked(Math.min(n - 1, Math.max(0, next)))
  }

  const pt = series[sel]
  const readout = `${dateLabel(pt.date)} · ${formatPaise(pt.total, hide)}`
  const sx = x(sel), sy = y(pt.total)

  return (
    <div>
      <p className="mb-1 text-sm tabular-nums" aria-hidden="true">
        <b className="font-semibold">{dateLabel(pt.date)}</b>
        <span className="text-mut"> · </span>
        <span className={pt.total < 0 && !hide ? 'font-semibold text-red' : 'font-semibold'}>{formatPaise(pt.total, hide)}</span>
      </p>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        className="block h-32 w-full touch-pan-y overflow-visible rounded-lg text-acc outline-none focus-visible:ring-2 focus-visible:ring-acc"
        tabIndex={0} role="slider" aria-label="Net worth over time. Use arrow keys to move between days."
        aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={sel} aria-valuetext={readout}
        onKeyDown={onKey}
        onPointerDown={(e) => { svgRef.current?.setPointerCapture?.(e.pointerId); pickFromPointer(e) }}
        onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pickFromPointer(e) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }}>
        <defs>
          <linearGradient id={`nw-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity={0.28} />
            <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#nw-${gid})`} />
        {crosses && (
          <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-mut" strokeWidth={1} strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke" />
        )}
        <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
          vectorEffect="non-scaling-stroke" />
        <line x1={sx} x2={sx} y1={0} y2={H} className="stroke-line" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Dot drawn in HTML so it stays round despite the stretched viewBox. */}
      <div className="pointer-events-none relative -mt-32 h-32" aria-hidden="true">
        <span className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-acc shadow"
          style={{ left: `${(sx / W) * 100}%`, top: `${(sy / H) * 100}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-mut" aria-hidden="true">
        <span>{dateLabel(series[0].date)}</span>
        {crosses && <span>dashed line = ₹0</span>}
        <span>{dateLabel(series[n - 1].date)}</span>
      </div>
    </div>
  )
}
