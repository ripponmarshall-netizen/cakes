import { useEffect, useMemo, useRef, useState } from 'react'
import { useToday } from '../../hooks/useToday'
import { usePartnerData } from '../../hooks/usePartnerData'
import { summarizePartner, type DrawShare, type MemberSummary } from '../../lib/calc'
import { firstName } from '../../lib/whatsapp'
import { formatDate, formatHands, formatMoney, periodLabel, plural, timeAgo } from '../../lib/format'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon, type IconName } from '../ui/Icon'
import { Segmented } from '../ui/Input'
import { CardMoney } from '../ui/AnimatedMoney'
import { Avatar } from '../ui/Avatar'
import { CycleRing } from '../ui/CycleRing'
import { LoadError } from '../ui/LoadError'
import { Note } from '../ui/Note'
import { PageSkeleton } from '../ui/Skeleton'
import { cycleSegments } from '../../lib/ring'
import { PartnerForm } from './PartnerForm'
import { PaymentsTab } from './PaymentsTab'
import { MembersTab } from './MembersTab'
import { DrawsTab } from './DrawsTab'
import { PayoutModal } from './PayoutModal'
import { RemindModal } from './RemindModal'
import { HistoryModal } from './HistoryModal'
import { ExportModal } from './ExportModal'
import { CashCountModal } from './CashCountModal'
import { NextRoundModal } from './NextRoundModal'
import { SectionHead, Stats, type PartnerCtx } from './shared'

type Tab = 'payments' | 'draws' | 'members'

export function PartnerView({ partnerId, onGone, onOpen }: { partnerId: string; onGone: () => void; onOpen: (id: string) => void }) {
  const data = usePartnerData(partnerId)
  const { partner, members, contributions, payouts, reminders, cashCounts, ready, error, refresh } = data
  const [tab, setTab] = useState<Tab | null>(null)
  const [editing, setEditing] = useState(false)
  const [paying, setPaying] = useState<DrawShare | null>(null)
  const [panel, setPanel] = useState<'remind' | 'export' | 'history' | 'count' | 'next' | null>(null)
  const today = useToday()
  const tabBar = useRef<HTMLDivElement>(null)

  const summary = useMemo(
    () => (partner ? summarizePartner(partner, members, contributions, payouts) : null),
    // Also when the date changes: what's due depends on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [partner, members, contributions, payouts, today],
  )

  // Settle on the opening tab once. Working it out on every render threw you out
  // of Members the moment the first one was added, with the rest still to go.
  const opening: Tab | null = ready && summary ? (summary.members.length ? 'payments' : 'members') : null
  useEffect(() => {
    if (opening) setTab((t) => t ?? opening)
  }, [opening])

  // The partner's name in the browser tab and the app switcher.
  const name = partner?.name
  useEffect(() => {
    if (!name) return
    const before = document.title
    document.title = `${name} · Partner Ledger`
    return () => {
      document.title = before
    }
  }, [name])

  // Without every payment and draw, members would show as unpaid when they aren't.
  if (!ready) return error ? <LoadError message={error} retry={refresh} /> : <PageSkeleton />
  if (!partner || !summary) {
    return (
      <EmptyState title="Partner not found" action={<Button onClick={onGone}>Back to partners</Button>}>
        It may have been deleted.
      </EmptyState>
    )
  }

  const ctx: PartnerCtx = { partner, members, contributions, payouts, reminders, cashCounts, summary, refresh }
  const activeTab: Tab = tab ?? (summary.members.length ? 'payments' : 'members')
  const { status, period, terms } = summary
  const next = summary.nextDraw
  const nextShares = next ? next.shares.filter((s) => !s.payout) : []
  const behindCount = summary.members.filter((m) => m.behind > 0).length
  // Counted in draw slots (two half hands share one), matching the Draws tab.
  const drawsDone = summary.schedule.filter((s) => s.done).length
  // By the day it was counted: a count can be entered a day or two late.
  const lastCount = cashCounts.reduce<(typeof cashCounts)[number] | null>((a, c) => (!a || c.counted_on > a.counted_on || (c.counted_on === a.counted_on && c.created_at > a.created_at) ? c : a), null)
  const lastGap = lastCount ? Math.round((Number(lastCount.counted) - Number(lastCount.expected)) * 100) / 100 : 0
  // Offer the next round in the last month, and once the cycle is over.
  const nearEnd = status === 'complete' || (status === 'active' && period >= partner.term_months)

  const dueShare = next && next.period <= summary.rawPeriod ? nextShares[0] : undefined
  // Paying is only the thing to do if the pot can cover it (arrears can come out of the draw itself).
  const dueOwes = summary.members.find((m) => m.member.id === dueShare?.memberId)?.behind ?? 0
  const covered = !!dueShare && summary.pot + dueOwes >= dueShare.gross
  const dueName = dueShare && (covered || behindCount === 0) && members.find((m) => m.id === dueShare.memberId)?.name
  const cta: { label: string; run: () => void } =
    summary.members.length === 0
      ? { label: 'Add members', run: () => openTab('members') }
      : dueShare && dueName
        ? { label: `Pay ${firstName(dueName).slice(0, 14)}`, run: () => setPaying(dueShare) }
        : behindCount > 0
          ? { label: `Remind ${behindCount}`, run: () => setPanel('remind') }
          : status === 'complete'
            ? { label: 'Next round', run: () => setPanel('next') }
            : { label: 'Count cash', run: () => setPanel('count') }

  function openTab(t: Tab) {
    setTab(t)
    // If the tab bar is pinned under the header, bring the new tab's top into
    // view. Measured on its column: a pinned bar reports where it's pinned.
    const el = tabBar.current?.parentElement
    if (!el) return
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 64
    const top = el.getBoundingClientRect().top
    if (top < header) window.scrollTo({ top: window.scrollY + top - header, behavior: 'instant' })
  }

  return (
    // On an iPad in landscape: the partner's summary on the left, the tabs beside it.
    <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-14">
      <div>
        {error && (
          <Note tone="gold" className="mb-5">
            Showing the copy saved on this phone. {error}
          </Note>
        )}
        <div className="flex items-center justify-between gap-5 pb-5">
          <div className="min-w-0 text-blush">
            <p className="num text-[19px] font-light">
              {status === 'active' && periodLabel(partner.start_date, period)}
              {status === 'upcoming' && <>Starts {formatDate(partner.start_date)}</>}
              {status === 'complete' && 'Cycle finished'}
            </p>
            <h1 className="title break-words text-[26px] !text-blush">{partner.name}</h1>
            <p className="num mt-1 text-[14px] text-ink-500">
              {formatHands(summary.totalHands)} at {formatMoney(terms.hand)}
            </p>
          </div>
          <CycleRing segments={cycleSegments(partner, summary)} size={82} stroke={10}>
            <span className="fig text-[22px] text-ink-900">{status === 'upcoming' ? partner.term_months : period}</span>
            <span className="num mt-0.5 text-[11.5px] text-ink-500">{status === 'upcoming' ? 'months' : `of ${partner.term_months}`}</span>
          </CycleRing>
        </div>

        <section className="card flex min-h-[13.25rem] flex-col items-start p-6 pr-[112px]">
          <p className="text-[15px] font-medium text-card-ink/85">In the pot</p>
          <CardMoney value={summary.pot} taken={180} className="mt-2" />
          <p className="num mb-5 mt-3 text-[14px] leading-[1.4] text-card-ink/85">
            {summary.pot < 0
              ? 'More has gone out than came in. Check for a missing payment or a draw paid early.'
              : summary.behind > 0
                ? `Should be ${formatMoney(summary.potIfPaidUp)}, with ${formatMoney(summary.behind)} still owed`
                : status === 'upcoming'
                  ? 'Nothing due yet'
                  : 'Everyone is paid up'}
          </p>
          {/* The one thing most worth doing now. */}
          <button type="button" onClick={cta.run} className="tap mt-auto h-12 rounded-[18px] bg-card-well px-5 text-[15px] font-semibold text-white shadow-tile">
            {cta.label}
          </button>
          <SeatPill members={summary.members} onClick={() => openTab('members')} />
        </section>

        <div className="mt-10">
          <Stats
            stats={[
              { label: 'Collected', value: summary.collected },
              { label: 'Paid out', value: summary.paidOutNet, sub: () => plural(drawsDone, 'draw') },
              { label: 'Your fees', value: summary.feesEarned, sub: summary.feesProjected > summary.feesEarned ? (money) => `of ${money(summary.feesProjected)}` : undefined },
            ]}
          />
        </div>

        <div className="stagger mt-3 grid grid-cols-5 gap-2 max-[359px]:gap-1.5">
          <Tool icon="message" label="Remind" count={behindCount} onClick={() => setPanel('remind')} />
          <Tool icon="coins" label="Count" onClick={() => setPanel('count')} />
          <Tool icon="clock" label="History" onClick={() => setPanel('history')} />
          <Tool icon="download" label="Export" onClick={() => setPanel('export')} />
          <Tool icon="settings" label="Settings" onClick={() => setEditing(true)} />
        </div>

        {(nearEnd || summary.exposure > 0 || lastCount) && (
          <ul className="rows stagger mt-3">
            {nearEnd && (
              <Notice
                title={status === 'complete' ? 'This round is finished' : 'Last month of this round'}
                body="Start the next one with the same members and settings."
                onClick={() => setPanel('next')}
              />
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
                onClick={() => openTab('members')}
              />
            )}
            {lastCount && (
              <Notice
                title={lastGap === 0 ? 'Cash matched the ledger' : `Cash was ${formatMoney(Math.abs(lastGap))} ${lastGap < 0 ? 'short' : 'over'}`}
                bad={lastGap < 0}
                body={`Last counted ${timeAgo(lastCount.counted_on)}.`}
                onClick={() => setPanel('count')}
              />
            )}
          </ul>
        )}

        {next && nextShares.length > 0 && (
          // Keyed by draw: once one is paid, the next ticket feeds in.
          <section key={`${next.index}-${nextShares.length}`} className="mt-4 animate-ticket drop-shadow-lg">
            <div className="ticket bg-raised pb-2">
              <div className="ticket-stub">
                <h2 className="rounded-lg bg-well px-3.5 py-1.5 text-[14px] font-semibold text-ink-900">Next draw</h2>
                <span className={`num text-[14px] ${next.period < summary.rawPeriod ? 'font-medium text-rose-700' : 'text-ink-600'}`}>
                  {next.period < summary.rawPeriod && 'Overdue since '}
                  {periodLabel(partner.start_date, next.period)}
                </span>
              </div>
              <ul className="px-5">
                {nextShares.map((share) => {
                  const m = summary.members.find((x) => x.member.id === share.memberId)
                  if (!m) return null
                  return (
                    <li key={`${share.memberId}-${share.handNo}`} className="flex items-center gap-3 py-3.5">
                      <Avatar id={m.member.id} name={m.member.name} size={46} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink-900">
                          {m.member.name}
                          {share.half ? <span className="font-normal text-ink-600">, ½ hand</span> : m.hands > 1 && <span className="font-normal text-ink-600">, hand {share.handNo}</span>}
                        </p>
                        <p className="num text-[14px] text-ink-600">
                          <span className="fig text-[16px] text-ink-900">{formatMoney(share.net)}</span>
                          {share.fee > 0 && <span className="block">after {formatMoney(share.fee)} fee</span>}
                        </p>
                        {m.behind > 0 && <p className="num text-[14px] font-medium text-rose-700">Owes {formatMoney(m.behind)}</p>}
                      </div>
                      <Button variant="accent" size="sm" onClick={() => setPaying(share)} aria-label={`Pay out ${m.member.name}`}>
                        Pay out
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>
        )}
      </div>

      <div className="mt-9 lg:mt-0">
        <div ref={tabBar} className="sticky top-[var(--header-h,3.5rem)] z-20 -mx-5 bg-canvas px-5 py-2 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
          <Segmented
            size="lg"
            label="Partner sections"
            value={activeTab}
            onChange={openTab}
            options={[
              { value: 'payments', label: 'Payments' },
              { value: 'draws', label: 'Draws' },
              { value: 'members', label: 'Members' },
            ]}
          />
        </div>

        <div key={activeTab} className="pt-4">
          {activeTab === 'payments' && <PaymentsTab ctx={ctx} onAddMembers={() => openTab('members')} />}
          {activeTab === 'members' && <MembersTab ctx={ctx} />}
          {activeTab === 'draws' && <DrawsTab ctx={ctx} onPay={setPaying} />}
        </div>

        {partner.notes && (
          <section className="mt-9">
            <SectionHead title="Notes" />
            <p className="panel whitespace-pre-line px-4 py-3.5 text-ink-700">{partner.notes}</p>
          </section>
        )}
      </div>

      <PartnerForm
        open={editing}
        onClose={() => setEditing(false)}
        partner={partner}
        totalHands={summary.totalHands}
        members={members}
        schedule={summary.schedule}
        hasActivity={contributions.length + payouts.length > 0}
        onSaved={refresh}
        onDeleted={onGone}
        onNextRound={() => {
          setEditing(false)
          setPanel('next')
        }}
      />
      <CashCountModal ctx={ctx} open={panel === 'count'} onClose={() => setPanel(null)} />
      <NextRoundModal ctx={ctx} open={panel === 'next'} onClose={() => setPanel(null)} onCreated={onOpen} />
      <PayoutModal ctx={ctx} share={paying} onClose={() => setPaying(null)} />
      <RemindModal ctx={ctx} open={panel === 'remind'} onClose={() => setPanel(null)} />
      <ExportModal ctx={ctx} open={panel === 'export'} onClose={() => setPanel(null)} />
      <HistoryModal ctx={ctx} open={panel === 'history'} onClose={() => setPanel(null)} />
    </div>
  )
}

/** Who's in the circle: a white pill of faces hanging off the card. */
function SeatPill({ members, onClick }: { members: MemberSummary[]; onClick: () => void }) {
  const shown = members.slice(0, 4)
  const more = members.length - shown.length
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${plural(members.length, 'member')}: see them`}
      className="tap stagger absolute -bottom-6 right-6 flex w-[66px] flex-col items-center rounded-[26px] bg-white py-3 shadow-pop"
    >
      {shown.map((m, i) => (
        <Avatar key={m.member.id} id={m.member.id} name={m.member.name} size={42} className={i ? '-mt-2.5' : ''} />
      ))}
      <span className={`num relative flex h-[42px] w-[42px] items-center justify-center rounded-full border-2 border-white bg-accent-500 text-[14px] font-bold text-accent-ink ${shown.length ? '-mt-2.5' : ''}`}>
        {more > 0 ? `+${more}` : <Icon name="plus" size={17} strokeWidth={2.5} />}
      </span>
    </button>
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
        {count > 0 && (
          <span className="num absolute -right-3 -top-2 min-w-[17px] rounded-full bg-rose-600 px-1 text-center text-[11px] font-semibold leading-[17px] text-canvas">{count}</span>
        )}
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
