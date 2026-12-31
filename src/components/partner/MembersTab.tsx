import type { MemberSummary } from '../../lib/calc'
import { formatDate, formatHands, formatMoney, periodLabel, plural } from '../../lib/format'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { MemberModal } from './MemberModal'
import { PageHead, RoundButton, SectionHead, type PartnerCtx } from './shared'

export function MembersTab({ ctx, openId, onOpen }: { ctx: PartnerCtx; openId: string | 'new' | null; onOpen: (id: string | 'new' | null) => void }) {
  const { partner, summary } = ctx
  const selected = summary.members.find((m) => m.member.id === openId) ?? null
  // One scale for everyone, so the bars compare: the biggest sum anyone pays in or draws.
  const scale = Math.max(1, ...summary.members.map((m) => Math.max(m.termTotal, m.entitlementGross, m.paid, m.receivedGross)))

  return (
    <div>
      <PageHead
        title="Members"
        sub={summary.members.length > 0 ? `${plural(summary.members.length, 'member')}, ${formatHands(summary.totalHands)}, ${formatMoney(summary.monthlyCollection)} a month` : undefined}
        right={
          summary.members.length > 0 && (
            <RoundButton label="Add a member" onClick={() => onOpen('new')}>
              <Icon name="plus" size={21} strokeWidth={2.1} />
            </RoundButton>
          )
        }
      />
      {summary.members.length === 0 ? (
        <EmptyState title="No members yet" action={<Button onClick={() => onOpen('new')}>Add the first member</Button>}>
          Add everyone throwing a hand. Someone with two hands draws twice and pays twice each month; two half hands share a draw.
        </EmptyState>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 pb-3 text-[13.5px] text-ink-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-brand-600" aria-hidden /> Paid in
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-ink-900" aria-hidden /> Drawn
            </span>
            <span>If drawn is longer, that money is at risk.</span>
          </p>
          <ul className="cards">
            {summary.members.map((m) => (
              <MemberRow key={m.member.id} m={m} scale={scale} startDate={partner.start_date} rawPeriod={summary.rawPeriod} onOpen={() => onOpen(m.member.id)} />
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

      <MemberModal ctx={ctx} open={openId === 'new' || !!selected} summary={openId === 'new' ? null : selected} onClose={() => onOpen(null)} />
    </div>
  )
}

function MemberRow({ m, scale, startDate, rawPeriod, onOpen }: { m: MemberSummary; scale: number; startDate: string; rawPeriod: number; onOpen: () => void }) {
  const month = (s: MemberSummary['shares'][number]) => periodLabel(startDate, s.period)
  const drawn = m.shares.filter((s) => s.payout)
  const open = m.shares.filter((s) => !s.payout)
  const late = open.some((s) => s.period < rawPeriod)
  return (
    <li>
      <button type="button" onClick={onOpen} className="tap block w-full px-4 pb-4 pt-3.5 text-left">
        <span className="flex items-start gap-3">
          <Avatar id={m.member.id} name={m.member.name} size={44} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="min-w-0 truncate font-semibold text-ink-900">{m.member.name}</span>
              <StandingBadge m={m} />
            </span>
            <span className="num block text-[14px] text-ink-500">
              {formatHands(m.hands)}.{' '}
              {drawn.length > 0 && <>Drew {drawn.map(month).join(', ')}</>}
              {drawn.length > 0 && open.length > 0 && '. '}
              {open.length > 0 && (
                <span className={late ? 'font-medium text-rose-600' : ''}>
                  {late ? 'Draw overdue' : 'Draws'} {open.map(month).join(', ')}
                </span>
              )}
            </span>
          </span>
        </span>
        <span className="mt-3.5 grid grid-cols-[minmax(0,1fr)_6.75rem] items-center gap-x-2 gap-y-2">
          <Bar share={m.paid / scale} tone="bg-brand-600" track={m.termTotal / scale} />
          <span className="num text-right text-[14px] text-ink-500">
            <span className="font-semibold text-ink-900">{formatMoney(m.paid)}</span> in
          </span>
          {m.receivedGross > 0 && (
            <>
              <Bar share={m.receivedGross / scale} tone="bg-ink-900" track={m.termTotal / scale} />
              <span className="num text-right text-[14px] text-ink-500">
                <span className="font-semibold text-ink-900">{formatMoney(m.receivedGross)}</span> out
              </span>
            </>
          )}
        </span>
        {m.risk && (
          <span className={`num mt-3 flex items-center gap-2 text-[14px] font-medium ${m.risk === 'high' ? 'text-rose-600' : 'text-ink-600'}`}>
            <Icon name="alert" size={16} className="shrink-0" />
            {formatMoney(m.exposure)} at risk{m.risk === 'high' ? ', and behind now' : ', but up to date'}
          </span>
        )}
      </button>
    </li>
  )
}

/** One bar on everyone's shared scale. The track runs as far as this member's whole cycle comes to. */
function Bar({ share, track, tone }: { share: number; track: number; tone: string }) {
  const pct = (n: number) => `${Math.max(0, Math.min(1, n)) * 100}%`
  return (
    <span className="relative block h-2.5" aria-hidden>
      <span className="absolute inset-y-0 left-0 rounded-full bg-ink-100" style={{ width: pct(track) }} />
      <span className={`grow-x absolute inset-y-0 left-0 rounded-full ${tone}`} style={{ width: pct(share), transition: 'width 0.6s cubic-bezier(0.22, 1, 0.36, 1)' }} />
    </span>
  )
}

export function StandingBadge({ m }: { m: MemberSummary }) {
  if (m.behind > 0) return <Badge chip tone="red">Owes {formatMoney(m.behind)}</Badge>
  if (m.ahead > 0) return <Badge chip tone="green">{formatMoney(m.ahead)} ahead</Badge>
  if (m.dueToDate > 0) return <Badge chip tone="green">Up to date</Badge>
  return null
}
