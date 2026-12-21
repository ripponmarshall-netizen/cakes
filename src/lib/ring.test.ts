import { describe, expect, it } from 'vitest'
import { summarizePartner } from './calc'
import { cycleSegments, memberSegments } from './ring'
import type { Member, Partner, Payout } from './types'

const partner = { id: 'p', hand_amount: 100, start_date: '2026-01-01', term_months: 4, fee_type: 'flat', fee_value: 0, draw_order: [], no_draw_months: [1] } as unknown as Partner
const members = ['a', 'b', 'c'].map((id, i) => ({ id, partner_id: 'p', name: id, hands: 1, replaced_by: null, created_at: `2026-01-01T00:00:0${i}Z` }) as Member)
const paid = { id: 'x', partner_id: 'p', member_id: 'a', period: 2, gross: 400, fee: 0, net: 400, kind: 'draw', voided_at: null, created_at: '2026-02-01T00:00:00Z' } as Payout

describe('cycleSegments', () => {
  it('marks each month by where its draw stands', () => {
    const s = summarizePartner(partner, members, [], [paid], new Date(2026, 2, 5))
    expect(cycleSegments(partner, s)).toEqual(['none', 'done', 'due', 'open'])
  })
  it('is all still to come before anyone joins', () => {
    const s = summarizePartner(partner, [], [], [], new Date(2026, 2, 5))
    expect(cycleSegments({ ...partner, no_draw_months: [] }, s)).toEqual(['open', 'open', 'open', 'open'])
  })
})

describe('memberSegments', () => {
  it('shows only that member’s draws', () => {
    expect(memberSegments(partner, [{ period: 2, payout: paid }, { period: 4, payout: null }])).toEqual(['open', 'done', 'open', 'due'])
  })
})
