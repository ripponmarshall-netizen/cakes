import type { Contribution, Member, Partner, Payout } from './types'

/*
 * All partner maths lives here as pure functions so it can be unit-tested.
 * Money is summed in integer cents to avoid floating-point drift, then returned
 * in dollars. Hands are counted internally in halves (1 hand = 2 halves).
 *
 * Model (rotating draw):
 *   - Each hand pays `hand_amount` every month for `term_months` months; a half
 *     hand pays half.
 *   - Each hand draws once. A draw is worth hand_amount × term_months (gross);
 *     the banker's fee comes out of that, the member receives the rest (net).
 *     Two half hands share one draw slot and each get half of it.
 *   - Draw slots are spaced by cumulative weight: the slot that brings the
 *     running total to W halves (out of H) draws in month ceil(W·T/H). With
 *     T = hands that's one draw a month (the classic partner), and collections
 *     always cover the draws due, as long as everyone pays.
 *   - Months marked "no draw" still collect but pay nobody: the draws are
 *     spread the same way over the D months that do draw (month number
 *     ceil(W·D/H) among them). Draws stay hand × T. Where the gaps are decides
 *     whether the pot covers each draw; projectedShortfall says when it won't.
 *   - Voided records are ignored everywhere. A replaced member's money counts
 *     toward whoever bought their hand ("buyout"); after a "refund" the new
 *     member starts from scratch.
 */

export const toCents = (n: number | string | null | undefined): number => {
  const v = Number(n)
  return Number.isFinite(v) ? Math.round(v * 100) : 0
}
const dollars = (cents: number): number => cents / 100

// ─── Records ────────────────────────────────────────────────────────────────

export const isLive = (r: { voided_at?: string | null }): boolean => !r.voided_at
export const isDraw = (p: Pick<Payout, 'kind'>): boolean => p.kind !== 'refund'
export const isActive = (m: Pick<Member, 'replaced_by'>): boolean => !m.replaced_by
export const handsOf = (m: Pick<Member, 'hands'>): number => Number(m.hands) || 0
const halvesOf = (m: Pick<Member, 'hands'>): number => Math.max(0, Math.round(handsOf(m) * 2))

const byCreated = <T extends { created_at: string }>(a: T, b: T) => a.created_at.localeCompare(b.created_at)

/**
 * Who holds each member's money now: follows "bought the hand" replacements to
 * the current holder. Members who left with a refund (or never left) own themselves.
 */
export function ownerResolver(members: Member[]): (memberId: string) => string {
  const byId = new Map(members.map((m) => [m.id, m]))
  const cache = new Map<string, string>()
  return (id) => {
    const hit = cache.get(id)
    if (hit) return hit
    let cur = id
    const seen = new Set<string>()
    for (;;) {
      const m = byId.get(cur)
      if (!m || !m.replaced_by || m.transfer_mode !== 'buyout' || seen.has(cur)) break
      seen.add(cur)
      cur = m.replaced_by
    }
    cache.set(id, cur)
    return cur
  }
}

/**
 * Who sits in each member's draw seat now: follows every replacement (buy-out
 * or refund) to the active member. replace_member hands the old member's slots
 * to the new one, so a stale id in the stored order still means that seat.
 */
function seatHolder(members: Member[]): (memberId: string) => string {
  const byId = new Map(members.map((m) => [m.id, m]))
  return (id) => {
    let cur = id
    const seen = new Set<string>()
    for (;;) {
      const m = byId.get(cur)
      if (!m || !m.replaced_by || seen.has(cur)) return cur
      seen.add(cur)
      cur = m.replaced_by
    }
  }
}

/**
 * When a member's seat was first taken: their own join time, or that of the
 * member they replaced. Keeps a replacement in the old member's place even if
 * the draw order was never saved.
 */
function seatJoined(members: Member[]): (m: Member) => string {
  const predecessor = new Map(members.filter((m) => m.replaced_by).map((m) => [m.replaced_by as string, m]))
  return (m) => {
    let earliest = m.created_at
    const seen = new Set<string>()
    for (let p = predecessor.get(m.id); p && !seen.has(p.id); p = predecessor.get(p.id)) {
      seen.add(p.id)
      if (p.created_at < earliest) earliest = p.created_at
    }
    return earliest
  }
}

// ─── Dates & periods ────────────────────────────────────────────────────────

function parseIsoDate(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m: m - 1, d }
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate()
}

/** Calendar date on which a period (1-based) starts. Day is clamped for short months. */
export function periodStartDate(startIso: string, period: number): Date {
  const { y, m, d } = parseIsoDate(startIso)
  const monthIndex = m + (period - 1)
  const year = y + Math.floor(monthIndex / 12)
  const month = ((monthIndex % 12) + 12) % 12
  return new Date(year, month, Math.min(d, daysInMonth(year, month)))
}

/**
 * Which period `today` falls in. 1 = first month. Can be ≤ 0 (not started) or
 * > term (finished) — callers clamp as needed.
 */
export function rawCurrentPeriod(startIso: string, today: Date = new Date()): number {
  const { y, m } = parseIsoDate(startIso)
  let period = (today.getFullYear() - y) * 12 + (today.getMonth() - m) + 1
  if (today < periodStartDate(startIso, period)) period -= 1
  return period
}

export type PartnerStatus = 'upcoming' | 'active' | 'complete'

// ─── Partner terms ──────────────────────────────────────────────────────────

export interface Terms {
  hand: number // per hand, per month
  grossPerDraw: number
  feePerDraw: number
  netPerDraw: number
}

type TermsInput = Pick<Partner, 'hand_amount' | 'term_months' | 'fee_type' | 'fee_value'>

function termsCents(p: TermsInput) {
  const hand = toCents(p.hand_amount)
  const gross = hand * p.term_months
  const fee =
    p.fee_type === 'percent'
      ? Math.round((gross * Math.min(Number(p.fee_value) || 0, 100)) / 100)
      : Math.min(toCents(p.fee_value), gross)
  return { hand, gross, fee, net: gross - fee }
}

/** A half hand's draw is half the gross and half the fee. */
function shareCents(t: ReturnType<typeof termsCents>, half: boolean) {
  if (!half) return { gross: t.gross, fee: t.fee, net: t.net }
  const gross = Math.round(t.gross / 2)
  const fee = Math.round(t.fee / 2)
  return { gross, fee, net: gross - fee }
}

export function partnerTerms(p: TermsInput): Terms {
  const c = termsCents(p)
  return {
    hand: dollars(c.hand),
    grossPerDraw: dollars(c.gross),
    feePerDraw: dollars(c.fee),
    netPerDraw: dollars(c.net),
  }
}

/** Monthly amount for a number of hands, in dollars (half hands round to the cent). */
export function monthlyFor(p: Pick<Partner, 'hand_amount'>, hands: number): number {
  return dollars(Math.round((toCents(p.hand_amount) * Math.round(hands * 2)) / 2))
}

// ─── Draw order ─────────────────────────────────────────────────────────────

/** One draw slot: a full hand (one id) or a shared slot of up to two half hands. */
export interface SlotSpec {
  ids: string[]
  half: boolean
}

export function parseEntry(entry: string): SlotSpec {
  if (!entry.includes('|')) return { ids: [entry], half: false }
  return { ids: entry.split('|').filter(Boolean).slice(0, 2), half: true }
}

export function serializeSpec(s: SlotSpec): string {
  if (!s.half) return s.ids[0]
  return s.ids.length >= 2 ? `${s.ids[0]}|${s.ids[1]}` : `${s.ids[0]}|`
}

/**
 * The stored draw order, reconciled with the current (active) members and their
 * hands: stale ids and surplus hands are dropped, missing hands are appended in
 * the order members joined, and half hands are paired into shared slots.
 */
export function effectiveDrawOrder(members: Member[], stored: string[]): SlotSpec[] {
  const active = members.filter(isActive)
  const remaining = new Map(active.map((m) => [m.id, halvesOf(m)]))
  const left = (id: string) => remaining.get(id) ?? 0
  const holder = seatHolder(members)
  const specs: SlotSpec[] = []

  for (const raw of stored ?? []) {
    const parsed = parseEntry(raw)
    // A replaced member's seat belongs to whoever took over; ids of members
    // who were removed drop out.
    const ids = [...new Set(parsed.ids.map(holder))]
    const s = { ...parsed, ids: ids.filter((id) => remaining.has(id)) }
    if (s.ids.length === 0) continue
    if (!s.half) {
      const id = s.ids[0]
      const r = left(id)
      if (r >= 2) {
        specs.push({ ids: [id], half: false })
        remaining.set(id, r - 2)
      } else if (r === 1) {
        specs.push({ ids: [id], half: true }) // went down to a half hand
        remaining.set(id, 0)
      }
      continue
    }
    if (s.ids.length === 1) {
      const id = s.ids[0]
      const r = left(id)
      if (r % 2 === 1) {
        specs.push({ ids: [id], half: true })
        remaining.set(id, r - 1)
      } else if (r >= 2) {
        specs.push({ ids: [id], half: false }) // went up to a whole hand
        remaining.set(id, r - 2)
      }
      continue
    }
    const kept: string[] = []
    for (const id of s.ids) {
      const r = left(id)
      if (r % 2 === 1) {
        kept.push(id)
        remaining.set(id, r - 1)
      }
    }
    if (kept.length) specs.push({ ids: kept, half: true })
  }

  // Two lone halves always share one draw: merge strays left by members who changed or left.
  for (;;) {
    const lones = specs.filter((s) => s.half && s.ids.length === 1)
    if (lones.length < 2) break
    lones[0].ids.push(lones[1].ids[0])
    specs.splice(specs.indexOf(lones[1]), 1)
  }

  // Append missing hands in join order (a replacement keeps the seat it took
  // over); a new half pairs with any waiting half.
  const joined = seatJoined(members)
  const bySeat = (a: Member, b: Member) => joined(a).localeCompare(joined(b)) || byCreated(a, b)
  for (const m of [...active].sort(bySeat)) {
    let r = left(m.id)
    for (; r >= 2; r -= 2) specs.push({ ids: [m.id], half: false })
    if (r === 1) {
      const lone = specs.find((s) => s.half && s.ids.length === 1 && s.ids[0] !== m.id)
      if (lone) lone.ids.push(m.id)
      else specs.push({ ids: [m.id], half: true })
    }
  }
  return specs
}

// ─── Draw schedule ──────────────────────────────────────────────────────────

export interface DrawShare {
  slotIndex: number
  period: number
  memberId: string
  half: boolean
  handNo: number // 1 for a member's first draw, 2 for their second, …
  gross: number
  fee: number
  net: number
  payout: Payout | null
}

export interface DrawSlot {
  index: number // 0-based position in the draw order
  period: number // month this slot draws
  half: boolean // a shared slot of half hands
  shares: DrawShare[]
  done: boolean // every share paid
  locked: boolean // any share paid — can't be moved
}

/** Month (1-based) in which the slot that brings the running total to `cumulative` (out of `total`) draws. */
export function drawPeriod(cumulative: number, total: number, termMonths: number): number {
  return Math.max(1, Math.ceil((cumulative * termMonths) / total))
}

/**
 * The cycle months marked "no draw", cleaned up: whole months inside the
 * cycle, each once, in order. If every month were marked, none count (a cycle
 * needs somewhere to draw).
 */
export function noDrawMonths(p: Pick<Partner, 'term_months'> & { no_draw_months?: number[] | null }): number[] {
  const T = p.term_months
  const months = [...new Set((p.no_draw_months ?? []).map(Number))].filter((m) => Number.isInteger(m) && m >= 1 && m <= T).sort((a, b) => a - b)
  return months.length < T ? months : []
}

/** The cycle months that take draws: every month except the "no draw" ones. */
export function drawMonths(p: Pick<Partner, 'term_months'> & { no_draw_months?: number[] | null }): number[] {
  const skip = new Set(noDrawMonths(p))
  return Array.from({ length: p.term_months }, (_, i) => i + 1).filter((m) => !skip.has(m))
}

/**
 * Every draw, in order, with the payout that settled it. The database works out
 * a member's draws in a month the same way (member_draws_in_month, ledger_v5.sql)
 * to refuse a draw recorded twice: change them together.
 */
export function buildSchedule(partner: Partner, members: Member[], payouts: Payout[]): DrawSlot[] {
  const specs = effectiveDrawOrder(members, partner.draw_order ?? [])
  const t = termsCents(partner)
  const months = drawMonths(partner)
  const weight = (s: SlotSpec) => (s.half ? s.ids.length : 2)
  const total = specs.reduce((n, s) => n + weight(s), 0)
  const handCount = new Map<string, number>()
  let cumulative = 0

  const slots: DrawSlot[] = specs.map((spec, index) => {
    cumulative += weight(spec)
    const period = months[drawPeriod(cumulative, total, months.length) - 1]
    const amounts = shareCents(t, spec.half)
    const shares = spec.ids.map((memberId): DrawShare => {
      const handNo = (handCount.get(memberId) ?? 0) + 1
      handCount.set(memberId, handNo)
      return {
        slotIndex: index,
        period,
        memberId,
        half: spec.half,
        handNo,
        gross: dollars(amounts.gross),
        fee: dollars(amounts.fee),
        net: dollars(amounts.net),
        payout: null,
      }
    })
    return { index, period, half: spec.half, shares, done: false, locked: false }
  })

  // Attach payouts: first to a share of the same holder in the same month, then
  // any leftovers to that holder's earliest open shares.
  const owner = ownerResolver(members)
  const allShares = slots.flatMap((s) => s.shares)
  const leftovers: Payout[] = []
  const draws = payouts.filter((p) => isLive(p) && isDraw(p)).sort((a, b) => a.period - b.period || byCreated(a, b))
  for (const p of draws) {
    const who = owner(p.member_id)
    const share = allShares.find((s) => !s.payout && s.memberId === who && s.period === p.period)
    if (share) share.payout = p
    else leftovers.push(p)
  }
  for (const p of leftovers) {
    const who = owner(p.member_id)
    const share = allShares.find((s) => !s.payout && s.memberId === who)
    if (share) share.payout = p
  }
  for (const slot of slots) {
    slot.done = slot.shares.every((s) => s.payout)
    slot.locked = slot.shares.some((s) => s.payout)
  }
  return slots
}

/**
 * If everyone pays on time, the month the pot first can't cover the draws due
 * by then, and the most it falls short by over the cycle. Null when it always
 * covers them. A cent or two of half-hand rounding doesn't count.
 */
export function projectedShortfall(partner: Partner, members: Member[]): { period: number; short: number } | null {
  const schedule = buildSchedule(partner, members, [])
  const hand = toCents(partner.hand_amount)
  const monthly = Math.round((hand * members.filter(isActive).reduce((n, m) => n + halvesOf(m), 0)) / 2)
  let drawn = 0
  let first: number | null = null
  let worst = 0
  for (let m = 1; m <= partner.term_months; m++) {
    for (const slot of schedule) if (slot.period === m) drawn += sumCents(slot.shares, (s) => s.gross)
    const short = drawn - monthly * m
    if (short > 100) {
      first ??= m
      worst = Math.max(worst, short)
    }
  }
  return first === null ? null : { period: first, short: dollars(worst) }
}

/** The draw order as stored, from a built schedule. */
export function scheduleOrder(schedule: DrawSlot[]): string[] {
  return schedule.map((s) => serializeSpec({ ids: s.shares.map((x) => x.memberId), half: s.half }))
}

// ─── Summaries ──────────────────────────────────────────────────────────────

/** high = has drawn and is behind; watch = has drawn and still owes for later months. */
export type Risk = 'high' | 'watch' | null

export interface MemberSummary {
  member: Member
  hands: number
  monthlyDue: number
  termTotal: number // everything they'll pay over the cycle
  paid: number
  dueToDate: number
  behind: number // > 0 when they owe for months already started
  ahead: number // > 0 when they've paid in advance
  stillToPay: number
  entitlementGross: number
  entitlementFees: number
  entitlementNet: number // what they should receive in total
  receivedGross: number
  received: number // net
  toReceive: number
  /** Money the group loses if they stop paying now: drawn (gross) minus paid in, never below 0. */
  exposure: number
  risk: Risk
  shares: DrawShare[]
}

export interface FormerMember {
  member: Member
  replacedBy: Member | null
  paid: number
  received: number
  refunded: number
}

export interface PartnerSummary {
  status: PartnerStatus
  period: number // current month, clamped to 1..term (0 if not started)
  rawPeriod: number
  totalHands: number
  terms: Terms
  monthlyCollection: number
  cycleTotal: number
  collected: number
  dueToDate: number
  paidOutGross: number // draws + refunds
  paidOutNet: number // draws only, what members received
  refunds: number
  payoutsCount: number // draw shares paid
  drawsCount: number // draw shares in the cycle
  feesEarned: number
  feesProjected: number
  pot: number // cash that should physically be in the box right now
  potIfPaidUp: number // what the pot would hold if nobody were behind
  behind: number
  ahead: number
  exposure: number
  atRisk: number // members with risk 'high'
  schedule: DrawSlot[]
  nextDraw: DrawSlot | null
  members: MemberSummary[]
  former: FormerMember[]
}

const sumCents = <T>(items: T[], pick: (x: T) => number | string) =>
  items.reduce((acc, x) => acc + toCents(pick(x)), 0)

function groupBy<T>(items: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const x of items) {
    const k = key(x)
    const list = out.get(k)
    if (list) list.push(x)
    else out.set(k, [x])
  }
  return out
}

export function summarizePartner(
  partner: Partner,
  members: Member[],
  allContributions: Contribution[],
  allPayouts: Payout[],
  today: Date = new Date(),
): PartnerSummary {
  const contributions = allContributions.filter(isLive)
  const payouts = allPayouts.filter(isLive)
  const draws = payouts.filter(isDraw)
  const refunds = payouts.filter((p) => !isDraw(p))
  const T = partner.term_months
  const rawPeriod = rawCurrentPeriod(partner.start_date, today)
  const status: PartnerStatus = rawPeriod < 1 ? 'upcoming' : rawPeriod > T ? 'complete' : 'active'
  const period = Math.max(0, Math.min(rawPeriod, T))

  const t = termsCents(partner)
  const active = members.filter(isActive)
  const totalHalves = active.reduce((n, m) => n + halvesOf(m), 0)
  const schedule = buildSchedule(partner, members, payouts)
  const allShares = schedule.flatMap((s) => s.shares)
  const owner = ownerResolver(members)
  // Grouped once by who holds the money now, rather than filtered per member.
  const paidBy = groupBy(contributions, (c) => owner(c.member_id))
  const drawnBy = groupBy(draws, (p) => owner(p.member_id))
  const sharesOf = groupBy(allShares, (s) => s.memberId)

  const memberSummaries: MemberSummary[] = [...active].sort(byCreated).map((member) => {
    const monthly = Math.round((t.hand * halvesOf(member)) / 2)
    const due = monthly * period
    const paid = sumCents(paidBy.get(member.id) ?? [], (c) => c.amount)
    const mine = drawnBy.get(member.id) ?? []
    const receivedGross = sumCents(mine, (p) => p.gross)
    const received = sumCents(mine, (p) => p.net)
    const shares = sharesOf.get(member.id) ?? []
    // What they've had, plus what their open draws will bring: a fee waived or
    // changed on one draw must not alter what the next one is said to pay.
    const open = shares.filter((s) => !s.payout)
    const toCome = sumCents(open, (s) => s.net)
    const entGross = receivedGross + sumCents(open, (s) => s.gross)
    const entFee = entGross - received - toCome
    const behind = Math.max(0, due - paid)
    const exposure = Math.max(0, receivedGross - paid)
    return {
      member,
      hands: halvesOf(member) / 2,
      monthlyDue: dollars(monthly),
      termTotal: dollars(monthly * T),
      paid: dollars(paid),
      dueToDate: dollars(due),
      behind: dollars(behind),
      ahead: dollars(Math.max(0, paid - due)),
      stillToPay: dollars(Math.max(0, monthly * T - paid)),
      entitlementGross: dollars(entGross),
      entitlementFees: dollars(entFee),
      entitlementNet: dollars(entGross - entFee),
      receivedGross: dollars(receivedGross),
      received: dollars(received),
      toReceive: dollars(toCome),
      exposure: dollars(exposure),
      risk: exposure > 0 ? (behind > 0 ? 'high' : 'watch') : null,
      shares,
    }
  })

  const byId = new Map(members.map((m) => [m.id, m]))
  const former: FormerMember[] = members
    .filter((m) => !isActive(m))
    .sort(byCreated)
    .map((member) => ({
      member,
      replacedBy: byId.get(member.replaced_by ?? '') ?? null,
      paid: dollars(sumCents(contributions.filter((c) => c.member_id === member.id), (c) => c.amount)),
      received: dollars(sumCents(draws.filter((p) => p.member_id === member.id), (p) => p.net)),
      refunded: dollars(sumCents(refunds.filter((p) => p.member_id === member.id), (p) => p.gross)),
    }))

  const collected = sumCents(contributions, (c) => c.amount)
  const paidGross = sumCents(payouts, (p) => p.gross)
  const monthlyAll = Math.round((t.hand * totalHalves) / 2)
  const behind = memberSummaries.reduce((acc, m) => acc + toCents(m.behind), 0)
  const ahead = memberSummaries.reduce((acc, m) => acc + toCents(m.ahead), 0)

  return {
    status,
    period,
    rawPeriod,
    totalHands: totalHalves / 2,
    terms: partnerTerms(partner),
    monthlyCollection: dollars(monthlyAll),
    cycleTotal: dollars(monthlyAll * T),
    collected: dollars(collected),
    dueToDate: dollars(monthlyAll * period),
    paidOutGross: dollars(paidGross),
    paidOutNet: dollars(sumCents(draws, (p) => p.net)),
    refunds: dollars(sumCents(refunds, (p) => p.gross)),
    payoutsCount: allShares.filter((s) => s.payout).length,
    drawsCount: allShares.length,
    feesEarned: dollars(sumCents(payouts, (p) => p.fee)),
    // What's been taken plus what the open draws will bring, so a fee changed
    // (or waived) on a payout shows up in the total too.
    feesProjected: dollars(sumCents(payouts, (p) => p.fee) + sumCents(allShares.filter((s) => !s.payout), (s) => s.fee)),
    pot: dollars(collected - paidGross),
    potIfPaidUp: dollars(collected - paidGross + behind),
    behind: dollars(behind),
    ahead: dollars(ahead),
    exposure: dollars(memberSummaries.reduce((acc, m) => acc + toCents(m.exposure), 0)),
    atRisk: memberSummaries.filter((m) => m.risk === 'high').length,
    schedule,
    nextDraw: schedule.find((s) => !s.done) ?? null,
    members: memberSummaries,
    former,
  }
}

/** Open draw shares that start on or before `today + days` (includes overdue ones). */
export function drawsDueSoon(partner: Partner, summary: PartnerSummary, today: Date = new Date(), days = 7): DrawShare[] {
  const horizon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days)
  return summary.schedule
    .flatMap((s) => s.shares)
    .filter((s) => !s.payout && periodStartDate(partner.start_date, s.period) <= horizon)
}

// ─── One month at a time ────────────────────────────────────────────────────

export type PeriodStatus = 'paid' | 'partial' | 'unpaid'

export interface PeriodRow {
  member: Member
  due: number
  /** What was recorded for this month, even if it's more than was due. */
  paid: number
  /** What this month gets from money paid over the top of other months (see spreadExtra). */
  carried: number
  remaining: number
  status: PeriodStatus
  entries: Contribution[] // live payments, including any made before a buy-out
  voided: Contribution[]
}

/**
 * Someone who hands over two months at once is often recorded under one of
 * them. What's over the top of a month fills their other months, oldest gap
 * first, so nobody is asked for (or ticked off for) the same money twice.
 * Takes cents recorded per month; returns the cents each month gets this way.
 */
function spreadExtra(recorded: Map<number, number>, due: number, termMonths: number): Map<number, number> {
  let extra = 0
  for (const [p, cents] of recorded) extra += p > termMonths ? cents : Math.max(0, cents - due)
  const out = new Map<number, number>()
  for (let p = 1; p <= termMonths && extra > 0; p++) {
    const take = Math.min(extra, Math.max(0, due - (recorded.get(p) ?? 0)))
    if (take > 0) out.set(p, take)
    extra -= take
  }
  return out
}

export function periodRows(
  partner: Partner,
  members: Member[],
  contributions: Contribution[],
  period: number,
): PeriodRow[] {
  const hand = toCents(partner.hand_amount)
  const owner = ownerResolver(members)
  const byOwner = groupBy(contributions, (c) => owner(c.member_id))
  return members
    .filter(isActive)
    .sort(byCreated)
    .map((member) => {
      const theirs = byOwner.get(member.id) ?? []
      const all = theirs.filter((c) => c.period === period).sort(byCreated)
      const entries = all.filter(isLive)
      const due = Math.round((hand * halvesOf(member)) / 2)
      const paid = sumCents(entries, (c) => c.amount)
      const recorded = new Map<number, number>()
      for (const c of theirs) if (isLive(c)) recorded.set(c.period, (recorded.get(c.period) ?? 0) + toCents(c.amount))
      const carried = spreadExtra(recorded, due, partner.term_months).get(period) ?? 0
      return {
        member,
        due: dollars(due),
        paid: dollars(paid),
        carried: dollars(carried),
        remaining: dollars(Math.max(0, due - paid - carried)),
        status: paid + carried >= due ? 'paid' : paid + carried > 0 ? 'partial' : 'unpaid',
        entries,
        voided: all.filter((c) => !isLive(c)),
      }
    })
}

/**
 * What a member owes, month by month, for months already started — oldest
 * first, capped at their overall arrears (so paying ahead in a later month
 * still counts). Used to take arrears out of a draw.
 */
export function arrearsByPeriod(
  partner: Partner,
  members: Member[],
  contributions: Contribution[],
  memberId: string,
  upToPeriod: number,
): { period: number; amount: number }[] {
  const T = Math.min(upToPeriod, partner.term_months)
  const member = members.find((m) => m.id === memberId)
  if (!member || !isActive(member)) return []
  const owner = ownerResolver(members)
  // One pass over the payments: what they paid for each month, and in all.
  const paidIn = new Map<number, number>()
  let paidTotal = 0
  for (const c of contributions) {
    if (!isLive(c) || owner(c.member_id) !== memberId) continue
    const cents = toCents(c.amount)
    paidTotal += cents
    paidIn.set(c.period, (paidIn.get(c.period) ?? 0) + cents)
  }
  const due = Math.round((toCents(partner.hand_amount) * halvesOf(member)) / 2)
  const extra = spreadExtra(paidIn, due, partner.term_months)
  const months: { period: number; cents: number }[] = []
  let dueTotal = 0
  for (let p = 1; p <= T; p++) {
    dueTotal += due
    const gap = due - (paidIn.get(p) ?? 0) - (extra.get(p) ?? 0)
    if (gap > 0) months.push({ period: p, cents: gap })
  }
  // Payments for any month (including ahead) count against the arrears.
  let budget = Math.max(0, dueTotal - paidTotal)
  if (budget === 0) return []
  const out: { period: number; amount: number }[] = []
  for (const m of months) {
    if (budget <= 0) break
    const take = Math.min(m.cents, budget)
    out.push({ period: m.period, amount: dollars(take) })
    budget -= take
  }
  return out
}

/**
 * The arrears payments that were taken out of a draw. They only happened
 * because the draw did, so voiding it has to void them too. record_payout
 * saves them all in one transaction, which gives them the same created_at; the
 * note is the fallback for rows still being swapped for the server's copy.
 */
export function deductionsOf(payout: Payout, contributions: Contribution[]): Contribution[] {
  const taken = contributions.filter((c) => isLive(c) && c.method === 'deduction' && c.member_id === payout.member_id)
  const together = taken.filter((c) => c.created_at === payout.created_at)
  if (together.length) return together
  return taken.filter((c) => c.paid_on === payout.paid_on && c.note === deductionNote(payout.period))
}

export const deductionNote = (period: number): string => `Taken from month ${period} draw`

// ─── Reordering ─────────────────────────────────────────────────────────────

/** Moves entry `from` to `to` and returns the new draw order. */
export function moveSlot(order: string[], from: number, to: number): string[] {
  const next = [...order]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/**
 * Shuffles only the slots nobody has drawn from yet, keeping paid draws where
 * they are. Slots only trade places with slots of the same weight (a lone half
 * hand weighs half a draw), so the running total in front of every paid draw
 * stays the same and no paid draw changes month.
 */
export function shuffleUnpaid(schedule: DrawSlot[], random: () => number = Math.random): string[] {
  const order = scheduleOrder(schedule)
  const weight = (s: DrawSlot) => (s.half ? s.shares.length : 2)
  const classes = groupBy(
    schedule.filter((s) => !s.locked),
    (s) => String(weight(s)),
  )
  for (const slots of classes.values()) {
    const open = slots.map((s) => s.index)
    const entries = open.map((i) => order[i])
    for (let i = entries.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[entries[i], entries[j]] = [entries[j], entries[i]]
    }
    open.forEach((slotIndex, k) => {
      order[slotIndex] = entries[k]
    })
  }
  return order
}

// ─── The whole cycle at a glance ────────────────────────────────────────────

export interface CycleMonth {
  period: number
  due: number
  /** What's in for this month, counting nobody for more than their share. */
  paid: number
  /** paid ÷ due, 0 to 1. */
  share: number
  paidCount: number
  memberCount: number
  draws: DrawShare[]
}

/** Every month of the cycle: how much of it is in, and who draws. */
export function cycleMonths(partner: Partner, members: Member[], contributions: Contribution[], summary: PartnerSummary): CycleMonth[] {
  return Array.from({ length: partner.term_months }, (_, i) => {
    const period = i + 1
    const rows = periodRows(partner, members, contributions, period)
    const due = sumCents(rows, (r) => r.due)
    const paid = sumCents(rows, (r) => r.due - r.remaining)
    return {
      period,
      due: dollars(due),
      paid: dollars(paid),
      share: due > 0 ? paid / due : 0,
      paidCount: rows.filter((r) => r.status === 'paid').length,
      memberCount: rows.length,
      draws: summary.schedule.filter((s) => s.period === period).flatMap((s) => s.shares),
    }
  })
}

/**
 * How one member stands for one month:
 * paid; part = some of it is in and the rest is owed; due = this month's, not in
 * yet; missed = an earlier month's, still owed; covered = not paid for this
 * month, but money paid for other months makes up for it; later = not started.
 */
export type CellState = 'paid' | 'part' | 'due' | 'missed' | 'covered' | 'later'

export interface GridCell {
  period: number
  state: CellState
  due: number
  paid: number
}

export interface GridRow {
  member: Member
  cells: GridCell[]
}

/** Members down the side, months across: who has paid what. `rawPeriod` is the month it is now (see rawCurrentPeriod). */
export function paymentGrid(partner: Partner, members: Member[], contributions: Contribution[], rawPeriod: number): GridRow[] {
  const T = partner.term_months
  const byMember = new Map<string, GridCell[]>()
  const order: Member[] = []
  const owes = new Map<string, Set<number>>()
  for (let period = 1; period <= T; period++) {
    for (const r of periodRows(partner, members, contributions, period)) {
      const id = r.member.id
      if (!byMember.has(id)) {
        byMember.set(id, [])
        order.push(r.member)
        owes.set(id, new Set(arrearsByPeriod(partner, members, contributions, id, Math.max(0, rawPeriod)).map((a) => a.period)))
      }
      let state: CellState
      if (r.status === 'paid') state = r.paid > 0 || r.due === 0 ? 'paid' : 'covered'
      else if (period > rawPeriod) state = r.status === 'partial' ? 'part' : 'later'
      else if (!owes.get(id)!.has(period)) state = 'covered'
      else if (r.status === 'partial') state = 'part'
      else state = period === rawPeriod ? 'due' : 'missed'
      byMember.get(id)!.push({ period, state, due: r.due, paid: dollars(toCents(r.paid) + toCents(r.carried)) })
    }
  }
  return order.map((member) => ({ member, cells: byMember.get(member.id)! }))
}

export interface PotMonth {
  period: number
  state: 'past' | 'now' | 'ahead'
  /** Money recorded for this month: payments made for it, and its draws. What's already in (or out) for later months counts in the current one. */
  in: number
  out: number
  /** Still expected, if everyone pays up and every draw is paid in its month. */
  toCome: number
  toPay: number
  /** The pot at the end of the month: what it was for past months, what's expected from this one on. */
  balance: number
}

export interface PotTimeline {
  months: PotMonth[]
  /** The deepest the expected pot goes below zero from here on, and when. Null when it never does. */
  short: { period: number; amount: number } | null
}

/**
 * The pot month by month. Payments and draws count in the month they were for,
 * as on the calendar, not the day they were typed in: a banker who starts using
 * the app part-way through a cycle records the first months in one sitting, and
 * going by dates would show those draws leaving an empty pot. Anything recorded
 * for a month still to come is already in the box, so it counts in this one, and
 * the running total up to now is exactly `summary.pot`. From this
 * month on it assumes everyone pays: arrears are expected this month, then each
 * month's dues (less anything already paid ahead), and draws go out on time.
 */
export function potTimeline(partner: Partner, allContributions: Contribution[], allPayouts: Payout[], summary: PartnerSummary): PotTimeline {
  const T = partner.term_months
  const now = summary.status === 'upcoming' ? 0 : summary.period
  const monthOf = (period: number) => String(Math.min(Math.max(period, 1), now))
  const cameIn = groupBy(allContributions.filter(isLive), (c) => monthOf(c.period))
  const wentOut = groupBy(allPayouts.filter(isLive), (p) => monthOf(p.period))
  const open = summary.schedule.flatMap((s) => s.shares).filter((s) => !s.payout)
  // What each member must still pay to be square at the end of month m.
  const needed = (m: number) =>
    m < Math.max(now, 1) ? 0 : summary.members.reduce((n, x) => n + Math.max(0, toCents(x.monthlyDue) * m - toCents(x.paid)), 0)

  // Before the cycle starts, anything already paid is simply in the pot.
  let balance = sumCents(cameIn.get('0') ?? [], (c) => c.amount) - sumCents(wentOut.get('0') ?? [], (p) => p.gross)
  let short: PotTimeline['short'] = null
  const months = Array.from({ length: T }, (_, i): PotMonth => {
    const period = i + 1
    const inC = sumCents(cameIn.get(String(period)) ?? [], (c) => c.amount)
    const outC = sumCents(wentOut.get(String(period)) ?? [], (p) => p.gross)
    const toCome = period < now ? 0 : needed(period) - needed(period - 1)
    const toPay = period < now ? 0 : sumCents(open.filter((s) => (period === now ? s.period <= now : s.period === period)), (s) => s.gross)
    balance += inC - outC + toCome - toPay
    // A cent or two of half-hand rounding isn't a shortfall.
    if (period >= now && balance < -100 && (!short || -balance > toCents(short.amount))) short = { period, amount: dollars(-balance) }
    return {
      period,
      state: period < now ? 'past' : period === now ? 'now' : 'ahead',
      in: dollars(inC),
      out: dollars(outC),
      toCome: dollars(toCome),
      toPay: dollars(toPay),
      balance: dollars(balance),
    }
  })
  return { months, short }
}

// ─── What to do next ────────────────────────────────────────────────────────

/**
 * The one thing most worth doing now.
 * draw: a draw is due and the pot can cover it (or nobody owes, so waiting won't help).
 * collect: members owe; `waiting` is a due draw the pot can't cover until they pay.
 */
export type NowTask =
  | { kind: 'empty' }
  | { kind: 'draw'; share: DrawShare; overdue: boolean }
  | { kind: 'collect'; behind: MemberSummary[]; waiting: DrawShare | null }
  | { kind: 'finished' }
  | { kind: 'upcoming' }
  | { kind: 'clear' }

export function nowTask(summary: PartnerSummary): NowTask {
  if (summary.members.length === 0) return { kind: 'empty' }
  const next = summary.nextDraw
  const share = next && next.period <= summary.rawPeriod ? next.shares.find((s) => !s.payout) : undefined
  const behind = summary.members
    .filter((m) => m.behind > 0)
    .sort((a, b) => Number(b.risk === 'high') - Number(a.risk === 'high') || b.behind - a.behind)
  if (share) {
    // Their own arrears can come out of the draw itself.
    const owes = summary.members.find((m) => m.member.id === share.memberId)?.behind ?? 0
    const covered = toCents(summary.pot) + toCents(owes) >= toCents(share.gross)
    if (covered || behind.length === 0) return { kind: 'draw', share, overdue: share.period < summary.rawPeriod }
  }
  if (behind.length > 0) return { kind: 'collect', behind, waiting: share ?? null }
  if (summary.status === 'complete') return { kind: 'finished' }
  return { kind: summary.status === 'upcoming' ? 'upcoming' : 'clear' }
}

export interface NextPayment {
  member: Member
  /** The month their next payment goes to: the oldest one they owe, else the first not fully paid. */
  period: number
  remaining: number
  /** It's for a month that has already started. */
  owed: boolean
}

/** Whose money to expect next, and for which month: those who owe first. Members paid up for the whole cycle are left out. */
export function nextPayments(partner: Partner, members: Member[], contributions: Contribution[], summary: PartnerSummary): NextPayment[] {
  const out: NextPayment[] = []
  for (const row of paymentGrid(partner, members, contributions, summary.rawPeriod)) {
    const cell =
      row.cells.find((c) => c.period <= summary.rawPeriod && (c.state === 'part' || c.state === 'due' || c.state === 'missed')) ??
      row.cells.find((c) => c.period > summary.rawPeriod && c.state !== 'paid' && c.state !== 'covered')
    if (cell) out.push({ member: row.member, period: cell.period, remaining: dollars(toCents(cell.due) - toCents(cell.paid)), owed: cell.period <= summary.rawPeriod })
  }
  return out.sort((a, b) => Number(b.owed) - Number(a.owed) || a.period - b.period)
}
