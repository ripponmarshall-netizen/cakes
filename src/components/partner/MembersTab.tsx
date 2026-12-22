import { useState } from 'react'
import type { MemberSummary } from '../../lib/calc'
import { formatDate, formatHands, formatMoney, periodLabel, plural } from '../../lib/format'
import { Avatar, tintFor } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { MemberModal } from './MemberModal'
import { ProgressTrack, SectionHead, type PartnerCtx } from './shared'

export function MembersTab({ ctx }: { ctx: PartnerCtx }) {
  const { partner, summary } = ctx
  const [openId, setOpenId] = useState<string | 'new' | null>(null)
  const selected = summary.members.find((m) => m.member.id === openId) ?? null

  return (
    <div>
      {summary.members.length === 0 ? (
        <EmptyState title="No members yet" action={<Button onClick={() => setOpenId('new')}>Add the first member</Button>}>
          Add everyone throwing a hand. Someone with two hands draws twice and pays twice each month; two half hands share a draw.
        </EmptyState>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 pb-3">
            <p className="num text-[14px] text-ink-500">
              <span className="block font-semibold text-ink-900">
                {plural(summary.members.length, 'member')}, {formatHands(summary.totalHands)}
              </span>
              {formatMoney(summary.monthlyCollection)} a month
            </p>
            <Button size="sm" variant="secondary" onClick={() => setOpenId('new')}>
              <Icon name="plus" size={16} /> Add
            </Button>
          </div>
          <ul className="rows stagger">
            {summary.members.map((m) => (
              <MemberRow key={m.member.id} m={m} startDate={partner.start_date} rawPeriod={summary.rawPeriod} onOpen={() => setOpenId(m.member.id)} />
            ))}
          </ul>
        </>
      )}

      {summary.former.length > 0 && (
        <section className="mt-9">
          <SectionHead title="Left the partner" />
          <ul className="rows">
            {summary.former.map((f) => (
              <li key={f.member.id} className="py-3">
                <p className="font-medium text-ink-600">
                  {f.member.name}, <span className="font-normal">{formatHands(Number(f.member.hands))}</span>
                </p>
                <p className="num text-[14px] text-ink-500">
                  {f.member.transfer_mode === 'buyout' ? 'Hand bought by' : 'Refunded, replaced by'} {f.replacedBy?.name ?? 'a former member'}
                  {f.member.left_on && <> on {formatDate(f.member.left_on)}</>}. Paid in {formatMoney(f.paid)}
                  {f.refunded > 0 && <>, refunded {formatMoney(f.refunded)}</>}.
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <MemberModal ctx={ctx} open={openId === 'new' || !!selected} summary={openId === 'new' ? null : selected} onClose={() => setOpenId(null)} />
    </div>
  )
}

function MemberRow({ m, startDate, rawPeriod, onOpen }: { m: MemberSummary; startDate: string; rawPeriod: number; onOpen: () => void }) {
  const month = (s: MemberSummary['shares'][number]) => periodLabel(startDate, s.period)
  const drawn = m.shares.filter((s) => s.payout)
  const open = m.shares.filter((s) => !s.payout)
  const late = open.some((s) => s.period < rawPeriod)
  return (
    <li>
      <button type="button" onClick={onOpen} className="tap block w-full py-4 text-left">
        <span className="flex items-center gap-3">
        <Avatar id={m.member.id} name={m.member.name} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-ink-900">{m.member.name}</span>
          <span className="num block text-[14px] text-ink-500">
            {formatHands(m.hands)}.{' '}
            {drawn.length > 0 && <>Drew {drawn.map(month).join(', ')}</>}
            {drawn.length > 0 && open.length > 0 && '. '}
            {open.length > 0 && (
              <span className={late ? 'text-accent-700' : ''}>
                {late ? 'Draw overdue' : 'Draws'} {open.map(month).join(', ')}
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <StandingBadge m={m} />
          <span className="block">
            <RiskBadge m={m} />
          </span>
        </span>
        </span>
        <span className="mt-3 block">
          <ProgressTrack size="sm" value={m.termTotal ? m.paid / m.termTotal : 0} tint={tintFor(m.member.id)} label={`${m.member.name}: paid of the whole cycle`} />
        </span>
        <span className="num mt-1 flex justify-between text-[13px] text-ink-500">
          <span>{formatMoney(m.paid)} in</span>
          <span>{formatMoney(m.termTotal)}</span>
        </span>
      </button>
    </li>
  )
}

export function StandingBadge({ m }: { m: MemberSummary }) {
  if (m.behind > 0) return <Badge tone="red" className="!font-semibold">Owes {formatMoney(m.behind)}</Badge>
  if (m.ahead > 0) return <Badge tone="green">{formatMoney(m.ahead)} ahead</Badge>
  if (m.dueToDate > 0) return <Badge tone="green">Up to date</Badge>
  return null
}

/** Shown once a member has drawn more than they've paid in. */
function RiskBadge({ m }: { m: MemberSummary }) {
  if (!m.risk) return null
  return <Badge tone={m.risk === 'high' ? 'red' : 'gray'} className="!font-normal">{formatMoney(m.exposure)} at risk</Badge>
}
