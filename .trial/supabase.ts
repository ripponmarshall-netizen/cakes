/* Trial copy only: a pretend Supabase that keeps made-up rows in memory. Nothing leaves the page. */
type Row = Record<string, any>
const uid = () => crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16))
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = new Date()
const HAND = 10000
const T = 9
const NOW = 5
// Month 5 began about three weeks ago, whatever day this is opened.
const start = new Date(today.getFullYear(), today.getMonth() - (NOW - 1), Math.min(today.getDate(), 28))
start.setDate(start.getDate() - 19)
const monthDay = (p: number, plus = 0) => {
  const d = new Date(start.getFullYear(), start.getMonth() + p - 1, start.getDate() + plus)
  return iso(d > today ? today : d)
}
export const PID = '11111111-1111-4111-8111-111111111111'
const ME = '22222222-2222-4222-8222-222222222222'
const people: [string, number, string][] = [
  ['Andre Powell', 1, '876-555-0101'],
  ['Keisha Brown', 1, '876-555-0102'],
  ['Marcia Reid', 2, '876-555-0103'],
  ['Devon Clarke', 1, '876-555-0104'],
  ['Tanya Lewis', 0.5, '876-555-0105'],
  ['Omar Grant', 0.5, '876-555-0106'],
  ['Simone Bailey', 1, '876-555-0107'],
  ['Kemar Wright', 1, '876-555-0108'],
  ['Nadine Foster', 1, ''],
]
const base = { voided_at: null, voided_by: null, void_reason: null }
const mid = (i: number) => `33333333-3333-4333-8333-3333333333${pad(i + 10)}`
const tok = (i: number) => `44444444-4444-4444-8444-4444444444${pad(i + 10)}`

function seed(): Record<string, Row[]> {
  const at = (d: string, i: number) => `${d}T15:00:${pad(i % 60)}.000Z`
  const members = people.map(([name, hands, phone], i) => ({
    id: mid(i), partner_id: PID, name, hands, phone: phone || null, notes: null, share_token: tok(i),
    replaced_by: null, left_on: null, transfer_mode: null, created_at: at(iso(start), i),
  }))
  const contributions: Row[] = []
  // What isn't fully paid: [member, month] -> share of it that is.
  const gaps: Record<string, number> = { '3:4': 0, '3:5': 0, '1:5': 0.6, '6:5': 0, '8:5': 0 }
  for (let p = 1; p <= NOW; p++)
    people.forEach(([, hands], i) => {
      const share = gaps[`${i}:${p}`] ?? 1
      if (!share) return
      const d = monthDay(p, (i * 3 + p) % 12)
      contributions.push({ id: uid(), partner_id: PID, member_id: mid(i), period: p, amount: HAND * hands * share, paid_on: d, method: ['cash', 'lynk', 'transfer'][(i + p) % 3], ref: null, note: null, ...base, created_at: at(d, i) })
    })
  contributions.push({ id: uid(), partner_id: PID, member_id: mid(0), period: 6, amount: HAND, paid_on: iso(today), method: 'lynk', ref: null, note: null, ...base, created_at: at(iso(today), 1) })
  const order = [mid(2), mid(3), `${mid(4)}|${mid(5)}`, mid(7), mid(1), mid(0), mid(2), mid(6), mid(8)]
  const gross = HAND * T
  const pay = (i: number, p: number, g: number, fee: number): Row => {
    const d = monthDay(p, 13)
    return { id: uid(), partner_id: PID, member_id: mid(i), period: p, gross: g, fee, net: g - fee, kind: 'draw', method: 'cash', ref: null, paid_on: d, note: null, ...base, created_at: at(d, i) }
  }
  const payouts = [pay(2, 2, gross, 2000), pay(3, 3, gross, 2000), pay(4, 4, gross / 2, 1000), pay(5, 4, gross / 2, 1000)]
  return {
    partners: [{
      id: PID, name: 'Sample Partner', hand_amount: HAND, start_date: iso(start), term_months: T, fee_type: 'flat', fee_value: 2000, draw_order: order,
      no_draw_months: [1], share_schedule: true, pay_details: 'Lynk @samplebanker', notes: null, created_at: at(iso(start), 0), updated_at: at(iso(start), 0),
    }],
    members, contributions, payouts,
    reminders: [], cash_counts: [],
    profiles: [{ id: ME, display_name: 'Banker', created_at: at(iso(start), 0) }],
    audit_log: [],
  }
}

let db = seed()
const state = { offline: false, refuse: false }
const listeners = new Set<() => void>()
let auditId = 0
const log = (table_name: string, action: string, old_row: Row | null, new_row: Row | null) =>
  db.audit_log.push({ id: ++auditId, at: new Date().toISOString(), actor: ME, partner_id: (new_row ?? old_row)?.partner_id ?? (new_row ?? old_row)?.id, table_name, row_id: (new_row ?? old_row)?.id, action, old_row, new_row })
const changed = () => setTimeout(() => listeners.forEach((l) => l()), 30)
const NET = { message: 'TypeError: Load failed' }

/* The page is a frame that can't really lose its signal, so the switch stands in for it. */
Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !state.offline })
export const trial = {
  state,
  setOffline(on: boolean) {
    state.offline = on
    window.dispatchEvent(new Event(on ? 'offline' : 'online'))
  },
  /** The next draw recorded is refused, as when another banker got there first. */
  refuseNext() {
    state.refuse = true
  },
  statementLink: () => `#/s/${tok(3)}`,
}
;(window as any).trial = trial

class Query implements PromiseLike<any> {
  private filters: ((r: Row) => boolean)[] = []
  private op: { kind: string; rows?: Row[]; patch?: Row } = { kind: 'select' }
  private one = false
  private span: [number, number] | null = null
  private sorts: [string, boolean][] = []
  constructor(private table: string) {}
  select() { return this }
  insert(v: Row | Row[]) { this.op = { kind: 'insert', rows: [v].flat() }; return this }
  upsert(v: Row | Row[]) { this.op = { kind: 'upsert', rows: [v].flat() }; return this }
  update(patch: Row) { this.op = { kind: 'update', patch }; return this }
  delete() { this.op = { kind: 'delete' }; return this }
  eq(k: string, v: any) { this.filters.push((r) => r[k] === v); return this }
  is(k: string, v: any) { this.filters.push((r) => (r[k] ?? null) === v); return this }
  order(k: string, o?: { ascending?: boolean }) { this.sorts.push([k, o?.ascending !== false]); return this }
  range(a: number, b: number) { this.span = [a, b]; return this }
  limit(n: number) { this.span = [0, n - 1]; return this }
  single() { this.one = true; return this }
  maybeSingle() { this.one = true; return this }
  private run() {
    if (state.offline) return { data: null, error: NET, status: 0 }
    const t = (db[this.table] ??= [])
    const hit = (r: Row) => this.filters.every((f) => f(r))
    const { kind, rows, patch } = this.op
    let out: Row[] = []
    if (kind === 'select') out = t.filter(hit)
    else if (kind === 'insert' || kind === 'upsert') {
      for (const r of rows!) {
        if (r.id && t.some((x) => x.id === r.id)) continue
        const row = { id: uid(), created_at: new Date().toISOString(), ...(this.table === 'contributions' ? base : {}), ...(this.table === 'members' ? { share_token: uid(), replaced_by: null, left_on: null, transfer_mode: null } : {}), ...(this.table === 'partners' ? { draw_order: [], no_draw_months: [] } : {}), ...r }
        t.push(row); out.push(row); log(this.table, 'insert', null, row)
      }
    } else if (kind === 'update')
      db[this.table] = t.map((r) => { if (!hit(r)) return r; const n = { ...r, ...patch }; out.push(n); log(this.table, patch!.voided_at ? 'void' : 'update', r, n); return n })
    else if (kind === 'delete') db[this.table] = t.filter((r) => !hit(r))
    if (kind !== 'select') changed()
    out = [...out].sort((a, b) => { for (const [k, up] of this.sorts) { const c = a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0; if (c) return up ? c : -c } return 0 })
    if (this.span) out = out.slice(this.span[0], this.span[1] + 1)
    out = structuredClone(out)
    return { data: this.one ? (out[0] ?? null) : out, error: null, status: 200 }
  }
  then<A, B>(ok?: ((v: any) => A | PromiseLike<A>) | null, no?: ((e: any) => B | PromiseLike<B>) | null) {
    return new Promise<any>((res) => setTimeout(() => res(this.run()), 25)).then(ok, no)
  }
}

const rpcs: Record<string, (a: any) => { data?: any; error?: any; status?: number }> = {
  is_admin: () => ({ data: true }),
  has_admins: () => ({ data: true }),
  list_admins: () => ({ data: [{ user_id: ME, display_name: 'Banker', email: 'banker@example.com', added_at: iso(start) }] }),
  add_admin: () => ({ error: { message: 'Not in the trial copy.' } }),
  record_payout: ({ p_payout: p, p_deductions: ds }) => {
    const dup = db.payouts.find((x) => !x.voided_at && x.kind === 'draw' && x.member_id === p.member_id && x.period === p.period)
    if (state.refuse || (dup && dup.id !== p.id)) {
      state.refuse = false
      const who = db.members.find((m) => m.id === p.member_id)?.name
      return { status: 400, error: { message: `${who}'s month ${p.period} draw is already recorded (J$${p.gross - p.fee} on ${p.paid_on}). Check cash didn't go out twice.` } }
    }
    if (dup) return { data: null }
    const at = new Date().toISOString()
    const row = { ...p, net: p.gross - p.fee, kind: 'draw', ...base, created_at: at }
    db.payouts.push(row); log('payouts', 'insert', null, row)
    for (const d of ds) {
      const c = { id: d.id, partner_id: p.partner_id, member_id: p.member_id, period: d.period, amount: d.amount, paid_on: p.paid_on, method: 'deduction', ref: null, note: d.note, ...base, created_at: at }
      db.contributions.push(c); log('contributions', 'insert', null, c)
    }
    changed()
    return { data: null }
  },
  member_statement: ({ p_token }) => {
    const m = db.members.find((x) => x.share_token === p_token)
    if (!m) return { data: null }
    const live = (r: Row) => !r.voided_at
    return { data: structuredClone({ member_id: m.id, partner: db.partners[0], members: db.members, contributions: db.contributions.filter((c) => live(c) && c.member_id === m.id), payouts: db.payouts.filter((p) => live(p) && p.member_id === m.id) }) }
  },
  start_next_round: () => ({ error: { message: 'Not in the trial copy.' } }),
  replace_member: () => ({ error: { message: 'Not in the trial copy.' } }),
}

const session = { user: { id: ME, email: 'banker@example.com' }, refresh_token: 'trial', access_token: 'trial' }
export const supabase: any = {
  from: (t: string) => new Query(t),
  rpc: (fn: string, args: any) =>
    new Promise((res) => setTimeout(() => res(state.offline ? { data: null, error: NET, status: 0 } : { data: null, error: null, status: 200, ...rpcs[fn]?.(args) }), 25)),
  channel: () => {
    let l: (() => void) | null = null
    const ch: any = { on: (_: any, __: any, cb: () => void) => ((l = cb), listeners.add(cb), ch), subscribe: (cb: (s: string) => void) => (setTimeout(() => cb('SUBSCRIBED'), 5), ch), off: () => l && listeners.delete(l) }
    return ch
  },
  removeChannel: (ch: any) => ch.off(),
  auth: {
    getSession: async () => ({ data: { session: state.offline ? null : session } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: async () => ({ error: null }),
    signUp: async () => ({ data: {}, error: null }),
    signOut: async () => ({ error: null }),
  },
}
export const storedSession = () => (location.hash === '#signin' ? null : session)
export const canReachAsBanker = async () => !state.offline
