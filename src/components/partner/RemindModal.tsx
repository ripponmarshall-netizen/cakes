import { useMemo } from 'react'
import { useLast } from '../../hooks/usePresence'
import { arrearsByPeriod } from '../../lib/calc'
import { formatMoney, monthsLabel, timeAgo } from '../../lib/format'
import { logMessage } from '../../lib/ledgerWrites'
import { normalizePhone, reminderMessage, waLink } from '../../lib/whatsapp'
import { useAuth } from '../../context/AuthContext'
import { Modal } from '../ui/Modal'
import { LinkButton } from '../ui/Button'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { lastReminded, type PartnerCtx } from './shared'

/** Steps through everyone who's behind: one tap opens WhatsApp with their reminder ready. */
export function RemindModal({ ctx, open, onClose }: { ctx: PartnerCtx; open: boolean; onClose: () => void }) {
  const { partner, members, contributions, summary, reminders } = ctx
  const { profile } = useAuth()

  // Arrears are worked out month by month, so only while the sheet is open;
  // the last list stays on screen while it slides away.
  const live = useMemo(
    () =>
      open
        ? summary.members
            .filter((m) => m.behind > 0)
            .sort((a, b) => (b.risk === 'high' ? 1 : 0) - (a.risk === 'high' ? 1 : 0) || b.behind - a.behind)
            .map((m) => ({ m, months: arrearsByPeriod(partner, members, contributions, m.member.id, summary.period).map((a) => a.period) }))
        : null,
    [open, summary, partner, members, contributions],
  )
  const behind = useLast(live) ?? []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send reminders"
      subtitle={behind.length ? `${behind.length} behind, ${formatMoney(summary.behind)} owed` : undefined}
    >
      {behind.length === 0 ? (
        <p className="py-4 text-ink-600">Everyone is paid up. Nothing to send.</p>
      ) : (
        <>
          <ul className="rows">
            {behind.map(({ m, months }) => {
              const hasPhone = !!normalizePhone(m.member.phone)
              // Logged reminders (kept in the database), so "Sent" survives closing the sheet.
              const last = lastReminded(reminders, m.member.id)
              const done = !!last && timeAgo(last) === 'today'
              return (
                <li key={m.member.id} className="flex items-center gap-3 py-3">
                  <Avatar id={m.member.id} name={m.member.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink-900">{m.member.name}</p>
                    <p className="num text-[14px] text-ink-500">
                      <span className="font-medium text-rose-600">{formatMoney(m.behind)}</span> for {monthsLabel(months).toLowerCase()}
                      {m.risk === 'high' && ', already drew'}
                    </p>
                    <p className="text-[14px] text-ink-500">
                      {last ? `Reminded ${timeAgo(last)}` : 'Not reminded yet'}
                      {!hasPhone && ', no phone saved'}
                    </p>
                  </div>
                  <LinkButton
                    size="sm"
                    variant={done ? 'ghost' : 'secondary'}
                    href={waLink(m.member.phone, reminderMessage(partner, m, months, profile?.display_name))}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => logMessage(partner.id, m.member.id, 'reminder')}
                    aria-label={`${done ? 'Sent today. Send again' : 'Send'}: WhatsApp reminder to ${m.member.name}`}
                    className={done ? '!text-brand-700' : ''}
                  >
                    <Icon name={done ? 'check' : 'message'} size={16} /> {done ? 'Sent' : 'Send'}
                  </LinkButton>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 text-[13px] text-ink-500">
            Opens WhatsApp with the message typed out. You press send. For anyone without a number, WhatsApp asks you to pick the chat.
          </p>
        </>
      )}
    </Modal>
  )
}
