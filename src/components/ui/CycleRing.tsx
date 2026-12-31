import type { ReactNode } from 'react'
import type { Segment } from '../../lib/ring'

const onPage: Record<Segment, string> = {
  done: 'stroke-brand-600',
  due: 'stroke-ink-900',
  open: 'stroke-ink-200',
  none: 'stroke-ink-200/40',
}
/**
 * The partner's cycle as a circle, a segment for each month: who has drawn,
 * whose turn it is, what's left. Decorative: the same facts are always in text
 * beside it.
 */
export function CycleRing({ segments, size, stroke, children }: { segments: Segment[]; size: number; stroke: number; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const n = segments.length
  // A gap of about 2.5px between months, less when there are too many to spare it.
  const gap = n > 1 ? Math.min(0.4, (Math.max(2, stroke * 0.28) * n) / (2 * Math.PI * r)) : 0
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none" className="block -rotate-90">
        {segments.map((s, i) => (
          <circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            pathLength={n}
            strokeWidth={stroke}
            strokeDasharray={`${1 - gap} ${n - 1 + gap}`}
            strokeDashoffset={-(i + gap / 2)}
            strokeLinecap="butt"
            className={`transition-[stroke] duration-500 ${onPage[s]}`}
          />
        ))}
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">{children}</div>}
    </div>
  )
}
