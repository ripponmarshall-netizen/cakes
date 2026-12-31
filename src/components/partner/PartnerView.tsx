import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useToday } from '../../hooks/useToday'
import { useMedia } from '../../hooks/useMedia'
import { useLast } from '../../hooks/usePresence'
import { usePartnerData } from '../../hooks/usePartnerData'
import { cycleMonths, nowTask, periodRows, summarizePartner, type DrawShare } from '../../lib/calc'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { LoadError } from '../ui/LoadError'
import { Note } from '../ui/Note'
import { PageSkeleton } from '../ui/Skeleton'
import { PartnerForm } from './PartnerForm'
import { PaymentsTab, type CalendarView } from './PaymentsTab'
import { MembersTab } from './MembersTab'
import { DrawsTab } from './DrawsTab'
import { TodayTab, type Panel } from './TodayTab'
import { TabBar, tabs, type Tab } from './TabBar'
import { ContributionModal } from './ContributionModal'
import { RecordModal } from './RecordModal'
import { PayoutModal } from './PayoutModal'
import { RemindModal } from './RemindModal'
import { HistoryModal } from './HistoryModal'
import { ExportModal } from './ExportModal'
import { CashCountModal } from './CashCountModal'
import { NextRoundModal } from './NextRoundModal'
import type { PartnerCtx } from './shared'

/** What the home screen asked for when it opened this partner: go straight to the thing its card was about. */
export type Intent = 'now' | null

export function PartnerView({ partnerId, intent, onGone, onOpen }: { partnerId: string; intent?: Intent; onGone: () => void; onOpen: (id: string) => void }) {
  const data = usePartnerData(partnerId)
  const { partner, members, contributions, payouts, reminders, cashCounts, ready, error, refresh } = data
  const [tab, setTab] = useState<Tab>('today')
  // Which way the new page comes in from: the side its tab is on.
  const [from, setFrom] = useState(1)
  const [month, setMonth] = useState<number | null>(null)
  const [view, setView] = useState<CalendarView>('month')
  const [memberId, setMemberId] = useState<string | 'new' | null>(null)
  const [paying, setPaying] = useState<DrawShare | null>(null)
  const [recording, setRecording] = useState<{ memberId: string; period: number } | null>(null)
  const [adding, setAdding] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const today = useToday()
  // An iPad in landscape: Today stays on the left, and the other tabs open beside it.
  const wide = useMedia('(min-width: 1024px)')
  const right = useRef<HTMLDivElement>(null)

  const summary = useMemo(
    () => (partner ? summarizePartner(partner, members, contributions, payouts) : null),
    // Also when the date changes: what's due depends on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [partner, members, contributions, payouts, today],
  )
  const months = useMemo(() => (partner && summary ? cycleMonths(partner, members, contributions, summary) : []), [partner, members, contributions, summary])

  // The last one stays while its sheet slides away.
  const recordPeriod = useLast(recording)?.period ?? 1
  const recordRow = useMemo(
    () => (partner && recording ? (periodRows(partner, members, contributions, recording.period).find((r) => r.member.id === recording.memberId) ?? null) : null),
    [partner, members, contributions, recording],
  )

  // Came here to do the thing on the home screen's card: open it once the figures are in.
  const wanted = useRef(intent)
  useEffect(() => {
    if (!wanted.current || !ready || !summary) return
    wanted.current = null
    const task = nowTask(summary)
    if (task.kind === 'draw') setPaying(task.share)
    else if (task.kind === 'collect') setPanel('remind')
    else if (task.kind === 'empty') {
      setTab('members')
      setMemberId('new')
    } else if (task.kind === 'finished') setPanel('next')
    else setPanel('count')
  }, [ready, summary])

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
  const active: Tab = wide && tab === 'today' ? 'calendar' : tab
  const period = month ?? Math.min(Math.max(summary.period, 1), partner.term_months)
  const nextShare = summary.nextDraw?.shares.find((s) => !s.payout)

  function openTab(t: Tab) {
    if (t === active) return
    const at = (x: Tab) => tabs.findIndex((o) => o.value === x)
    setFrom(at(t) > at(active) ? 1 : -1)
    setTab(t)
    // Each page starts at its top.
    if (!wide) window.scrollTo({ top: 0, behavior: 'instant' })
    else if (right.current && right.current.getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function openMonth(p: number) {
    setMonth(p)
    setView('month')
    openTab('calendar')
  }
  function addMember() {
    openTab('members')
    setMemberId('new')
  }

  const todayPage = (
    <TodayTab
      ctx={ctx}
      months={months}
      onPay={setPaying}
      onRecord={(id, p) => setRecording({ memberId: id, period: p })}
      onPanel={setPanel}
      onTab={openTab}
      onMonth={openMonth}
      onAddMember={addMember}
    />
  )

  return (
    <div className="reveal pb-16">
      {error && (
        <Note tone="gold" className="mb-5">
          Showing the copy saved on this phone. {error}
        </Note>
      )}
      <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10">
        {wide && <div>{todayPage}</div>}
        <div ref={right} key={active} className="page-slide min-w-0" style={{ '--from': from } as CSSProperties}>
          {active === 'today' && todayPage}
          {active === 'calendar' && (
            <PaymentsTab
              ctx={ctx}
              months={months}
              period={period}
              onPeriod={setMonth}
              view={view}
              onView={setView}
              onRecord={(id, p) => setRecording({ memberId: id, period: p })}
              onAddMembers={addMember}
            />
          )}
          {active === 'draws' && <DrawsTab ctx={ctx} onPay={setPaying} />}
          {active === 'members' && <MembersTab ctx={ctx} openId={memberId} onOpen={setMemberId} />}
        </div>
      </div>

      <TabBar value={active} wide={wide} onChange={openTab} onAdd={() => setAdding(true)} />

      <PartnerForm
        open={panel === 'settings'}
        onClose={() => setPanel(null)}
        partner={partner}
        totalHands={summary.totalHands}
        members={members}
        schedule={summary.schedule}
        hasActivity={contributions.length + payouts.length > 0}
        onSaved={refresh}
        onDeleted={onGone}
        onNextRound={() => setPanel('next')}
      />
      <RecordModal
        ctx={ctx}
        open={adding}
        onClose={() => setAdding(false)}
        onPayment={(id, p) => {
          setAdding(false)
          setRecording({ memberId: id, period: p })
        }}
        onPayout={
          nextShare &&
          (() => {
            setAdding(false)
            setPaying(nextShare)
          })
        }
        onCount={() => {
          setAdding(false)
          setPanel('count')
        }}
        onAddMember={() => {
          setAdding(false)
          addMember()
        }}
      />
      <ContributionModal ctx={ctx} row={recordRow} period={recordPeriod} onClose={() => setRecording(null)} />
      <CashCountModal ctx={ctx} open={panel === 'count'} onClose={() => setPanel(null)} />
      <NextRoundModal ctx={ctx} open={panel === 'next'} onClose={() => setPanel(null)} onCreated={onOpen} />
      <PayoutModal ctx={ctx} share={paying} onClose={() => setPaying(null)} />
      <RemindModal ctx={ctx} open={panel === 'remind'} onClose={() => setPanel(null)} />
      <ExportModal ctx={ctx} open={panel === 'export'} onClose={() => setPanel(null)} />
      <HistoryModal ctx={ctx} open={panel === 'history'} onClose={() => setPanel(null)} />
    </div>
  )
}
