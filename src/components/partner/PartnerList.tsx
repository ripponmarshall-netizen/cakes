import { useMemo, useState } from 'react'
import { useLedger } from '../../hooks/usePartnerData'
import { drawsDueSoon, nowTask, periodStartDate, summarizePartner, toCents, type NowTask, type PartnerSummary } from '../../lib/calc'
import { downloadFile } from '../../lib/csv'
import { formatDate, formatMoney, plural, todayIso } from '../../lib/format'
import { nowWords } from '../../lib/now'
import { cycleSegments } from '../../lib/ring'
import { useToday } from '../../hooks/useToday'
import { fetchAll } from '../../lib/fetchAll'
import type { Partner } from '../../lib/types'
import { useToast } from '../ui/Toast'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { PotFigure } from '../ui/AnimatedMoney'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { CycleRing } from '../ui/CycleRing'
import { DateTile } from '../ui/DateTile'
import { LoadError } from '../ui/LoadError'
import { Note } from '../ui/Note'
import { PageSkeleton } from '../ui/Skeleton'
import { PartnerForm } from './PartnerForm'
import { NowCard } from './NowCard'
import type { Intent } from './PartnerView'
import { PageHead, RoundButton, SectionHead, Stats } from './shared'

interface Row {
  partner: Partner
  summary: PartnerSummary
}

/** Which partner's task goes in the card at the top: a late draw, a draw, then money to collect. */
function pressing(t: NowTask): number {
  if (t.kind === 'draw') return t.overdue ? 0 : 1
  return ['collect', 'empty', 'finished', 'clear', 'upcoming'].indexOf(t.kind) + 2
}

const statusRank: Record<PartnerSummary['status'], number> = { active: 0, upcoming: 1, complete: 2 }

export function PartnerList({ onOpen }: { onOpen: (id: string, intent?: Intent) => void }) {
  const ledger = useLedger()
  const today = useToday()
  const { toast } = useToast()
  const [creating, setCreating] = useState(false)
  const [backingUp, setBackingUp] = useState(false)
  const [allOwing, setAllOwing] = useState(false)

  const rows: Row[] = useMemo(
    () =>
      ledger.partners
        .map((partner) => {
          const mine = <T extends { partner_id: string }>(xs: T[]) => xs.filter((x) => x.partner_id === partner.id)
          return {
            partner,
            summary: summarizePartner(partner, mine(ledger.members), mine(ledger.contributions), mine(ledger.payouts)),
          }
        })
        // Running partners first, then the ones still to start, finished ones last.
        .sort((a, b) => statusRank[a.summary.status] - statusRank[b.summary.status] || a.partner.start_date.localeCompare(b.partner.start_date)),
    // Also when the date changes: what's due depends on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ledger.partners, ledger.members, ledger.contributions, ledger.payouts, today],
  )

  // Summed in cents so many partners don't add up to J$0.30000000004.
  const sum = (pick: (s: PartnerSummary) => number) => rows.reduce((n, r) => n + toCents(pick(r.summary)), 0) / 100
  const totals = {
    pot: sum((s) => s.pot),
    potIfPaidUp: sum((s) => s.potIfPaidUp),
    behind: sum((s) => s.behind),
    exposure: sum((s) => s.exposure),
    feesEarned: sum((s) => s.feesEarned),
    feesProjected: sum((s) => s.feesProjected),
  }
  const dueSoon = rows
    .flatMap(({ partner, summary }) =>
      drawsDueSoon(partner, summary).map((share) => ({
        partner,
        share,
        member: summary.members.find((m) => m.member.id === share.memberId)?.member,
        overdue: share.period < summary.rawPeriod,
      })),
    )
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.share.period - b.share.period)

  const owing = rows
    .flatMap(({ partner, summary }) => summary.members.filter((m) => m.behind > 0).map((m) => ({ partner, m })))
    .sort((a, b) => (b.m.risk === 'high' ? 1 : 0) - (a.m.risk === 'high' ? 1 : 0) || b.m.behind - a.m.behind)

  async function backup() {
    setBackingUp(true)
    const [audit, reminders, cashCounts] = await Promise.all([fetchAll('audit_log'), fetchAll('reminders', 'created_at'), fetchAll('cash_counts', 'created_at')])
    setBackingUp(false)
    const payload = {
      app: 'partner-ledger',
      exported_at: new Date().toISOString(),
      partners: ledger.partners,
      members: ledger.members,
      contributions: ledger.contributions,
      payouts: ledger.payouts,
      cash_counts: cashCounts.data,
      reminders: reminders.data,
      audit_log: audit.data,
    }
    downloadFile(`partner-ledger-backup-${todayIso()}.json`, JSON.stringify(payload, null, 2), 'application/json')
    const missing = [audit.error && 'history', cashCounts.error && 'cash counts', reminders.error && 'reminders'].filter(Boolean)
    if (missing.length) toast(`Backup saved without ${missing.join(', ')}: ${audit.error || cashCounts.error || reminders.error}`, 'error')
    else toast('Backup saved')
  }

  const owed = <T,>(xs: T[], pick: (x: T) => number) => formatMoney(xs.reduce((n, x) => n + toCents(pick(x)), 0) / 100)

  // Some of the figures are missing: say so, rather than show wrong totals or "no partners".
  if (!ledger.ready) return ledger.error ? <LoadError message={ledger.error} retry={ledger.reload} /> : <PageSkeleton />

  const negative = rows.filter((r) => r.summary.pot < 0).length
  const top = rows.map((r) => ({ ...r, task: nowTask(r.summary) })).sort((a, b) => pressing(a.task) - pressing(b.task))[0]
  const words = top && nowWords(top.partner, top.summary, top.task)
  // The draw in the card isn't repeated in the list under it.
  const onCard = top?.task.kind === 'draw' ? top.task.share : null
  const drawsNext = dueSoon.filter((d) => !(d.partner.id === top?.partner.id && d.share.slotIndex === onCard?.slotIndex && d.share.memberId === onCard.memberId))

  return (
    <div className="reveal">
      {ledger.error && (
        <Note tone="gold" className="mb-5">
          Showing the copy saved on this phone. {ledger.error}
        </Note>
      )}
      <PageHead
        title="Partners"
        right={
          rows.length > 0 && (
            <RoundButton label="New partner" onClick={() => setCreating(true)}>
              <Icon name="plus" size={21} strokeWidth={2.1} />
            </RoundButton>
          )
        }
      />

      {rows.length === 0 ? (
        <EmptyState title="Start your first partner" action={<Button onClick={() => setCreating(true)}>New partner</Button>}>
          Set the hand, how many months it runs and your fee. Then add members and start ticking off payments.
        </EmptyState>
      ) : (
        // iPad in landscape: what needs doing on the left, the partners and totals beside it.
        <div className="space-y-7 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10 lg:space-y-0">
          <div className="space-y-7">
            {words && (
              <div className="animate-rise">
                <NowCard
                  label={words.label}
                  right={words.right}
                  urgent={words.urgent}
                  title={words.title}
                  sub={rows.length > 1 ? [words.sub, top.partner.name].filter(Boolean).join(' ') : words.sub}
                  action={{ label: words.action, onClick: () => onOpen(top.partner.id, 'now') }}
                />
              </div>
            )}

            {drawsNext.length > 0 && (
              <section>
                <SectionHead title="Draws to pay" right={owed(drawsNext, (d) => d.share.net)} />
                <ul className="cards">
                  {drawsNext.map(({ partner, share, member, overdue }) => {
                    const start = periodStartDate(partner.start_date, share.period)
                    return (
                      <li key={`${partner.id}-${share.slotIndex}-${share.memberId}`}>
                        <button type="button" onClick={() => onOpen(partner.id)} className="tap flex w-full items-center gap-3.5 p-2.5 pr-5 text-left">
                          <DateTile top={start.toLocaleDateString('en-US', { month: 'short' })} bottom={String(start.getDate())} tone={overdue ? 'now' : 'plain'} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-ink-900">{member?.name ?? 'Former member'}</span>
                            <span className={`block truncate text-[14px] ${overdue ? 'font-medium text-rose-600' : 'text-ink-500'}`}>{overdue ? 'Overdue' : partner.name}</span>
                          </span>
                          <span className="fig shrink-0 text-[16px] text-ink-900">{formatMoney(share.net)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            {owing.length > 0 && (
              <section>
                <SectionHead title="Behind on payments" right={owed(owing, (o) => o.m.behind)} />
                <ul className="cards">
                  {(allOwing ? owing : owing.slice(0, 5)).map(({ partner, m }) => (
                    <li key={m.member.id}>
                      <button type="button" onClick={() => onOpen(partner.id)} className="tap flex w-full items-center gap-3.5 py-3 pl-3.5 pr-5 text-left">
                        <Avatar id={m.member.id} name={m.member.name} size={44} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-ink-900">{m.member.name}</span>
                          <span className={`block truncate text-[14px] ${m.risk === 'high' ? 'font-medium text-rose-600' : 'text-ink-500'}`}>{m.risk === 'high' ? 'Already drew' : partner.name}</span>
                        </span>
                        <span className="fig shrink-0 text-[16px] text-ink-900">{formatMoney(m.behind)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {owing.length > 5 && (
                  <button type="button" onClick={() => setAllOwing((v) => !v)} className="tap mt-1 h-11 text-[15px] font-semibold text-brand-700">
                    {allOwing ? 'Show fewer' : `See all ${owing.length}`}
                  </button>
                )}
              </section>
            )}
          </div>

          <div className="space-y-7">
            <section>
              {rows.length > 1 && <SectionHead title="Your partners" />}
              <ul className="cards">
                {rows.map((r) => (
                  <PartnerRow key={r.partner.id} row={r} onOpen={() => onOpen(r.partner.id)} />
                ))}
              </ul>
            </section>

            <section>
              <div className="panel px-5 pb-5 pt-4">
                <div className="flex min-h-[2rem] items-center justify-between gap-3">
                  <h2 className="text-[15px] font-medium text-ink-500">Cash in hand</h2>
                  {negative > 0 ? (
                    <Badge chip tone="red">{plural(negative, 'pot')} below zero</Badge>
                  ) : totals.behind > 0 ? (
                    <Badge chip tone="red">{formatMoney(totals.behind)} owed</Badge>
                  ) : (
                    <Badge chip tone="green">All paid up</Badge>
                  )}
                </div>
                <PotFigure value={totals.pot} taken={84} className="mt-1 text-ink-900" />
                {(negative > 0 || totals.behind > 0) && (
                  <p className="num mt-1.5 text-[14px] text-ink-500">
                    {negative > 0 ? 'More has been paid out than collected there.' : `It would be ${formatMoney(totals.potIfPaidUp)} if nobody owed.`}
                  </p>
                )}
              </div>
              <div className="mt-2">
                <Stats
                  stats={[
                    { label: 'Owed now', value: totals.behind },
                    { label: 'At risk', value: totals.exposure },
                    { label: 'Your fees', value: totals.feesEarned, sub: totals.feesProjected > totals.feesEarned ? (money) => `of ${money(totals.feesProjected)}` : undefined },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={backup}
                disabled={backingUp}
                className="tap mt-4 flex min-h-[44px] items-center gap-2.5 text-left text-[14px] text-ink-500 hover:text-ink-900 disabled:opacity-50"
              >
                <Icon name="download" size={17} className="shrink-0" /> {backingUp ? 'Preparing the backup…' : 'Download a backup of everything'}
              </button>
            </section>
          </div>
        </div>
      )}

      <PartnerForm open={creating} onClose={() => setCreating(false)} onCreated={(id) => onOpen(id)} />
    </div>
  )
}

function PartnerRow({ row, onOpen }: { row: Row; onOpen: () => void }) {
  const { partner, summary: s } = row
  const when =
    s.status === 'upcoming' ? `Starts ${formatDate(partner.start_date)}` : s.status === 'complete' ? 'Finished' : `Month ${s.period} of ${partner.term_months}`
  return (
    <li>
      <button type="button" onClick={onOpen} className="tap flex w-full items-center gap-4 p-4 pr-5 text-left">
        <CycleRing segments={cycleSegments(partner, s)} size={52} stroke={6.5}>
          <span className="fig text-[16px] text-ink-900">{s.status === 'upcoming' ? partner.term_months : s.period}</span>
        </CycleRing>
        <span className="min-w-0 flex-1">
          <span className="title line-clamp-2 break-words text-[17px]">{partner.name}</span>
          <span className="num mt-1 block text-[14px] text-ink-500">{when}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`fig block text-[17px] ${s.pot < 0 ? 'text-rose-600' : 'text-ink-900'}`}>{formatMoney(s.pot)}</span>
          <span className={`num mt-0.5 block text-[14px] ${s.behind > 0 ? 'text-rose-600' : 'text-ink-500'}`}>
            {s.behind > 0 ? `${formatMoney(s.behind)} owed` : s.status === 'active' ? 'Paid up' : 'In the pot'}
          </span>
        </span>
      </button>
    </li>
  )
}
