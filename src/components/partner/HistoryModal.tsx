import { useEffect, useState } from 'react'
import { canReachAsBanker, supabase } from '../../lib/supabase'
import { friendlyError, NO_SIGNAL } from '../../lib/errors'
import { formatHands, formatMoney, methodLabels } from '../../lib/format'
import type { AuditEntry, PaymentMethod, Profile } from '../../lib/types'
import { Modal } from '../ui/Modal'
import { Spinner } from '../ui/Spinner'
import { Icon, type IconName } from '../ui/Icon'
import { Note } from '../ui/Note'
import type { PartnerCtx } from './shared'

/** How far back the sheet reaches. The full log stays in the database. */
const LIMIT = 300

type Row = Record<string, unknown>
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const money = (v: unknown) => formatMoney(Number(v))

/** Who did what, when — read from the audit log the database writes on every change. */
export function HistoryModal({ ctx, open, onClose }: { ctx: PartnerCtx; open: boolean; onClose: () => void }) {
  const { partner, members } = ctx
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  const [people, setPeople] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let active = true
    setEntries(null)
    setError(null)
    void (async () => {
      // A signed-out request gets an empty log back: that's no signal, not "nothing recorded".
      if (!(await canReachAsBanker())) {
        if (active) setError(friendlyError(NO_SIGNAL))
        return
      }
      const [log, profiles] = await Promise.all([
      supabase.from('audit_log').select('*').eq('partner_id', partner.id).order('at', { ascending: false }).limit(LIMIT),
      supabase.from('profiles').select('id, display_name'),
      ])
      if (!active) return
      if (log.error) return setError(friendlyError(log.error.message))
      setError(null)
      setEntries((log.data ?? []) as AuditEntry[])
      setPeople(new Map(((profiles.data ?? []) as Pick<Profile, 'id' | 'display_name'>[]).map((p) => [p.id, p.display_name])))
    })()
    return () => {
      active = false
    }
  }, [open, partner.id])

  const memberName = (id: unknown) => members.find((m) => m.id === id)?.name ?? 'a former member'

  function describe(e: AuditEntry): { icon: IconName; text: string; detail?: string; tone?: 'bad' } | null {
    const n = (e.new_row ?? {}) as Row
    const o = (e.old_row ?? {}) as Row
    const row = e.action === 'delete' ? o : n
    switch (e.table_name) {
      case 'contributions': {
        const what = `${money(row.amount)} from ${memberName(row.member_id)}, month ${str(row.period)}`
        if (e.action === 'insert') return { icon: 'coins', text: `Payment ${what}`, detail: [methodLabels[row.method as PaymentMethod] ?? str(row.method), str(row.ref)].filter(Boolean).join(', ref ') }
        if (e.action === 'void') return { icon: 'ban', text: `Voided payment ${what}`, detail: str(n.void_reason), tone: 'bad' }
        if (e.action === 'delete') return { icon: 'trash', text: `Deleted payment ${what}`, tone: 'bad' }
        return { icon: 'coins', text: `Edited payment ${what}` }
      }
      case 'payouts': {
        const refund = row.kind === 'refund'
        const what = refund
          ? `refund ${money(row.gross)} to ${memberName(row.member_id)}`
          : `draw ${money(row.net ?? Number(row.gross) - Number(row.fee))} to ${memberName(row.member_id)}, month ${str(row.period)}`
        if (e.action === 'insert') return { icon: refund ? 'undo' : 'draw', text: what[0].toUpperCase() + what.slice(1), detail: Number(row.fee) > 0 ? `fee ${money(row.fee)}` : undefined }
        if (e.action === 'void') return { icon: 'ban', text: `Voided ${what}`, detail: str(n.void_reason), tone: 'bad' }
        if (e.action === 'delete') return { icon: 'trash', text: `Deleted ${what}`, tone: 'bad' }
        return { icon: 'draw', text: `Edited ${what}` }
      }
      case 'members': {
        if (e.action === 'insert') return { icon: 'plus', text: `Added ${str(n.name)}`, detail: formatHands(Number(n.hands)) }
        if (e.action === 'delete') return { icon: 'trash', text: `Removed ${str(o.name)}`, tone: 'bad' }
        const changes: string[] = []
        if (o.name !== n.name) changes.push(`name ${str(o.name)} to ${str(n.name)}`)
        if (Number(o.hands) !== Number(n.hands)) changes.push(`${formatHands(Number(o.hands))} to ${formatHands(Number(n.hands))}`)
        if (o.phone !== n.phone) changes.push('phone')
        if (o.notes !== n.notes) changes.push('notes')
        if (o.share_token !== n.share_token) changes.push('reset statement link')
        if (!o.replaced_by && n.replaced_by) {
          return { icon: 'swap', text: `${str(n.name)} left: ${n.transfer_mode === 'buyout' ? 'hand bought by' : 'refunded, replaced by'} ${memberName(n.replaced_by)}` }
        }
        return changes.length ? { icon: 'settings', text: `Updated ${str(n.name)}`, detail: changes.join(', ') } : null
      }
      case 'cash_counts': {
        const diff = Number(n.counted) - Number(n.expected)
        return {
          icon: 'coins',
          text: `Counted the cash: ${money(n.counted)}`,
          detail: diff === 0 ? 'matched the ledger' : `${money(Math.abs(diff))} ${diff > 0 ? 'over' : 'short'}, ${str(n.note)}`.replace(/, $/, ''),
          tone: diff < 0 ? 'bad' : undefined,
        }
      }
      case 'partners': {
        if (e.action === 'insert') return { icon: 'plus', text: 'Partner created' }
        if (e.action === 'delete') return { icon: 'trash', text: 'Partner deleted', tone: 'bad' }
        const labels: Record<string, string> = {
          name: 'name',
          hand_amount: 'hand',
          term_months: 'length',
          start_date: 'start date',
          fee_type: 'fee type',
          fee_value: 'fee',
          notes: 'notes',
          share_schedule: 'statement sharing',
          pay_details: 'how to pay',
          no_draw_months: 'no-draw months',
        }
        const changed = Object.keys(labels).filter((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k]))
        if (JSON.stringify(o.draw_order) !== JSON.stringify(n.draw_order) && changed.length === 0) return { icon: 'shuffle', text: 'Changed the draw order' }
        return changed.length ? { icon: 'settings', text: 'Changed settings', detail: changed.map((k) => labels[k]).join(', ') } : null
      }
    }
    return null
  }

  return (
    <Modal open={open} onClose={onClose} title="History" subtitle="Every change, newest first. It can’t be edited.">
      {error ? (
        <Note tone="red" role="alert">{error}</Note>
      ) : !entries ? (
        <Spinner />
      ) : entries.length === 0 ? (
        <p className="py-6 text-ink-500">Nothing recorded yet.</p>
      ) : (
        <>
          <ol className="rows">
            {entries.map((e) => {
              const d = describe(e)
              if (!d) return null
              return (
                <li key={e.id} className="flex gap-3.5 py-3">
                  <Icon name={d.icon} size={18} className={`mt-0.5 shrink-0 ${d.tone === 'bad' ? 'text-rose-600' : 'text-ink-400'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="num font-medium text-ink-900">{d.text}</p>
                    {d.detail && <p className="num text-[14px] text-ink-600">{d.detail}</p>}
                    <p className="num text-[13px] text-ink-500">
                      {new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      {e.actor && <>, {people.get(e.actor) ?? 'a banker'}</>}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
          {entries.length === LIMIT && <p className="mt-3 text-[13px] text-ink-500">Showing the latest {LIMIT} changes.</p>}
        </>
      )}
    </Modal>
  )
}
