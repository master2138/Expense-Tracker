import type { ReactNode } from 'react'

export interface Slice { key: string; colour: string; value: number }

const R = 44
const SW = 14
const C = 2 * Math.PI * R
const GAP = 1.2 // viewBox units between slices

/** SVG donut. Slices are drawn as dashed circle strokes; the highlighted slice stays bright. */
export default function Donut({ slices, highlight, centre, label }: {
  slices: Slice[]; highlight: string | null; centre: ReactNode; label: string
}) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  const multi = slices.filter((s) => s.value > 0).length > 1
  const offsets = slices.map((_, i) => slices.slice(0, i).reduce((a, x) => a + (total ? (x.value / total) * C : 0), 0))
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[200px]">
      <svg viewBox="0 0 120 120" className="block h-full w-full -rotate-90" role="img" aria-label={label}>
        <circle cx={60} cy={60} r={R} fill="none" className="stroke-card2" strokeWidth={SW} />
        {total > 0 && slices.map((s, i) => {
          const len = (s.value / total) * C
          const draw = Math.max(0.01, multi ? len - GAP : len)
          const dim = highlight != null && highlight !== s.key
          const on = highlight === s.key
          return (
            <circle key={s.key} cx={60} cy={60} r={R} fill="none" stroke={s.colour}
              strokeWidth={on ? SW + 4 : SW} strokeDasharray={`${draw} ${C - draw}`} strokeDashoffset={-offsets[i]}
              className="transition-[opacity,stroke-width] duration-200 motion-reduce:transition-none"
              opacity={dim ? 0.25 : 1} />
          )
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{centre}</div>
    </div>
  )
}
