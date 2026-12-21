import { useEffect, useMemo, useRef, useState } from 'react'
import { usePartnerData } from '../../hooks/usePartnerData'
import { summarizePartner, type DrawShare } from '../../lib/calc'
import { formatDate, formatHands, formatMoney, periodLabel, plural, timeAgo } from '../../lib/format'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon, type IconName } from '../ui/Icon'
import { Segmented } from '../ui/Input'
import { AnimatedMoney } from '../ui/AnimatedMoney'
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
import { CoverStats, SectionHead, type PartnerCtx } from './shared'

type Tab = 'payments' | 'draws' | 'members'

export function PartnerView({ partnerId, onGone, onOpen }: { partnerId: string; onGone: () => void; onOpen: (id: string) => void }) {
  const data = usePartnerData(partnerId)
  const { partner, members, contributions, payouts, reminders, cashCounts, ready, error, refresh } = data
  const [tab, setTab] = useState<Tab | null>(null)
  const [editing, setEditing] = useState(false)
  const [paying, setPaying] = useState<DrawShare | null>(null)
  const [panel, setPanel] = useState<'remind' | 'export' | 'history' | 'count' | 'next' | null>(null)
  const tabBar = useRef<HTMLDivElement>(null)

  const summary = useMemo(
    () => (partner ? summarizePartner(partner, members, contributions, payouts) : null),
    [partner, members, contributions, payouts],
  )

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
        <section className="cover p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 pt-0.5">
              <h1 className="title break-words text-[23px] !text-white">{partner.name}</h1>
              <p className="num mt-2 text-[14px] leading-[1.45] text-white/75">
                {status === 'active' && periodLabel(partner.start_date, period)}
                {status === 'upcoming' && <>Starts {formatDate(partner.start_date)}</>}
                {status === 'complete' && 'Cycle finished'}
                <br />
                {formatHands(summary.totalHands)} at {formatMoney(terms.hand)}
              </p>
            </div>
            <CycleRing cover segments={cycleSegments(partner, summary)} size={104} stroke={12}>
              <span className="sr-only">
                Month {period} of {partner.term_months}
              </span>
              <span className="fig text-[25px] text-white">{status === 'upcoming' ? partner.term_months : period}</span>
              <span className="num mt-1 text-[12px] text-white/70">{status === 'upcoming' ? 'months' : `of ${partner.term_months}`}</span>
            </CycleRing>
          </div>

          <p className="mt-6 text-[15px] text-white/75">In the pot</p>
          {/* Scales down on narrow phones, so a seven-figure pot stays inside the cover. */}
          <AnimatedMoney value={summary.pot} className="mt-1.5 block text-[clamp(32px,11.2vw,48px)] leading-none text-white" />
          <p className="num mt-3 text-[14px] text-white/75">
            {summary.pot < 0
              ? 'More has gone out than came in. Check for a missing payment or a draw paid early.'
              : summary.behind > 0
                ? `Should be ${formatMoney(summary.potIfPaidUp)}, with ${formatMoney(summary.behind)} still owed`
                : status === 'upcoming'
                  ? 'Nothing due yet'
                  : 'Everyone is paid up'}
          </p>

          <div className="mt-6 border-t border-white/20 pt-4">
            <CoverStats
              stats={[
                { label: 'Collected', value: summary.collected },
                { label: 'Paid out', value: summary.paidOutNet, sub: () => plural(drawsDone, 'draw') },
                { label: 'Your fees', value: summary.feesEarned, sub: summary.feesProjected > summary.feesEarned ? (money) => `of ${money(summary.feesProjected)}` : undefined },
              ]}
            />
          </div>
        </section>

        <div className="mt-3 grid grid-cols-5">
          <Tool icon="message" label="Remind" count={behindCount} onClick={() => setPanel('remind')} />
          <Tool icon="coins" label="Count" onClick={() => setPanel('count')} />
          <Tool icon="clock" label="History" onClick={() => setPanel('history')} />
          <Tool icon="download" label="Export" onClick={() => setPanel('export')} />
          <Tool icon="settings" label="Settings" onClick={() => setEditing(true)} />
        </div>

        {(nearEnd || summary.exposure > 0 || lastCount) && (
          <ul className="rows mt-4">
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
          <section className="mt-8">
            <SectionHead
              title="Next draw"
              right={
                next.period < summary.rawPeriod ? (
                  <span className="text-rose-600">Overdue since {periodLabel(partner.start_date, next.period)}</span>
                ) : (
                  periodLabel(partner.start_date, next.period)
                )
              }
            />
            <ul className="rows">
              {nextShares.map((share) => {
                const m = summary.members.find((x) => x.member.id === share.memberId)
                if (!m) return null
                return (
                  <li key={`${share.memberId}-${share.handNo}`} className="flex items-center gap-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink-900">
                        {m.member.name}
                        {share.half ? <span className="font-normal text-ink-500">, ½ hand</span> : m.hands > 1 && <span className="font-normal text-ink-500">, hand {share.handNo}</span>}
                      </p>
                      <p className="num mt-0.5 text-[14px] text-ink-500">
                        <span className="font-semibold text-ink-900">{formatMoney(share.net)}</span>
                        {share.fee > 0 && <> after {formatMoney(share.fee)} fee</>}
                      </p>
                      {m.behind > 0 && <p className="num text-[14px] text-rose-600">Owes {formatMoney(m.behind)}</p>}
                    </div>
                    <Button variant="accent" size="sm" onClick={() => setPaying(share)} aria-label={`Pay out ${m.member.name}`}>
                      Pay out
                    </Button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>

      <div className="mt-9 lg:mt-0">
        <div ref={tabBar} className="sticky top-[var(--header-h,3.5rem)] z-20 -mx-5 border-b border-line-soft bg-canvas px-5 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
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

        <div key={activeTab} className="animate-fade pt-5">
          {activeTab === 'payments' && <PaymentsTab ctx={ctx} onAddMembers={() => openTab('members')} />}
          {activeTab === 'members' && <MembersTab ctx={ctx} />}
          {activeTab === 'draws' && <DrawsTab ctx={ctx} onPay={setPaying} />}
        </div>

        {partner.notes && (
          <section className="mt-9">
            <SectionHead title="Notes" />
            <p className="whitespace-pre-line text-ink-600">{partner.notes}</p>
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

function Tool({ icon, label, count = 0, onClick }: { icon: IconName; label: string; count?: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={count ? `${label}: ${count} behind` : undefined}
      className="tap flex h-16 flex-col items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium text-ink-700 hover:bg-ink-50 hover:text-ink-900"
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
      <button type="button" onClick={onClick} className="tap flex w-full items-center gap-4 py-3.5 text-left hover:bg-ink-50">
        <span className="num min-w-0 flex-1">
          <span className={`block font-semibold ${bad ? 'text-rose-600' : 'text-ink-900'}`}>{title}</span>
          <span className="mt-0.5 block text-[14px] text-ink-500">{body}</span>
        </span>
        <Icon name="chevron-right" size={18} className="shrink-0 text-ink-300" />
      </button>
    </li>
  )
}
