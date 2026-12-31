import { useEffect, useRef } from 'react'
import type { CycleMonth } from '../../lib/calc'
import { periodLabel } from '../../lib/format'

/** The cycle as a row of rings, like the days of a week: each fills as that month's money comes in. Tap one to open it. */
export function MonthStrip({ months, startDate, now, onOpen }: { months: CycleMonth[]; startDate: string; now: number; onOpen: (period: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = wrap.current
    const el = box?.children[Math.max(0, now - 1)] as HTMLElement | undefined
    if (box && el) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: 'instant' })
  }, [now, months.length])

  return (
    <div ref={wrap} role="group" aria-label="Months" className="no-bar relative -mx-5 flex overflow-x-auto px-3.5 sm:-mx-8 sm:px-6 lg:mx-0 lg:px-0">
      {months.map((m) => {
        const full = m.share >= 1
        const isNow = m.period === now
        const later = m.period > now
        const [mon] = periodLabel(startDate, m.period).split(' ')
        return (
          <button
            key={m.period}
            type="button"
            onClick={() => onOpen(m.period)}
            aria-label={`${periodLabel(startDate, m.period)}${isNow ? ', this month' : ''}: ${full ? 'all paid' : `${Math.floor(m.share * 100)}% paid`}`}
            className="tap flex min-w-[3.25rem] flex-1 shrink-0 basis-[14.28%] flex-col items-center gap-2 py-1"
          >
            <span className={`text-[13px] ${isNow ? 'font-bold text-ink-900' : 'font-medium text-ink-500'}`}>{mon}</span>
            <span className={`relative flex h-11 w-11 items-center justify-center rounded-full ${full ? 'bg-well' : ''}`}>
              <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="4" aria-hidden>
                <circle cx="22" cy="22" r="20" className="stroke-ink-200/70" />
                {m.share > 0 && (
                  <circle
                    cx="22"
                    cy="22"
                    r="20"
                    pathLength={1}
                    strokeDasharray={`${Math.min(1, m.share)} 1`}
                    strokeLinecap={full ? 'butt' : 'round'}
                    className={`transition-[stroke-dasharray] duration-700 ease-glide ${full && !isNow ? 'stroke-brand-200' : 'stroke-brand-600'}`}
                  />
                )}
              </svg>
              <span className={`num text-[15px] ${isNow || later ? 'font-bold text-ink-900' : 'font-semibold text-ink-500'}`}>{m.period}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
