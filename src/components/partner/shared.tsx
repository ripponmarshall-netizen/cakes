import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { formatMoney, formatMoneyShort } from '../../lib/format'
import type { CashCount, Contribution, Member, Partner, Payout, Reminder } from '../../lib/types'
import type { PartnerSummary } from '../../lib/calc'
import { AnimatedMoney } from '../ui/AnimatedMoney'

/** Everything a partner tab needs. */
export interface PartnerCtx {
  partner: Partner
  members: Member[]
  contributions: Contribution[]
  payouts: Payout[]
  reminders: Reminder[]
  cashCounts: CashCount[]
  summary: PartnerSummary
  refresh: () => Promise<void>
}

/** When a member was last sent a WhatsApp reminder, if ever. */
export function lastReminded(reminders: Reminder[], memberId: string): string | null {
  let last: string | null = null
  for (const r of reminders) if (r.member_id === memberId && r.kind === 'reminder' && (!last || r.created_at > last)) last = r.created_at
  return last
}

/** A heading over a ruled list, with a total or an action opposite. */
export function SectionHead({ title, right, className = '' }: { title: string; right?: ReactNode; className?: string }) {
  return (
    <div className={`flex min-h-[2.25rem] items-center justify-between gap-4 pb-2.5 ${className}`}>
      <h2 className="title text-[20px]">{title}</h2>
      {right && <div className="num shrink-0 text-[14px] text-ink-500">{right}</div>}
    </div>
  )
}

/** Label on the left, figure on the right: the way a statement sets out sums. */
export function Line({ label, value, sub, tone, strong }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad'; strong?: boolean }) {
  const color = tone === 'good' ? 'text-ok-700' : tone === 'bad' ? 'text-rose-600' : 'text-ink-900'
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className={strong ? 'font-semibold text-ink-900' : 'text-ink-600'}>{label}</dt>
      <dd className="text-right">
        <span className={`fig ${color} ${strong ? 'text-[18px]' : 'text-[16px]'}`}>{value}</span>
        {sub && <span className="num block text-[13px] text-ink-500">{sub}</span>}
      </dd>
    </div>
  )
}

export interface Stat {
  label: string
  value: number
  /** A line under the figure, given the same way of writing amounts as the figure. */
  sub?: (money: (n: number) => string) => string
}

/**
 * Three small figures, a white tile each. When a full amount doesn't fit its
 * tile they all switch to the short form (J$12.8M) together, rather than being
 * cut off.
 */
export function Stats({ stats }: { stats: Stat[] }) {
  const row = useRef<HTMLDListElement>(null)
  const probe = useRef<HTMLDivElement>(null)
  const [short, setShort] = useState(false)

  useLayoutEffect(() => {
    const measure = () => {
      const cell = row.current?.querySelector('dd')
      if (cell && probe.current) setShort(probe.current.offsetWidth > cell.clientWidth)
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (row.current) ro.observe(row.current)
    // The widest full amount too: it changes with the figures and when the typeface arrives.
    if (probe.current) ro.observe(probe.current)
    return () => ro.disconnect()
  }, [])

  const money = short ? formatMoneyShort : formatMoney
  const figure = 'text-[17px] max-[374px]:text-[16px]'
  const under = 'num mt-0.5 block truncate text-[12.5px] text-ink-500'
  return (
    <dl ref={row} className="relative grid grid-cols-3 gap-2">
      {stats.map((s) => (
        <div key={s.label} className="min-w-0 rounded-[20px] bg-well px-3.5 py-3">
          <dt className="truncate text-[13px] text-ink-500">{s.label}</dt>
          <dd className="mt-0.5 min-w-0 whitespace-nowrap">
            {short ? <span className={`fig ${figure} text-ink-900`}>{money(s.value)}</span> : <AnimatedMoney value={s.value} className={`${figure} text-ink-900`} />}
          </dd>
          {s.sub && <dd className={under}>{s.sub(money)}</dd>}
        </div>
      ))}
      {/* The full amounts, unseen, to measure against. */}
      <div ref={probe} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 w-max">
        {stats.map((s) => (
          <span key={s.label} className={`fig block ${figure}`}>
            {formatMoney(s.value)}
          </span>
        ))}
      </div>
    </dl>
  )
}

/** How much of something is in, as a plain bar. The figures are always in text beside it. */
export function ProgressTrack({ value, label }: { value: number; label: string }) {
  const share = Math.max(0, Math.min(1, value || 0))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-ink-100">
      <div className="grow-x h-full">
        <div className="h-full origin-left rounded-full bg-brand-600 transition-transform duration-700 ease-glide" style={{ transform: `translateX(${(share - 1) * 100}%)` }} />
      </div>
    </div>
  )
}

/** The big heading a tab's page opens with, and what goes beside it. */
export function PageHead({ title, faint, sub, right }: { title: string; faint?: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex min-h-[2.75rem] items-center justify-between gap-3 pb-4">
      <div className="min-w-0">
        <h2 className="title truncate text-[clamp(22px,7vw,28px)]">
          {title}
          {faint && <span className="text-ink-300"> {faint}</span>}
        </h2>
        {sub && <p className="num mt-0.5 text-[14px] text-ink-500">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  )
}

/** A white round button, as on a planner's header. */
export function RoundButton({ label, className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`tap relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-well text-ink-900 disabled:pointer-events-none disabled:text-ink-300 ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
