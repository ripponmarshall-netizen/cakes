import { Fragment, useMemo, useRef, useState } from 'react'
import { arrearsByPeriod, periodRows, type PeriodRow } from '../../lib/calc'
import { formatHands, formatMoney, formatShortDate, methodLabels, monthNames, periodDay, periodLabel, plural, todayIso } from '../../lib/format'
import { firstName, normalizePhone, receiptMessage, waLink } from '../../lib/whatsapp'
import { logMessage, outcomeMessage, recordPayments, undoPayments } from '../../lib/ledgerWrites'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/Confirm'
import { Button, IconButton } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { ContributionModal, lastMethod } from './ContributionModal'
import { ProgressBar, type PartnerCtx } from './shared'

export function PaymentsTab({ ctx, onAddMembers }: { ctx: PartnerCtx; onAddMembers: () => void }) {
  const { partner, members, contributions, summary } = ctx
  const { toast } = useToast()
  const { profile } = useAuth()
  const confirm = useConfirm()
  const T = partner.term_months
  const [period, setPeriod] = useState(() => Math.min(Math.max(summary.period, 1), T))
  const [openRow, setOpenRow] = useState<string | null>(null)

  const current = Math.min(period, T)
  const rows = useMemo(() => periodRows(partner, members, contributions, current), [partner, members, contributions, current])
  // The rows as they are now, for work that resumes after a confirm dialog.
  const latestRows = useRef(rows)
  latestRows.current = rows
  const due = rows.reduce((a, r) => a + r.due, 0)
  const paid = rows.reduce((a, r) => a + Math.min(r.paid, r.due), 0)
  const paidCount = rows.filter((r) => r.status === 'paid').length
  const open = rows.filter((r) => r.status !== 'paid')
  const draws = summary.schedule.filter((s) => s.period === current).flatMap((s) => s.shares)
  const selected = rows.find((r) => r.member.id === openRow) ?? null

  // Months other than this one that each member still owes, for the "also owes"
  // hint. Walks every month per member, so only when the data or month changes.
  const earlierById = useMemo(() => {
    const out = new Map<string, number[]>()
    for (const m of summary.members) {
      if (m.behind <= 0) continue
      const months = arrearsByPeriod(partner, members, contributions, m.member.id, summary.period)
        .map((a) => a.period)
        .filter((p) => p !== current)
      if (months.length) out.set(m.member.id, months)
    }
    return out
  }, [summary, partner, members, contributions, current])

  const when =
    summary.status === 'upcoming' || current > summary.rawPeriod
      ? 'Upcoming'
      : current === summary.rawPeriod
        ? 'This month'
        : 'Past month'

  if (members.length === 0) {
    return (
      <EmptyState title="Add members first" action={<Button onClick={onAddMembers}>Add members</Button>}>
        Once members and their hands are in, you can tick off payments month by month here.
      </EmptyState>
    )
  }

  /**
   * Records the rest of the month for each row. The rows flip to Paid at once
   * (the write is queued on the phone first), so a second tap can't pay twice.
   */
  async function markPaid(rowsToPay: PeriodRow[]) {
    const payments = rowsToPay
      .filter((r) => r.remaining > 0)
      .map((r) => ({
        partner_id: partner.id,
        member_id: r.member.id,
        period: current,
        amount: r.remaining,
        paid_on: todayIso(),
        method: lastMethod(),
      }))
    if (!payments.length) return
    const one = payments.length === 1 ? rowsToPay.find((r) => r.remaining > 0)! : null
    const label = one ? `${formatMoney(one.remaining)} from ${one.member.name}` : `${payments.length} payments`
    const written = recordPayments(payments, label)
    const actions = [{ label: 'Undo', onClick: () => (undoPayments(written, label), toast('Undone', 'info')) }]
    if (one) {
      const m = summary.members.find((x) => x.member.id === one.member.id)
      const text = receiptMessage(
        partner,
        one.member.name,
        { amount: one.remaining, period: current, paid_on: payments[0].paid_on },
        m ? { monthSettled: true, behind: Math.max(0, m.behind - one.remaining) } : null,
        profile?.display_name,
      )
      if (normalizePhone(one.member.phone)) {
        actions.push({
          label: 'Receipt',
          onClick: () => {
            window.open(waLink(one.member.phone, text), '_blank', 'noreferrer')
            logMessage(partner.id, one.member.id, 'receipt')
          },
        })
      }
    }
    toast(one ? `${one.member.name} paid` : `${payments.length} payments recorded`, 'success', { actions })
    const msg = outcomeMessage(await written.done)
    if (msg) toast(msg.text, msg.tone)
  }

  async function payAll() {
    const total = open.reduce((a, r) => a + r.remaining, 0)
    const ok = await confirm({
      title: `Mark everyone paid for ${periodLabel(partner.start_date, current)}?`,
      message: (
        <>
          Records {plural(open.length, 'payment')} totalling <strong className="num">{formatMoney(total)}</strong>, dated today
          {' '}by {methodLabels[lastMethod()].toLowerCase()}.
        </>
      ),
      confirmLabel: 'Mark all paid',
    })
    if (!ok) return
    // Only what's still owed now: another banker may have recorded some of
    // these while the dialog was open, and paying from the old list would
    // record those twice.
    void markPaid(latestRows.current.filter((r) => r.status !== 'paid'))
  }

  const isCurrent = summary.status === 'active' && current === summary.period

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="title text-[24px]">{periodLabel(partner.start_date, current)}</h2>
          <p className="num mt-1 text-[14px] text-ink-500">
            {when}, {current} of {T}. Due from {periodDay(partner.start_date, current)}.
          </p>
        </div>
        <div className="-mr-2 -mt-1.5 flex">
          <IconButton label="Previous month" onClick={() => setPeriod(current - 1)} disabled={current <= 1}>
            <Icon name="chevron-left" size={24} />
          </IconButton>
          <IconButton label="Next month" onClick={() => setPeriod(current + 1)} disabled={current >= T}>
            <Icon name="chevron-right" size={24} />
          </IconButton>
        </div>
      </div>

      <div className="mb-2 mt-5 flex items-baseline justify-between gap-3 text-[14px] text-ink-500">
        <span className="num">
          <span className="fig text-[17px] text-ink-900">{formatMoney(paid)}</span> of {formatMoney(due)}
        </span>
        <span className={`num ${paidCount === rows.length ? 'font-semibold text-brand-700' : ''}`}>{paidCount === rows.length ? 'All paid' : `${paidCount} of ${rows.length} paid`}</span>
      </div>
      <ProgressBar value={due ? paid / due : 0} label={`Paid for ${periodLabel(partner.start_date, current)}`} />

      {summary.schedule.length > 0 && (
        <p className="mt-4 flex items-start gap-2 text-[14px] text-ink-600">
          <Icon name="draw" size={17} className="mt-[1.5px] shrink-0 text-accent-700" />
          {draws.length === 0 ? (
            <span>No draw this month. Payments go into the pot.</span>
          ) : (
            <span>
              {draws.every((d) => d.payout) ? 'Drew' : 'Drawing'}:{' '}
              {draws.map((d, i) => (
                <Fragment key={`${d.slotIndex}-${d.memberId}`}>
                  {i > 0 && ', '}
                  <span className="font-medium text-ink-900">{members.find((x) => x.id === d.memberId)?.name ?? 'Former member'}</span>
                  {d.half && '\u00a0(½)'}
                  {d.payout && !draws.every((x) => x.payout) && ' (paid)'}
                </Fragment>
              ))}
            </span>
          )}
        </p>
      )}

      <div className="mt-5 flex min-h-[2.25rem] items-center justify-between gap-3 pb-2.5">
        {!isCurrent && summary.status === 'active' ? (
          <Button variant="secondary" size="sm" onClick={() => setPeriod(summary.period)}>
            Back to this month
          </Button>
        ) : (
          <p className="text-[13.5px] text-ink-500">Tap a name for part payments and details.</p>
        )}
        {open.length > 1 && (
          <Button variant="ghost" size="sm" onClick={payAll} className="-mr-3.5 !text-ink-900">
            Mark all paid
          </Button>
        )}
      </div>

      <ul className="rows">
        {rows.map((r) => (
          <li key={r.member.id} className="flex items-center gap-1">
            <button type="button" onClick={() => setOpenRow(r.member.id)} className="tap min-w-0 flex-1 py-3 text-left">
              <span className="block truncate font-medium text-ink-900">{r.member.name}</span>
              <span className="num block text-[14px] text-ink-500">
                {r.status === 'partial' ? (
                  <>
                    <span className="font-medium text-accent-700">{formatMoney(r.remaining)} left</span> of {formatMoney(r.due)}
                  </>
                ) : r.status === 'paid' && r.entries.length > 0 ? (
                  <PaidOn row={r} />
                ) : (
                  formatMoney(r.due)
                )}
                {Number(r.member.hands) !== 1 && r.status === 'unpaid' && <>, {formatHands(r.member.hands)}</>}
              </span>
              {earlierById.has(r.member.id) && <span className="block truncate text-[14px] text-rose-600">Also owes {monthNames(partner.start_date, earlierById.get(r.member.id)!)}</span>}
            </button>
            {r.status === 'paid' ? (
              <button
                type="button"
                onClick={() => setOpenRow(r.member.id)}
                className="tap flex h-11 items-center gap-1.5 pl-3 text-[14px] font-semibold text-brand-700"
                aria-label={`${r.member.name}: paid. See details`}
              >
                <Icon name="check" size={17} strokeWidth={2.25} /> Paid
              </button>
            ) : (
              <>
                {when !== 'Upcoming' && r.member.phone && normalizePhone(r.member.phone) && (
                  <a
                    href={waLink(
                      r.member.phone,
                      `Hi ${firstName(r.member.name)}, reminder for ${partner.name}: ${formatMoney(r.remaining)} for ${periodLabel(partner.start_date, current)} (month ${current}). Thanks!`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => logMessage(partner.id, r.member.id, 'reminder')}
                    aria-label={`Remind ${r.member.name} on WhatsApp`}
                    title="Remind on WhatsApp"
                    // Gives way on the narrowest phones so names aren't cut short; Remind covers it there.
                    className="tap inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-400 hover:bg-ink-50 hover:text-ink-900 max-[359px]:hidden"
                  >
                    <Icon name="message" size={19} />
                  </a>
                )}
                <Button size="sm" variant="secondary" onClick={() => void markPaid([r])} aria-label={`Mark ${r.member.name} paid (${formatMoney(r.remaining)})`}>
                  Mark paid
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>

      <ContributionModal ctx={ctx} row={selected} period={current} onClose={() => setOpenRow(null)} />
    </div>
  )
}

/** "J$10,000, Nov 2, Lynk": when, and how, the month was settled. */
function PaidOn({ row }: { row: PeriodRow }) {
  const last = row.entries.reduce((a, c) => (c.paid_on > a.paid_on ? c : a))
  const methods = [...new Set(row.entries.map((c) => c.method))]
  return (
    <>
      {formatMoney(row.due)}, {formatShortDate(last.paid_on)}
      <span className="max-[359px]:hidden">, {methods.length > 1 ? 'mixed' : methodLabels[methods[0]]}</span>
    </>
  )
}
