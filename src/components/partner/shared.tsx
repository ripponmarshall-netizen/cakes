import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { formatMoney, formatMoneyShort } from '../../lib/format'
import type { CashCount, Contribution, Member, Partner, Payout, Reminder } from '../../lib/types'
import type { PartnerSummary } from '../../lib/calc'
import { AnimatedMoney } from '../ui/AnimatedMoney'
import { DotTrack } from '../ui/DotTrack'
import type { Tint } from '../ui/Avatar'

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
      <h2 className="title text-[19px] !text-blush">{title}</h2>
      {right && <div className="num shrink-0 text-[14px] text-ink-500">{right}</div>}
    </div>
  )
}

/** Label on the left, figure on the right: the way a statement sets out sums. */
export function Line({ label, value, sub, tone, strong }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad'; strong?: boolean }) {
  const color = tone === 'good' ? 'text-brand-700' : tone === 'bad' ? 'text-rose-600' : 'text-ink-900'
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
 * Three small figures in a dark panel. When the full amounts don't fit side by
 * side they all switch to the short form (J$12.8M) together, rather than being
 * cut off or run into each other. `inCard` is the panel set into the bright card.
 */
export function Stats({ stats, inCard = false }: { stats: Stat[]; inCard?: boolean }) {
  const row = useRef<HTMLDListElement>(null)
  const probe = useRef<HTMLDivElement>(null)
  const [short, setShort] = useState(false)

  useLayoutEffect(() => {
    const measure = () => setShort(!!row.current && !!probe.current && probe.current.offsetWidth > row.current.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    if (row.current) ro.observe(row.current)
    // The full amounts too: they change width with the figures and when the typeface arrives.
    if (probe.current) ro.observe(probe.current)
    return () => ro.disconnect()
  }, [])

  const money = short ? formatMoneyShort : formatMoney
  const figure = 'mt-0.5 block text-[clamp(13px,4.1vw,17px)]'
  const under = 'num mt-0.5 block text-[12.5px]'
  const strong = inCard ? 'text-white' : 'text-ink-900'
  const faint = inCard ? 'text-white/80' : 'text-ink-500'
  return (
    <div className={`rounded-2xl px-5 py-4 ${inCard ? 'bg-card-well' : 'bg-well'}`}>
      <dl ref={row} className="relative flex justify-between gap-3 whitespace-nowrap">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className={`text-[13px] ${faint}`}>{s.label}</dt>
            <dd>
              {short ? <span className={`fig ${figure} ${strong}`}>{money(s.value)}</span> : <AnimatedMoney value={s.value} className={`${figure} ${strong}`} />}
              {s.sub && <span className={`${under} ${faint}`}>{s.sub(money)}</span>}
            </dd>
          </div>
        ))}
        {/* The full amounts, unseen, to measure against. */}
        <div ref={probe} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 flex w-max gap-3">
          {stats.map((s) => (
            <div key={s.label}>
              <span className="block text-[13px]">{s.label}</span>
              <span className={`fig ${figure}`}>{formatMoney(s.value)}</span>
              {s.sub && <span className={under}>{s.sub(formatMoney)}</span>}
            </div>
          ))}
        </div>
      </dl>
    </div>
  )
}

/** How much of something is paid, as a dotted track with its knob at the mark. */
export function ProgressTrack({ value, label, tint, size }: { value: number; label: string; tint?: Tint; size?: 'sm' | 'md' }) {
  const pct = Math.round(Math.max(0, Math.min(1, value || 0)) * 100)
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <DotTrack value={value} tint={tint} size={size} />
    </div>
  )
}
