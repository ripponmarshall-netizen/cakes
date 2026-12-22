import { useMemo, useState } from 'react'
import { useLedger } from '../../hooks/usePartnerData'
import { drawsDueSoon, summarizePartner, toCents, type PartnerSummary } from '../../lib/calc'
import { downloadFile } from '../../lib/csv'
import { formatDate, formatMoney, periodLabel, plural, todayIso } from '../../lib/format'
import { cycleSegments } from '../../lib/ring'
import { useToday } from '../../hooks/useToday'
import { fetchAll } from '../../lib/fetchAll'
import type { Partner } from '../../lib/types'
import { useToast } from '../ui/Toast'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { CardMoney } from '../ui/AnimatedMoney'
import { Avatar } from '../ui/Avatar'
import { CycleRing } from '../ui/CycleRing'
import { LoadError } from '../ui/LoadError'
import { Note } from '../ui/Note'
import { PageSkeleton } from '../ui/Skeleton'
import { PartnerForm } from './PartnerForm'
import { SectionHead, Stats } from './shared'

interface Row {
  partner: Partner
  summary: PartnerSummary
}

const statusRank: Record<PartnerSummary['status'], number> = { active: 0, upcoming: 1, complete: 2 }

export function PartnerList({ onOpen }: { onOpen: (id: string) => void }) {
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

  return (
    <div>
      {ledger.error && (
        <Note tone="gold" className="mb-5">
          Showing the copy saved on this phone. {ledger.error}
        </Note>
      )}

      {rows.length === 0 ? (
        <EmptyState title="Start your first partner" action={<Button onClick={() => setCreating(true)}>New partner</Button>}>
          Set the hand, how many months it runs and your fee. Then add members and start ticking off payments.
        </EmptyState>
      ) : (
        // iPad in landscape: the totals and what needs doing on the left, the partners beside them.
        <div className="space-y-9 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-14 lg:space-y-0">
          <div className="space-y-9">
            <section className="card p-2">
              <div className="px-4 pb-6 pt-4">
                <p className="text-[15px] font-medium text-card-ink/85">Cash in hand</p>
                <CardMoney value={totals.pot} taken={100} className="mt-2" />
                <p className="num mt-3 text-[14px] text-card-ink/85">
                  {negative > 0
                    ? `${plural(negative, 'pot is', 'pots are')} below zero: more paid out than collected`
                    : totals.behind > 0
                      ? `Should be ${formatMoney(totals.potIfPaidUp)}`
                      : 'Everyone is paid up'}
                </p>
              </div>
              <Stats
                inCard
                stats={[
                  { label: 'Owed now', value: totals.behind },
                  { label: 'At risk', value: totals.exposure },
                  { label: 'Your fees', value: totals.feesEarned, sub: totals.feesProjected > totals.feesEarned ? (money) => `of ${money(totals.feesProjected)}` : undefined },
                ]}
              />
            </section>

            {dueSoon.length > 0 && (
              <section>
                <SectionHead title="Draws to pay" right={owed(dueSoon, (d) => d.share.net)} />
                <ul className="rows stagger">
                  {dueSoon.map(({ partner, share, member, overdue }) => (
                    <LedgerRow
                      key={`${partner.id}-${share.slotIndex}-${share.memberId}`}
                      onClick={() => onOpen(partner.id)}
                      id={share.memberId}
                      name={member?.name ?? 'Former member'}
                      sub={partner.name}
                      value={formatMoney(share.net)}
                      note={overdue ? `Overdue since ${periodLabel(partner.start_date, share.period)}` : periodLabel(partner.start_date, share.period)}
                      noteTone={overdue ? 'text-rose-600' : 'text-accent-700'}
                    />
                  ))}
                </ul>
              </section>
            )}

            {owing.length > 0 && (
              <section>
                <SectionHead title="Behind on payments" right={owed(owing, (o) => o.m.behind)} />
                <ul className="rows stagger">
                  {(allOwing ? owing : owing.slice(0, 6)).map(({ partner, m }) => (
                    <LedgerRow
                      key={m.member.id}
                      onClick={() => onOpen(partner.id)}
                      id={m.member.id}
                      name={m.member.name}
                      sub={partner.name}
                      value={formatMoney(m.behind)}
                      note={m.risk === 'high' ? 'Already drew' : undefined}
                      noteTone="text-rose-600"
                    />
                  ))}
                </ul>
                {owing.length > 6 && (
                  <button type="button" onClick={() => setAllOwing((v) => !v)} className="tap h-11 text-[14px] font-semibold text-ink-600 hover:text-ink-900">
                    {allOwing ? 'Show fewer' : `Show all ${owing.length}`}
                  </button>
                )}
              </section>
            )}
          </div>

          <div>
            <SectionHead
              title="Partners"
              right={
                <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
                  <Icon name="plus" size={16} /> New
                </Button>
              }
            />
            <ul className="rows stagger">
              {rows.map((r) => (
                <PartnerRow key={r.partner.id} row={r} onOpen={() => onOpen(r.partner.id)} />
              ))}
            </ul>

            <button
              type="button"
              onClick={backup}
              disabled={backingUp}
              className="tap mt-5 flex min-h-[44px] items-center gap-2.5 text-left text-[14px] text-ink-500 hover:text-ink-900 disabled:opacity-50"
            >
              <Icon name="download" size={17} className="shrink-0" /> {backingUp ? 'Preparing the backup…' : 'Download a backup of everything'}
            </button>
          </div>
        </div>
      )}

      <PartnerForm open={creating} onClose={() => setCreating(false)} onCreated={onOpen} />
    </div>
  )
}

function LedgerRow({ id, name, sub, value, note, noteTone = '', onClick }: { id: string; name: string; sub: string; value: string; note?: string; noteTone?: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="tap flex w-full items-center gap-3 py-3 text-left">
        <Avatar id={id} name={name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-ink-900">{name}</span>
          <span className="block truncate text-[13.5px] text-ink-500">{sub}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="fig block text-[16px] text-ink-900">{value}</span>
          {note && <span className={`num block text-[13.5px] ${noteTone}`}>{note}</span>}
        </span>
      </button>
    </li>
  )
}

function PartnerRow({ row, onOpen }: { row: Row; onOpen: () => void }) {
  const { partner, summary: s } = row
  const when =
    s.status === 'upcoming' ? `Starts ${formatDate(partner.start_date)}` : s.status === 'complete' ? 'Finished' : `Month ${s.period} of ${partner.term_months}`
  return (
    <li>
      <button type="button" onClick={onOpen} className="tap flex w-full items-center gap-4 py-4 text-left">
        <CycleRing segments={cycleSegments(partner, s)} size={46} stroke={6.5} />
        <span className="min-w-0 flex-1">
          <span className="title line-clamp-2 break-words text-[17px]">{partner.name}</span>
          <span className="num mt-1 block text-[13.5px] text-ink-500">{when}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`fig block text-[18px] ${s.pot < 0 ? 'text-rose-600' : 'text-ink-900'}`}>{formatMoney(s.pot)}</span>
          <span className={`num mt-0.5 block text-[13.5px] ${s.behind > 0 ? 'text-rose-600' : 'text-ink-500'}`}>
            {s.behind > 0 ? `${formatMoney(s.behind)} owed` : s.status === 'active' ? 'Paid up' : 'In the pot'}
          </span>
        </span>
      </button>
    </li>
  )
}
