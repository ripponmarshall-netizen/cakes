import { noDrawMonths, type MemberSummary, type PartnerSummary } from '../../lib/calc'
import { formatDate, formatHands, formatMoney, methodLabels, monthsLabel, periodLabel } from '../../lib/format'
import { memberSegments } from '../../lib/ring'
import type { Contribution, Partner } from '../../lib/types'
import { CycleRing } from '../ui/CycleRing'
import { Line, SectionHead } from './shared'

/**
 * A member's statement: plain, print-friendly, and the same whether the banker
 * prints it or the member opens their link.
 */
export function StatementView({
  partner,
  summary,
  m,
  payments,
  names,
  showSchedule,
}: {
  partner: Partner
  summary: PartnerSummary
  m: MemberSummary
  payments: Contribution[]
  names: Map<string, string>
  showSchedule: boolean
}) {
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const noDraw = noDrawMonths(partner)
  const sorted = [...payments].sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.created_at.localeCompare(b.created_at))

  return (
    <div className="num space-y-8 text-ink-800">
      <header className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <h2 className="title text-[26px]">{m.member.name}</h2>
          <p className="mt-1.5 text-ink-600">{partner.name}</p>
          <p className="text-[14px] text-ink-500">
            {formatHands(m.hands)}, {formatMoney(m.monthlyDue)} a month for {partner.term_months} months from {formatDate(partner.start_date)}.
            {noDraw.length > 0 && <> No draw in {monthsLabel(noDraw).toLowerCase()}, but everyone still pays.</>}
          </p>
        </div>
        <CycleRing segments={memberSegments(partner, m.shares)} size={64} stroke={9} />
      </header>

      <section>
        <dl className="rows">
          {m.behind > 0 ? (
            <Line label="Owing now" value={formatMoney(m.behind)} tone="bad" strong />
          ) : m.ahead > 0 ? (
            <Line label="Paid ahead" value={formatMoney(m.ahead)} tone="good" strong />
          ) : (
            <Line label="Standing" value="Up to date" tone="good" strong />
          )}
          <Line label="Paid in" value={formatMoney(m.paid)} sub={`of ${formatMoney(m.termTotal)}`} />
          <Line label="Gets in total" value={formatMoney(m.entitlementNet)} sub={m.entitlementFees > 0 ? `after ${formatMoney(m.entitlementFees)} fee` : undefined} />
          <Line label="Received" value={formatMoney(m.received)} sub={m.toReceive > 0 ? `${formatMoney(m.toReceive)} to come` : undefined} />
        </dl>
        <p className="mt-2.5 text-[13px] text-ink-500">As of {today}</p>
      </section>

      {partner.pay_details?.trim() && (
        <section>
          <SectionHead title="How to pay" />
          <p className="whitespace-pre-line border-t border-line-soft pt-3 font-medium text-ink-900">{partner.pay_details.trim()}</p>
        </section>
      )}

      <section>
        <SectionHead title="Draws" />
        <ul className="rows">
          {m.shares.map((s) => (
            <li key={`${s.slotIndex}-${s.handNo}`} className="flex items-baseline justify-between gap-4 py-3">
              <span className="min-w-0">
                <span className="block font-medium text-ink-900">{periodLabel(partner.start_date, s.period)}</span>
                <span className="block text-[14px] text-ink-500">
                  Month {s.period}
                  {s.half && ', ½ hand'}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-medium text-ink-900">{formatMoney(s.payout ? s.payout.net : s.net)}</span>
                {s.payout ? (
                  <span className="block text-[14px] text-brand-700">Paid {formatDate(s.payout.paid_on)}</span>
                ) : (
                  <span className={`block text-[14px] ${s.period <= summary.rawPeriod ? 'text-accent-700' : 'text-ink-500'}`}>
                    {s.period < summary.rawPeriod ? 'Due' : s.period === summary.rawPeriod ? 'This month' : 'To come'}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionHead title="Payments" right={sorted.length > 0 ? sorted.length : undefined} />
        {sorted.length === 0 ? (
          <p className="border-t border-line-soft pt-3 text-ink-500">No payments recorded yet.</p>
        ) : (
          <table className="w-full text-left text-[14px]">
            <thead className="border-y border-line-soft text-[13px] text-ink-500">
              <tr>
                <th className="py-2 pr-2 font-medium">Date</th>
                <th className="py-2 pr-2 font-medium">For</th>
                <th className="py-2 pr-2 font-medium">How</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft border-b border-line-soft">
              {sorted.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap py-2.5 pr-2">{formatDate(c.paid_on)}</td>
                  <td className="whitespace-nowrap py-2.5 pr-2">Month {c.period}</td>
                  <td className="py-2.5 pr-2 text-ink-500">{methodLabels[c.method] ?? c.method}</td>
                  <td className="whitespace-nowrap py-2.5 text-right font-medium text-ink-900">{formatMoney(c.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {showSchedule && (
        <section>
          <SectionHead title="Full draw order" />
          <ol className="rows">
            {summary.schedule.map((slot) => {
              // The reader's own draws stand out in the list.
              const mine = slot.shares.some((s) => s.memberId === m.member.id)
              return (
                <li key={slot.index} className="flex items-baseline gap-4 py-2.5">
                  <span className="w-[4.75rem] shrink-0 text-[14px] text-ink-500">{periodLabel(partner.start_date, slot.period)}</span>
                  <span className={`min-w-0 flex-1 ${mine ? 'font-semibold text-ink-900' : 'text-ink-700'}`}>
                    {slot.shares.map((s) => `${names.get(s.memberId) ?? 'Member'}${s.half ? ' (½)' : ''}`).join(' & ')}
                  </span>
                  {slot.done && <span className="shrink-0 text-[14px] font-medium text-brand-700">Paid</span>}
                </li>
              )
            })}
          </ol>
        </section>
      )}
    </div>
  )
}
