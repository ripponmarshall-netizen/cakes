import { noDrawMonths, type PartnerSummary } from './calc'
import type { Partner } from './types'

/**
 * One month of the cycle, as the ring draws it:
 * done = its draws are paid out, due = it's time and they aren't yet,
 * open = still to come, none = nobody draws.
 */
export type Segment = 'done' | 'due' | 'open' | 'none'

/** The whole cycle, a segment a month, starting at 12 o'clock. */
export function cycleSegments(partner: Partner, summary: PartnerSummary): Segment[] {
  const skipped = new Set(noDrawMonths(partner))
  return Array.from({ length: partner.term_months }, (_, i) => {
    const slots = summary.schedule.filter((s) => s.period === i + 1)
    if (slots.length === 0) return skipped.has(i + 1) || summary.schedule.length > 0 ? 'none' : 'open'
    if (slots.every((s) => s.done)) return 'done'
    return i + 1 <= summary.rawPeriod ? 'due' : 'open'
  })
}

/** The same ring from one member's side: only their own draws stand out. */
export function memberSegments(partner: Partner, shares: { period: number; payout: unknown }[]): Segment[] {
  return Array.from({ length: partner.term_months }, (_, i) => {
    const mine = shares.filter((s) => s.period === i + 1)
    return mine.length === 0 ? 'open' : mine.every((s) => s.payout) ? 'done' : 'due'
  })
}
