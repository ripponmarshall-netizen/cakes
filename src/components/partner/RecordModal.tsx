import { useMemo } from 'react'
import { nextPayments } from '../../lib/calc'
import { formatMoney, monthNames } from '../../lib/format'
import { useLast } from '../../hooks/usePresence'
import { Avatar } from '../ui/Avatar'
import { Icon, type IconName } from '../ui/Icon'
import { Modal } from '../ui/Modal'
import { SectionHead, type PartnerCtx } from './shared'

/** What the round plus button opens: whose payment is it, or one of the other things you record. */
export function RecordModal({
  ctx,
  open,
  onClose,
  onPayment,
  onPayout,
  onCount,
  onAddMember,
}: {
  ctx: PartnerCtx
  open: boolean
  onClose: () => void
  onPayment: (memberId: string, period: number) => void
  /** Missing when every draw has been paid out. */
  onPayout?: () => void
  onCount: () => void
  onAddMember: () => void
}) {
  const { partner, members, contributions, summary } = ctx
  const live = useMemo(() => (open ? nextPayments(partner, members, contributions, summary) : null), [open, partner, members, contributions, summary])
  const list = useLast(live) ?? []
  const other: { icon: IconName; label: string; run: () => void }[] = [
    ...(onPayout ? [{ icon: 'draw' as const, label: 'Pay out', run: onPayout }] : []),
    { icon: 'coins', label: 'Count cash', run: onCount },
    { icon: 'users', label: 'Add member', run: onAddMember },
  ]

  return (
    <Modal open={open} onClose={onClose} title="Record">
      <div className="mb-7 grid grid-flow-col gap-2 [grid-auto-columns:minmax(0,1fr)]">
        {other.map((o) => (
          <button key={o.label} type="button" onClick={o.run} className="tap flex h-[4.75rem] flex-col items-center justify-center gap-2 rounded-[20px] bg-well text-[14px] font-semibold text-ink-900">
            <Icon name={o.icon} size={22} className="text-ink-700" />
            {o.label}
          </button>
        ))}
      </div>
      <SectionHead title="A payment from" />
      {list.length === 0 ? (
        <p className="panel px-4 py-4 text-ink-600">{summary.members.length ? 'Everyone has paid for the whole cycle.' : 'Add members first.'}</p>
      ) : (
        <ul className="rows">
          {list.map((n) => (
            <li key={n.member.id}>
              <button type="button" onClick={() => onPayment(n.member.id, n.period)} className="tap flex w-full items-center gap-3 py-2.5 text-left">
                <Avatar id={n.member.id} name={n.member.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink-900">{n.member.name}</span>
                  <span className="num block text-[14px] text-ink-500">
                    {n.owed ? <span className="font-medium text-rose-600">Owes for {monthNames(partner.start_date, [n.period])}</span> : `Next is ${monthNames(partner.start_date, [n.period])}`}
                  </span>
                </span>
                <span className="fig shrink-0 text-[16px] text-ink-900">{formatMoney(n.remaining)}</span>
                <Icon name="chevron-right" size={17} className="-mr-1 shrink-0 text-ink-400" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
