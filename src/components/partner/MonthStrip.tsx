import { useEffect, useRef } from 'react'
import { periodLabel } from '../../lib/format'
import { Icon } from '../ui/Icon'

export interface MonthMark {
  period: number
  paid: number // 0..1 of what's due
}

/** Every month of the cycle as a capsule: how much of it is in, and tap to go there. */
export function MonthStrip({ months, startDate, value, now, onChange }: { months: MonthMark[]; startDate: string; value: number; now: number; onChange: (period: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    const box = wrap.current
    const el = box?.children[value - 1] as HTMLElement | undefined
    if (!box || !el) return
    box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: first.current ? 'instant' : 'smooth' })
    first.current = false
  }, [value])

  return (
    <div ref={wrap} role="group" aria-label="Month" className="no-bar relative -mx-5 flex gap-2 overflow-x-auto px-5 py-1 sm:-mx-8 sm:px-8 lg:-mx-1 lg:px-1">
      {months.map((m) => {
        const on = m.period === value
        const full = m.paid >= 1
        const [mon] = periodLabel(startDate, m.period).split(' ')
        return (
          <button
            key={m.period}
            type="button"
            onClick={() => onChange(m.period)}
            aria-pressed={on}
            aria-label={`${periodLabel(startDate, m.period)}, ${full ? 'all paid' : `${Math.floor(m.paid * 100)}% paid`}`}
            className={`tap flex h-[5.25rem] w-[3.5rem] shrink-0 flex-col items-center justify-center gap-2 rounded-full text-[13px] font-semibold ${
              on ? 'bg-accent-500 text-accent-ink shadow-tile' : 'bg-well text-ink-500'
            }`}
          >
            <span className="relative flex h-9 w-9 items-center justify-center">
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" aria-hidden>
                <circle cx="18" cy="18" r="16" className={on ? 'stroke-accent-ink/20' : 'stroke-ink-200/60'} />
                {m.paid > 0 && (
                  <circle
                    cx="18"
                    cy="18"
                    r="16"
                    pathLength={1}
                    strokeDasharray={`${Math.min(1, m.paid)} 1`}
                    strokeLinecap={full ? 'butt' : 'round'}
                    className={`transition-[stroke-dasharray] duration-700 ease-out ${on ? 'stroke-accent-ink' : 'stroke-brand-600'}`}
                  />
                )}
              </svg>
              {full ? <Icon name="check" size={15} strokeWidth={3} className={on ? '' : 'text-brand-600'} /> : <span className="num text-[13px]">{m.period}</span>}
            </span>
            <span className={m.period === now && !on ? 'text-ink-900 underline decoration-accent-500 decoration-2 underline-offset-4' : ''}>{mon}</span>
          </button>
        )
      })}
    </div>
  )
}
