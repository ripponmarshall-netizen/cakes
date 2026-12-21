import type { ReactNode } from 'react'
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
      <h2 className="title text-[19px]">{title}</h2>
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

/** The small figures along the foot of a cover. */
export function CoverStat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-white/70">{label}</p>
      <AnimatedMoney value={value} className="mt-0.5 block text-[clamp(13px,4.1vw,17px)] text-white" />
      {sub && <p className="num mt-0.5 text-[12.5px] text-white/60">{sub}</p>}
    </div>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className="h-1.5 overflow-hidden rounded-sm bg-ink-100" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full bg-brand-600 transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
    </div>
  )
}
