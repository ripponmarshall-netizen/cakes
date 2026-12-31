import { useEffect, useMemo, useRef } from 'react'
import { paymentGrid, type CellState, type CycleMonth, type GridCell } from '../../lib/calc'
import { formatMoney, periodLabel } from '../../lib/format'
import { firstName } from '../../lib/whatsapp'
import { Icon } from '../ui/Icon'
import type { PartnerCtx } from './shared'

const words: Record<CellState, string> = {
  paid: 'Paid',
  part: 'Part paid',
  due: 'Due now',
  missed: 'Missed',
  covered: 'Paid under another month',
  later: 'To come',
}

/** Two people called Andre need more than a first name. */
function shortNames(names: string[]): string[] {
  const first = names.map(firstName)
  return names.map((n, i) => {
    if (first.filter((f) => f === first[i]).length < 2) return first[i]
    const rest = n.trim().split(/\s+/)
    return rest.length > 1 ? `${first[i]} ${rest[rest.length - 1][0]}.` : first[i]
  })
}

/** Everyone against every month, so a gap in someone's payments stands out. Each state is its own shape, not only a colour. */
export function PaymentGrid({ ctx, months, onOpen }: { ctx: PartnerCtx; months: CycleMonth[]; onOpen: (memberId: string, period: number) => void }) {
  const { partner, members, contributions, summary } = ctx
  const now = summary.rawPeriod
  const rows = useMemo(() => paymentGrid(partner, members, contributions, now), [partner, members, contributions, now])
  const names = shortNames(rows.map((r) => r.member.name))
  const used = new Set(rows.flatMap((r) => r.cells.map((c) => c.state)))
  const box = useRef<HTMLDivElement>(null)
  // A long cycle scrolls sideways: open it at this month.
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('[data-now]')
    if (box.current && el) box.current.scrollLeft = el.offsetLeft - box.current.clientWidth / 2
  }, [])

  return (
    <section className="panel py-4" aria-label="Who has paid each month">
      <div ref={box} className="no-bar relative overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-well pb-2 pl-4 pr-2 text-[12.5px] font-medium text-ink-500">
                Member
              </th>
              {months.map((m) => (
                <th
                  key={m.period}
                  scope="col"
                  data-now={m.period === now ? '' : undefined}
                  className={`min-w-[1.72rem] pb-2 text-center text-[12px] last:pr-2.5 ${m.period === now ? 'font-bold text-ink-900' : 'font-medium text-ink-500'}`}
                >
                  <span className="sr-only">{periodLabel(partner.start_date, m.period)}</span>
                  <span aria-hidden>{periodLabel(partner.start_date, m.period).slice(0, 3)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.member.id}>
                <th scope="row" className="sticky left-0 z-10 max-w-[5.5rem] truncate border-t border-line-soft bg-well py-0 pl-4 pr-2 text-[14.5px] font-semibold text-ink-900 sm:max-w-[9rem]">
                  {names[i]}
                </th>
                {r.cells.map((c) => (
                  <td key={c.period} className={`border-t border-line-soft p-0 text-center last:pr-2.5 ${c.period === now ? 'bg-raised/70' : ''}`}>
                    <button
                      type="button"
                      onClick={() => onOpen(r.member.id, c.period)}
                      aria-label={`${r.member.name}, ${periodLabel(partner.start_date, c.period)}: ${words[c.state]}${c.state === 'part' ? `, ${formatMoney(c.paid)} of ${formatMoney(c.due)}` : ''}`}
                      className="tap flex h-11 w-full items-center justify-center"
                    >
                      <Mark cell={c} />
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="sticky left-0 z-10 border-t border-line-soft bg-well pl-4 pr-2 pt-2.5 text-[12.5px] font-medium text-ink-500">
                In
              </th>
              {months.map((m) => (
                <td key={m.period} className={`num border-t border-line-soft pt-2.5 text-center text-[11.5px] last:pr-2.5 ${m.period === now ? 'font-bold text-ink-900' : 'text-ink-500'}`}>
                  {m.share > 0 || m.period <= now ? `${Math.floor(m.share * 100)}%` : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 px-4 text-[13px] text-ink-600" aria-label="What the marks mean">
        {(Object.keys(words) as CellState[])
          .filter((s) => used.has(s))
          .map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <Mark cell={{ state: s, paid: 1, due: 2, period: 0 }} /> {words[s]}
            </li>
          ))}
      </ul>
      <p className="mt-2.5 px-4 text-[13px] text-ink-500">Tap a mark to see that payment or add one.</p>
    </section>
  )
}

function Mark({ cell }: { cell: GridCell }) {
  const box = 'inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-full'
  switch (cell.state) {
    case 'paid':
      return (
        <span className={`${box} bg-brand-600 text-brand-ink`} aria-hidden>
          <Icon name="check" size={13} strokeWidth={3.4} />
        </span>
      )
    case 'part':
      // A pie of how much is in.
      return (
        <svg viewBox="0 0 22 22" className="h-[1.375rem] w-[1.375rem] shrink-0 -rotate-90" fill="none" aria-hidden>
          <circle cx="11" cy="11" r="9.75" strokeWidth="2.5" className="stroke-accent-500" />
          <circle cx="11" cy="11" r="3.25" strokeWidth="6.5" pathLength={1} strokeDasharray={`${cell.due ? Math.min(1, cell.paid / cell.due) : 0} 1`} className="stroke-accent-500" />
        </svg>
      )
    case 'due':
      return <span className={`${box} border-[2.5px] border-ink-900`} aria-hidden />
    case 'missed':
      return (
        <span className={`${box} bg-rose-50 text-rose-600 ring-[1.5px] ring-inset ring-rose-600`} aria-hidden>
          <Icon name="x" size={12} strokeWidth={3.4} />
        </span>
      )
    case 'covered':
      return (
        <span className={`${box} bg-brand-50 text-brand-700`} aria-hidden>
          <Icon name="minus" size={14} strokeWidth={3.2} />
        </span>
      )
    case 'later':
      return <span className="inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center" aria-hidden><span className="h-1.5 w-1.5 rounded-full bg-ink-200" /></span>
  }
}
