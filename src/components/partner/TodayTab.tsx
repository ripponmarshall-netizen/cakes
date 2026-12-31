import { useMemo } from 'react'
import { arrearsByPeriod, nowTask, periodStartDate, type CycleMonth, type DrawShare } from '../../lib/calc'
import { formatDate, formatHands, formatMoney, periodLabel, plural, timeAgo } from '../../lib/format'
import { nowWords } from '../../lib/now'
import { firstName } from '../../lib/whatsapp'
import { Badge } from '../ui/Badge'
import { DateTile } from '../ui/DateTile'
import { Icon, type IconName } from '../ui/Icon'
import { PotFigure } from '../ui/AnimatedMoney'
import { MonthStrip } from './MonthStrip'
import { NowCard, type NowStep } from './NowCard'
import { PotChart } from './PotChart'
import type { Tab } from './TabBar'
import { PageHead, SectionHead, Stats, type PartnerCtx } from './shared'

export type Panel = 'remind' | 'export' | 'history' | 'count' | 'next' | 'settings'

/** The partner at a glance: what to do now, where the pot stands and is heading, and who draws next. */
export function TodayTab({
  ctx,
  months,
  onPay,
  onRecord,
  onPanel,
  onTab,
  onMonth,
  onAddMember,
}: {
  ctx: PartnerCtx
  months: CycleMonth[]
  onPay: (share: DrawShare) => void
  onRecord: (memberId: string, period: number) => void
  onPanel: (p: Panel) => void
  onTab: (t: Tab) => void
  onMonth: (period: number) => void
  onAddMember: () => void
}) {
  const { partner, members, contributions, cashCounts, summary } = ctx
  const { status, period, terms } = summary
  const T = partner.term_months
  const task = useMemo(() => nowTask(summary), [summary])
  const words = nowWords(partner, summary, task)
  const behindCount = summary.members.filter((m) => m.behind > 0).length
  // By the day it was counted: a count can be entered a day or two late.
  const lastCount = cashCounts.reduce<(typeof cashCounts)[number] | null>((a, c) => (!a || c.counted_on > a.counted_on || (c.counted_on === a.counted_on && c.created_at > a.created_at) ? c : a), null)
  const lastGap = lastCount ? Math.round((Number(lastCount.counted) - Number(lastCount.expected)) * 100) / 100 : 0
  // Offer the next round in the last month, and once the cycle is over.
  const nearEnd = status === 'complete' || (status === 'active' && period >= T)
  // Counted in draw slots (two half hands share one), matching the Draws tab.
  const drawsDone = summary.schedule.filter((s) => s.done).length

  const steps: NowStep[] = []
  let more: { label: string; onClick: () => void } | undefined
  if (task.kind === 'draw') {
    const { share } = task
    const month = months[share.period - 1]
    const them = summary.members.find((m) => m.member.id === share.memberId)
    if (month) steps.push({ key: 'in', done: month.paidCount === month.memberCount, text: `${periodLabel(partner.start_date, share.period).split(' ')[0]} payments in`, detail: `${month.paidCount} of ${month.memberCount}`, onClick: () => onMonth(share.period) })
    steps.push({ key: 'pot', done: summary.pot >= share.gross, text: summary.pot >= share.gross ? 'The pot covers it' : 'The pot is short', detail: formatMoney(summary.pot) })
    if (them) steps.push({ key: 'owes', done: them.behind === 0, text: them.behind > 0 ? `${firstName(them.member.name)} owes` : `${firstName(them.member.name)} is paid up`, detail: them.behind > 0 ? formatMoney(them.behind) : undefined })
  } else if (task.kind === 'collect') {
    for (const m of task.behind.slice(0, 3)) {
      const owed = arrearsByPeriod(partner, members, contributions, m.member.id, period)
      steps.push({ key: m.member.id, done: false, text: m.member.name, detail: formatMoney(m.behind), onClick: () => onRecord(m.member.id, owed[0]?.period ?? period) })
    }
    if (task.behind.length > 3) more = { label: `See all ${task.behind.length}`, onClick: () => onPanel('remind') }
  }
  const run = () => {
    if (task.kind === 'draw') onPay(task.share)
    else if (task.kind === 'collect') onPanel('remind')
    else if (task.kind === 'empty') onAddMember()
    else if (task.kind === 'finished') onPanel('next')
    else onPanel('count')
  }

  const nowShare = task.kind === 'draw' ? task.share : null
  const upNext = summary.schedule
    .flatMap((s) => s.shares)
    .filter((s) => !s.payout && s !== nowShare)
    .slice(0, 3)

  return (
    <div>
      <PageHead
        title={partner.name}
        sub={
          <>
            {status === 'active' && `Month ${period} of ${T}. `}
            {status === 'upcoming' && `Starts ${formatDate(partner.start_date)}. `}
            {status === 'complete' && 'Cycle finished. '}
            {formatHands(summary.totalHands)} at {formatMoney(terms.hand)}
          </>
        }
      />
      {summary.members.length > 0 && <MonthStrip months={months} startDate={partner.start_date} now={status === 'active' ? period : status === 'complete' ? T + 1 : 0} onOpen={onMonth} />}

      <div className="mt-5">
        {/* Keyed by what it's about: when one thing is done, the next one arrives. */}
        <div key={`${task.kind}-${nowShare ? `${nowShare.slotIndex}-${nowShare.memberId}` : ''}`} className="animate-rise">
          <NowCard label={words.label} right={words.right} urgent={words.urgent} title={words.title} sub={words.sub} steps={steps} more={more} action={{ label: words.action, onClick: run }} />
        </div>
      </div>

      <section className="panel mt-3 px-5 pb-5 pt-4" aria-label="The pot">
        <div className="flex min-h-[2rem] items-center justify-between gap-3">
          <h2 className="text-[15px] font-medium text-ink-500">In the pot</h2>
          {summary.pot < 0 ? (
            <Badge chip tone="red">Below zero</Badge>
          ) : summary.behind > 0 ? (
            <Badge chip tone="red">{formatMoney(summary.behind)} owed</Badge>
          ) : (
            status !== 'upcoming' && <Badge chip tone="green">All paid up</Badge>
          )}
        </div>
        <PotFigure value={summary.pot} taken={84} className="mt-1 text-ink-900" />
        {(summary.pot < 0 || summary.behind > 0) && (
          <p className="num mt-1.5 text-[14px] text-ink-500">
            {summary.pot < 0 ? 'More has gone out than came in. Check for a missing payment or a draw paid early.' : `It would hold ${formatMoney(summary.potIfPaidUp)} if nobody owed.`}
          </p>
        )}
        {summary.members.length > 0 && (
          <div className="mt-4 border-t border-line-soft pt-4">
            <PotChart ctx={ctx} />
          </div>
        )}
      </section>

      <div className="mt-2">
        <Stats
          stats={[
            { label: 'Collected', value: summary.collected, sub: (money) => `of ${money(summary.cycleTotal)}` },
            { label: 'Paid out', value: summary.paidOutNet, sub: () => plural(drawsDone, 'draw') },
            { label: 'Your fees', value: summary.feesEarned, sub: summary.feesProjected > summary.feesEarned ? (money) => `of ${money(summary.feesProjected)}` : undefined },
          ]}
        />
      </div>

      {upNext.length > 0 && (
        <section className="mt-7">
          <SectionHead
            title={nowShare ? 'Up next' : 'Next draws'}
            right={
              <button type="button" onClick={() => onTab('draws')} className="tap -mr-1 flex h-9 items-center px-1 text-[15px] font-semibold text-brand-700">
                See all
              </button>
            }
          />
          <ul className="cards">
            {upNext.map((share) => {
              const m = summary.members.find((x) => x.member.id === share.memberId)
              const start = periodStartDate(partner.start_date, share.period)
              const late = share.period < summary.rawPeriod
              return (
                <li key={`${share.slotIndex}-${share.memberId}`}>
                  <button type="button" onClick={() => onTab('draws')} className="tap flex w-full items-center gap-3.5 p-2.5 pr-5 text-left">
                    <DateTile top={start.toLocaleDateString('en-US', { month: 'short' })} bottom={String(start.getDate())} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink-900">
                        {m?.member.name ?? 'Former member'}
                        {share.half && <span className="font-normal text-ink-500">, ½ hand</span>}
                      </span>
                      <span className={`num block truncate text-[14px] ${late ? 'font-medium text-rose-600' : 'text-ink-500'}`}>{late ? 'Overdue' : `${formatMoney(m?.paid ?? 0)} paid in so far`}</span>
                    </span>
                    <span className="fig shrink-0 text-[16px] text-ink-900">{formatMoney(share.net)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {(nearEnd || summary.exposure > 0 || lastCount) && (
        <ul className="rows mt-7">
          {nearEnd && task.kind !== 'finished' && (
            <Notice title={status === 'complete' ? 'This round is finished' : 'Last month of this round'} body="Start the next one with the same members and settings." onClick={() => onPanel('next')} />
          )}
          {/* Money at risk: members who have drawn more than they've paid in. */}
          {summary.exposure > 0 && (
            <Notice
              title={`${formatMoney(summary.exposure)} at risk`}
              bad={summary.atRisk > 0}
              body={
                summary.atRisk > 0
                  ? `Still to come from members who already drew. ${summary.atRisk} of them ${summary.atRisk === 1 ? 'is' : 'are'} behind now.`
                  : 'Still to come from members who already drew. All of them are up to date.'
              }
              onClick={() => onTab('members')}
            />
          )}
          {lastCount && (
            <Notice
              title={lastGap === 0 ? 'Cash matched the ledger' : `Cash was ${formatMoney(Math.abs(lastGap))} ${lastGap < 0 ? 'short' : 'over'}`}
              bad={lastGap < 0}
              body={`Last counted ${timeAgo(lastCount.counted_on)}.`}
              onClick={() => onPanel('count')}
            />
          )}
        </ul>
      )}

      <div className="mt-3 grid grid-cols-5 gap-2 max-[359px]:gap-1.5">
        <Tool icon="message" label="Remind" count={behindCount} onClick={() => onPanel('remind')} />
        <Tool icon="coins" label="Count" onClick={() => onPanel('count')} />
        <Tool icon="clock" label="History" onClick={() => onPanel('history')} />
        <Tool icon="download" label="Export" onClick={() => onPanel('export')} />
        <Tool icon="settings" label="Settings" onClick={() => onPanel('settings')} />
      </div>

      {partner.notes && (
        <section className="mt-7">
          <SectionHead title="Notes" />
          <p className="panel whitespace-pre-line px-4 py-3.5 text-ink-700">{partner.notes}</p>
        </section>
      )}
    </div>
  )
}

function Tool({ icon, label, count = 0, onClick }: { icon: IconName; label: string; count?: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={count ? `${label}: ${count} behind` : undefined}
      className="tap flex h-[4.25rem] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[20px] bg-well text-[12px] font-medium text-ink-700 hover:text-ink-900 max-[359px]:text-[11px]"
    >
      <span className="relative">
        <Icon name={icon} size={21} />
        {count > 0 && <span className="num absolute -right-3 -top-2 min-w-[17px] rounded-full bg-rose-600 px-1 text-center text-[11px] font-semibold leading-[17px] text-well">{count}</span>}
      </span>
      {label}
    </button>
  )
}

function Notice({ title, body, bad, onClick }: { title: string; body: string; bad?: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="tap flex w-full items-center gap-4 py-3.5 text-left">
        <span className="num min-w-0 flex-1">
          <span className={`block font-semibold ${bad ? 'text-rose-600' : 'text-ink-900'}`}>{title}</span>
          <span className="mt-0.5 block text-[14px] text-ink-500">{body}</span>
        </span>
        <Icon name="chevron-right" size={18} className="shrink-0 text-ink-400" />
      </button>
    </li>
  )
}
