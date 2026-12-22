import { Fragment, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { deductionsOf, moveSlot, noDrawMonths, projectedShortfall, scheduleOrder, shuffleUnpaid, toCents, type DrawShare, type DrawSlot } from '../../lib/calc'
import { outcomeMessage, voidRow } from '../../lib/ledgerWrites'
import { Modal } from '../ui/Modal'
import { formatDate, formatMoney, formatShortDate, periodLabel, plural } from '../../lib/format'
import type { Member, Payout } from '../../lib/types'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/Confirm'
import { Button, IconButton } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { Note } from '../ui/Note'
import { VoidDialog } from './VoidDialog'
import type { PartnerCtx } from './shared'
import { useLast } from '../../hooks/usePresence'

export function DrawsTab({ ctx, onPay }: { ctx: PartnerCtx; onPay: (share: DrawShare) => void }) {
  const { partner, members, contributions, summary, refresh } = ctx
  const { toast } = useToast()
  const confirm = useConfirm()
  const [saving, setSaving] = useState(false)
  const [voiding, setVoiding] = useState<Payout | null>(null)
  const [moving, setMoving] = useState<number | null>(null)
  const [reordering, setReordering] = useState(false)
  const { schedule, terms } = summary
  const memberById = new Map(members.map((m) => [m.id, m]))
  const shortfall = useMemo(() => projectedShortfall(partner, members), [partner, members])

  if (schedule.length === 0) {
    return (
      <EmptyState title="No draws yet">
        Each hand gets one draw; two half hands share one. Add members and the draw order appears here.
      </EmptyState>
    )
  }

  async function saveOrder(order: string[], message: string): Promise<boolean> {
    setSaving(true)
    const { error } = await supabase.from('partners').update({ draw_order: order }).eq('id', partner.id)
    setSaving(false)
    if (error) {
      toast(error.message, 'error')
      return false
    }
    refresh()
    toast(message)
    return true
  }

  const order = scheduleOrder(schedule)
  const canSwap = (a: number, b: number) => b >= 0 && b < schedule.length && !schedule[a].locked && !schedule[b].locked

  async function shuffle() {
    const ok = await confirm({
      title: 'Draw lots?',
      message: 'Randomly re-orders every draw that hasn’t been paid out yet. Draws already paid stay where they are; half hands keep their partner.',
      confirmLabel: 'Shuffle',
    })
    if (ok) saveOrder(shuffleUnpaid(schedule), 'Draw order shuffled')
  }

  async function voidPayout(reason: string): Promise<boolean> {
    if (!voiding) return false
    const done = voidRow('payouts', voiding.id, reason, `Void of ${formatMoney(voiding.net)} payout`)
    // The arrears taken out of this draw were never really collected.
    for (const c of deductionsOf(voiding, contributions)) void voidRow('contributions', c.id, reason, `Void of ${formatMoney(c.amount)} taken from the draw`)
    toast('Payout voided', 'info')
    void done.then((o) => {
      const msg = outcomeMessage(o)
      if (msg) toast(msg.text, msg.tone)
    })
    return true
  }

  const taken = voiding ? deductionsOf(voiding, contributions).reduce((n, c) => n + toCents(c.amount), 0) / 100 : 0
  const skipped = noDrawMonths(partner)
  const perMonth = schedule.length / (partner.term_months - skipped.length)
  // Every month in the cycle without a draw — chosen, or left by spreading
  // fewer draws over more months — shown in its place in the list.
  const drawn = new Set(schedule.map((s) => s.period))
  const gaps = Array.from({ length: partner.term_months }, (_, i) => i + 1).filter((m) => !drawn.has(m))
  const gapsBefore = (i: number) => gaps.filter((m) => m < schedule[i].period && (i === 0 || m > schedule[i - 1].period))
  const gapsAfterLast = gaps.filter((m) => m > schedule[schedule.length - 1].period)

  const paidCount = schedule.filter((x) => x.done).length

  const allLocked = schedule.every((x) => x.locked)

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="num min-w-0">
          <p className="fig text-[24px] leading-[1.15] text-ink-900">{formatMoney(terms.netPerDraw)}</p>
          <p className="mt-1 text-[14px] text-ink-500">
            {terms.feePerDraw > 0 ? `each draw, after ${formatMoney(terms.feePerDraw)} fee` : 'each draw'}
          </p>
        </div>
        {!allLocked && (
          <Button size="sm" variant={reordering ? 'primary' : 'secondary'} onClick={() => setReordering((v) => !v)} aria-pressed={reordering}>
            {reordering ? 'Done' : 'Reorder'}
          </Button>
        )}
      </div>
      <p className="num mt-4 pb-2.5 text-[14px] text-ink-500">
        {paidCount} of {plural(schedule.length, 'draw')} paid
        {perMonth !== 1 && (Number.isInteger(perMonth) ? `, ${perMonth} a month` : `, spread over ${plural(partner.term_months - skipped.length, 'month')}`)}
        {gaps.length > 0 && `, ${plural(gaps.length, 'month')} with no draw`}
      </p>

      {reordering && (
        <Note className="animate-fade mb-4">
          Use the arrows to swap neighbours, or tap a name to move that draw anywhere. Paid draws stay put, and two half hands sharing a draw move
          together.
          <Button size="sm" variant="secondary" onClick={shuffle} loading={saving} className="mt-3 flex">
            <Icon name="shuffle" size={17} /> Draw lots
          </Button>
        </Note>
      )}

      {shortfall && (
        <Note tone="gold" className="mb-4">
          Even if everyone pays on time, the pot is short for the month {shortfall.period} draw, by up to {formatMoney(shortfall.short)}. Move a
          no-draw month earlier in settings, or plan to front it.
        </Note>
      )}

      <ol className="panel stagger px-3.5 py-1.5">
        {schedule.map((slot, i) => {
          const isNow = !slot.done && slot.period === summary.rawPeriod
          const overdue = !slot.done && slot.period < summary.rawPeriod
          const who = slot.shares.map((s) => memberById.get(s.memberId)?.name ?? 'member').join(' & ')
          return (
            <Fragment key={slot.index}>
              {gapsBefore(i).map((m) => (
                <NoDrawRow key={`gap-${m}`} startDate={partner.start_date} period={m} chosen={skipped.includes(m)} />
              ))}
              <li className="group flex gap-3">
                <MonthMark startDate={partner.start_date} period={slot.period} state={slot.done ? 'done' : isNow || overdue ? 'due' : 'open'} />
                <div className="min-w-0 flex-1 space-y-4 border-b border-line-soft py-3.5 group-last:border-0">
                  {slot.shares.map((share) => (
                    <ShareRow
                      key={`${share.memberId}-${share.handNo}`}
                      share={share}
                      member={memberById.get(share.memberId)}
                      lone={slot.half && slot.shares.length === 1}
                      status={overdue ? 'overdue' : isNow ? 'now' : null}
                      onPay={() => onPay(share)}
                      onVoid={() => share.payout && setVoiding(share.payout)}
                      onMove={reordering && !slot.locked && !saving ? () => setMoving(i) : undefined}
                      reordering={reordering}
                    />
                  ))}
                </div>
                {reordering && !slot.locked && (
                  <div className="-ml-3 flex items-center border-b border-line-soft group-last:border-0">
                    <IconButton label={`Move ${who} earlier`} disabled={saving || !canSwap(i, i - 1)} onClick={() => saveOrder(moveSlot(order, i, i - 1), 'Order updated')}>
                      <Icon name="arrow-up" size={22} />
                    </IconButton>
                    <IconButton label={`Move ${who} later`} disabled={saving || !canSwap(i, i + 1)} onClick={() => saveOrder(moveSlot(order, i, i + 1), 'Order updated')} className="-ml-1.5 -mr-2.5">
                      <Icon name="chevron-down" size={22} />
                    </IconButton>
                  </div>
                )}
              </li>
            </Fragment>
          )
        })}
        {gapsAfterLast.map((m) => (
          <NoDrawRow key={`gap-${m}`} startDate={partner.start_date} period={m} chosen={skipped.includes(m)} />
        ))}
      </ol>

      <MoveDrawModal
        slots={schedule}
        from={moving}
        startDate={partner.start_date}
        names={memberById}
        saving={saving}
        onClose={() => setMoving(null)}
        onMove={async (to) => {
          if (moving === null) return
          // Stays open if the save fails, so the move can be tried again.
          if (await saveOrder(moveSlot(order, moving, to), 'Draw moved')) setMoving(null)
        }}
      />

      <VoidDialog open={!!voiding} title="Void this payout?" confirmLabel="Void payout" onClose={() => setVoiding(null)} onConfirm={voidPayout}>
        {voiding && (
          <>
            The record of {formatMoney(voiding.net)} paid to {memberById.get(voiding.member_id)?.name ?? 'this member'} on{' '}
            {formatDate(voiding.paid_on)} stops counting, and the draw opens again.
            {taken > 0 && <> The {formatMoney(taken)} of arrears taken out of it goes back to being owed.</>}
          </>
        )}
      </VoidDialog>
    </div>
  )
}

/** The month, and its stretch of the line down the cycle that everyone drawing hangs on (see ShareRow). */
function MonthMark({ startDate, period, state }: { startDate: string; period: number; state: 'done' | 'due' | 'open' | 'none' }) {
  const [mon, yr] = periodLabel(startDate, period).split(' ')
  return (
    <>
      <div className={`num w-[2.6rem] shrink-0 text-[14px] leading-[1.45] ${state === 'none' ? 'py-2.5' : 'py-3.5'}`}>
        <span className={`block ${state === 'none' ? 'text-ink-500' : 'font-semibold text-ink-900'}`}>{mon}</span>
        {state !== 'none' && <span className="block text-ink-500">{yr}</span>}
      </div>
      <div className="relative flex w-10 shrink-0 flex-col items-center" aria-hidden>
        <span className="absolute inset-y-0 w-0.5 bg-line group-first:top-6 group-last:bottom-auto group-last:h-6" />
        {state === 'none' && <span className="relative mt-4 h-2.5 w-2.5 rounded-full border-2 border-line bg-well" />}
      </div>
    </>
  )
}

/** A month where everyone pays and nobody draws. */
function NoDrawRow({ startDate, period, chosen }: { startDate: string; period: number; chosen: boolean }) {
  return (
    <li className="group flex gap-3">
      <MonthMark startDate={startDate} period={period} state="none" />
      <p className="min-w-0 flex-1 border-b border-line-soft py-2.5 text-[14px] text-ink-500 group-last:border-0">
        No draw, everyone still pays{chosen ? '' : ' (draws are spread out)'}
      </p>
    </li>
  )
}

function ShareRow({
  share,
  member,
  lone,
  status,
  onPay,
  onVoid,
  onMove,
  reordering,
}: {
  share: DrawShare
  member: Member | undefined
  lone: boolean
  status: 'overdue' | 'now' | null
  onPay: () => void
  onVoid: () => void
  onMove?: () => void
  reordering: boolean
}) {
  if (!member) return null
  const multi = Number(member.hands) > 1
  const text = (
    <>
      <span className="block font-medium text-ink-900">{member.name}</span>
      <span className="num block text-[14px] text-ink-500">
        {share.payout ? (
          <>
            <span className="font-medium text-brand-700">Paid {formatMoney(share.payout.net)}</span> on {formatShortDate(share.payout.paid_on)}
          </>
        ) : (
          formatMoney(share.net)
        )}
        {share.half ? ', ½ hand' : multi && `, hand ${share.handNo}`}
        {!share.payout && lone && ', no one to share with yet'}
        {status === 'overdue' && !share.payout && <span className="font-medium text-rose-600">, overdue</span>}
      </span>
    </>
  )
  return (
    // Wraps on narrow phones: a seven-figure draw and its button don't fit on one line.
    <div className="relative flex min-h-[2.6rem] flex-wrap items-center gap-x-3 gap-y-1.5">
      {/* On the line in the column to the left, level with its own row. */}
      <Avatar
        id={member.id}
        name={member.name}
        size={36}
        done={!!share.payout}
        className={`!absolute -left-[50px] top-0 ring-2 ${share.payout ? 'ring-brand-600' : status ? 'ring-accent-500' : 'ring-transparent'}`}
      />
      {onMove ? (
        <button type="button" onClick={onMove} aria-label={`Move ${member.name}’s draw`} className="tap min-w-[6.5rem] flex-1 text-left">
          {text}
        </button>
      ) : (
        <div className="min-w-[6.5rem] flex-1">{text}</div>
      )}
      {reordering ? null : share.payout ? (
        <IconButton label={`Void ${member.name}’s payout`} onClick={onVoid} className="-mr-2.5 !text-ink-400">
          <Icon name="undo" size={18} />
        </IconButton>
      ) : (
        <Button size="sm" variant={status ? 'accent' : 'ghost'} onClick={onPay} aria-label={`Pay out ${member.name} (${formatMoney(share.net)})`} className={status ? '' : '-mr-3.5'}>
          Pay out
        </Button>
      )}
    </div>
  )
}

/** Pick where a draw should go; the draws in between shift by one. Paid draws can't be jumped onto. */
function MoveDrawModal({
  slots,
  from,
  startDate,
  names,
  saving,
  onClose,
  onMove,
}: {
  slots: DrawSlot[]
  from: number | null
  startDate: string
  names: Map<string, Member>
  saving: boolean
  onClose: () => void
  onMove: (to: number) => void
}) {
  const shownFrom = useLast(from)
  if (shownFrom === null || !slots[shownFrom]) return null
  const who = (s: DrawSlot) => s.shares.map((x) => names.get(x.memberId)?.name ?? 'Former member').join(' & ')
  // Moving across a paid draw would shift it, so only the open stretch around this draw is offered.
  let lo = shownFrom
  while (lo > 0 && !slots[lo - 1].locked) lo--
  let hi = shownFrom
  while (hi < slots.length - 1 && !slots[hi + 1].locked) hi++
  return (
    <Modal open={from !== null} onClose={onClose} title="Move draw" subtitle={who(slots[shownFrom])}>
      {lo === hi && <Note className="mb-4">There are paid draws on both sides, so there’s nowhere to move this one.</Note>}
      <ol className="rows">
        {slots.map((s, i) => {
          const allowed = i >= lo && i <= hi && i !== shownFrom
          return (
            <li key={s.index}>
              <button
                type="button"
                disabled={!allowed || saving}
                onClick={() => onMove(i)}
                className={`tap flex w-full items-center gap-3 py-3 text-left ${allowed ? '' : i === shownFrom ? '' : 'text-ink-400'}`}
              >
                <span className={`num w-20 shrink-0 ${allowed || i === shownFrom ? 'font-semibold text-ink-900' : ''}`}>{periodLabel(startDate, s.period)}</span>
                <span className="min-w-0 flex-1 truncate">{who(s)}</span>
                <span className="shrink-0 text-[14px]">
                  {s.locked ? 'Paid' : i === shownFrom ? <span className="font-medium text-accent-700">Here now</span> : allowed ? <span className="font-semibold text-ink-900">Move here</span> : null}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </Modal>
  )
}
