import type { CycleMonth } from '../../lib/calc'
import { periodLabel } from '../../lib/format'
import { Icon } from '../ui/Icon'

/** Deeper blue, more of the month is in. */
function shade(share: number): string {
  if (share <= 0) return 'bg-raised'
  if (share < 0.5) return 'bg-brand-50'
  if (share < 1) return 'bg-brand-100'
  return 'bg-brand-200'
}

/**
 * The cycle as a calendar of months, each shaded by how much of it is in, with
 * the share written underneath so nothing rests on the colour. A banknote marks
 * the months someone draws. Tap one to see it below.
 */
export function CycleCalendar({ months, startDate, value, now, onChange }: { months: CycleMonth[]; startDate: string; value: number; now: number; onChange: (period: number) => void }) {
  return (
    <section className="panel px-3 pb-4 pt-4" aria-label="Months of the cycle">
      {/* Up to 120 months: past about four years it scrolls inside the card. */}
      <div role="group" aria-label="Month" className="grid max-h-[27rem] grid-cols-5 gap-y-3 overflow-y-auto overscroll-contain py-1">
        {months.map((m) => {
          const on = m.period === value
          const isNow = m.period === now
          const later = m.period > now
          const pct = Math.floor(m.share * 100)
          const draws = m.draws.length > 0
          const out = draws && m.draws.every((d) => d.payout)
          const [mon, yr] = periodLabel(startDate, m.period).split(' ')
          const caption = m.share >= 1 ? 'All in' : later && pct === 0 ? (isNow ? '0%' : yr) : `${pct}%`
          return (
            <button
              key={m.period}
              type="button"
              onClick={() => onChange(m.period)}
              aria-pressed={on}
              aria-label={`${periodLabel(startDate, m.period)}${isNow ? ', this month' : ''}: ${m.share >= 1 ? 'all paid' : `${pct}% paid`}${draws ? (out ? ', draw paid out' : ', someone draws') : ', no draw'}`}
              className="tap flex min-w-0 flex-col items-center gap-1.5"
            >
              <span
                className={`relative flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-full text-[16px] font-bold transition-colors duration-200 max-[359px]:h-12 max-[359px]:w-12 ${
                  on ? 'bg-brand-600 text-brand-ink' : isNow ? 'bg-primary text-primary-ink' : `${shade(m.share)} ${later && !m.share ? 'text-ink-500' : 'text-ink-900'}`
                }`}
              >
                {mon}
                {draws && (
                  <span className={`absolute -right-1.5 -top-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full ring-2 ring-well ${out ? 'bg-ink-900 text-canvas' : 'bg-raised text-ink-700'}`}>
                    <Icon name="draw" size={13} strokeWidth={2} />
                  </span>
                )}
              </span>
              <span className={`num text-[12.5px] ${isNow || on ? 'font-semibold text-ink-900' : 'text-ink-500'}`}>{caption}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-500">
        <span className="flex items-center gap-1.5">
          Less in
          {['bg-brand-50', 'bg-brand-100', 'bg-brand-200'].map((c) => (
            <span key={c} className={`h-3.5 w-3.5 rounded-full ${c}`} aria-hidden />
          ))}
          All in
        </span>
        <span className="flex items-center gap-1.5">
          <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ink-900 text-canvas">
            <Icon name="draw" size={11} strokeWidth={2} />
          </span>
          Drawn
        </span>
        <span className="flex items-center gap-1.5">
          <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-raised text-ink-700">
            <Icon name="draw" size={11} strokeWidth={2} />
          </span>
          Draw to come
        </span>
      </div>
    </section>
  )
}
