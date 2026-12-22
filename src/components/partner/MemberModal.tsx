import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { arrearsByPeriod, type MemberSummary } from '../../lib/calc'
import { formatHands, formatMoney, formatShortDate, monthsLabel, periodLabel, plural, timeAgo } from '../../lib/format'
import { logMessage } from '../../lib/ledgerWrites'
import { normalizePhone, reminderMessage, waLink } from '../../lib/whatsapp'
import { useAuth } from '../../context/AuthContext'
import { useLast } from '../../hooks/usePresence'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/Confirm'
import { Modal } from '../ui/Modal'
import { Button, LinkButton } from '../ui/Button'
import { Field, Input, Textarea } from '../ui/Input'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { Badge } from '../ui/Badge'
import { Note } from '../ui/Note'
import { StandingBadge } from './MembersTab'
import { StatementModal } from './StatementModal'
import { ReplaceMemberModal } from './ReplaceMemberModal'
import { Line, SectionHead, lastReminded, type PartnerCtx } from './shared'

/** Add a member (summary = null) or view / edit one. */
export function MemberModal({
  ctx,
  open,
  summary: liveSummary,
  onClose,
}: {
  ctx: PartnerCtx
  open: boolean
  summary: MemberSummary | null
  onClose: () => void
}) {
  const { partner, members, contributions, payouts, refresh } = ctx
  const { profile } = useAuth()
  const { toast } = useToast()
  const confirm = useConfirm()
  // What was on screen when last open, so closing animates the same content out.
  const view = useLast(open ? { summary: liveSummary } : null)
  const summary = view?.summary ?? null
  const member = summary?.member ?? null
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [hands, setHands] = useState('1')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [showStatement, setShowStatement] = useState(false)
  const [replacing, setReplacing] = useState(false)

  /** Puts the form back to the member's saved details. */
  function resetForm() {
    setName(member?.name ?? '')
    setPhone(member?.phone ?? '')
    setHands(String(member?.hands ?? 1))
    setNotes(member?.notes ?? '')
  }

  useEffect(() => {
    if (!open) return
    setEditing(!member)
    setShowStatement(false)
    setReplacing(false)
    resetForm()
    // Only reset when opening or switching member.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, member?.id])

  const handsN = Number(hands) || 0
  const halfSteps = Math.abs(handsN * 2 - Math.round(handsN * 2)) < 1e-9
  const valid = name.trim().length > 0 && handsN >= 0.5 && handsN <= 50 && halfSteps

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    const values = { name: name.trim(), phone: phone.trim() || null, hands: handsN, notes: notes.trim() || null }
    const { error } = member
      ? await supabase.from('members').update(values).eq('id', member.id)
      : await supabase.from('members').insert({ ...values, partner_id: partner.id })
    setSaving(false)
    if (error) return toast(error.message, 'error')
    refresh()
    toast(member ? 'Member updated' : `${values.name} added`)
    if (member) setEditing(false)
    else onClose()
  }

  // Members with money recorded (even voided) stay for the record; so does
  // anyone who took over a hand — deleting them would quietly bring the old
  // member back as active. Either way, Replace is the way out.
  const hasHistory = !!member && [...contributions, ...payouts].some((r) => r.member_id === member.id)
  const predecessor = member ? members.find((x) => x.replaced_by === member.id) : undefined
  const removable = !!member && !hasHistory && !predecessor

  async function remove() {
    if (!summary || !member || !removable) return
    const ok = await confirm({
      title: `Remove ${member.name}?`,
      message: 'They have no payments recorded. Their draw slots go to the remaining members.',
      confirmLabel: 'Remove',
      danger: true,
    })
    if (!ok) return
    const { error } = await supabase.from('members').delete().eq('id', member.id)
    if (error) return toast(error.message, 'error')
    refresh()
    toast(`${member.name} removed`, 'info')
    onClose()
  }

  if (!view) return null

  // Hands count for every month, past ones included: changing them mid-cycle
  // rewrites what's owed so far and what they draw.
  const monthsGone = ctx.summary.period
  const oldHands = Number(member?.hands ?? 0)
  let handsChangeNote: string | null = null
  if (member && valid && handsN !== oldHands && monthsGone > 0) {
    const diff = Math.abs(handsN - oldHands) * Number(partner.hand_amount) * monthsGone
    const effect = handsN > oldHands ? `owe ${formatMoney(diff)} more right away` : `have ${formatMoney(diff)} counted as paid ahead`
    handsChangeNote =
      `This applies to every month, including the ${plural(monthsGone, 'month')} already started: ${member.name} would ${effect}, ` +
      'and their draws change to match. If they’re taking on a new hand from now, add it as a separate member instead.'
  }

  const formId = `member-form-${member?.id ?? 'new'}`

  const form = (
    <form id={formId} onSubmit={save} className="space-y-4">
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" required maxLength={80} autoFocus={!member} />
      </Field>
      <Field
        label="Hands"
        hint={
          handsN <= 0 ? undefined : !halfSteps ? (
            <span className="font-medium text-rose-600">Whole or half hands only</span>
          ) : handsN > 50 ? (
            <span className="font-medium text-rose-600">Up to 50 hands</span>
          ) : (
            `${formatMoney(partner.hand_amount * handsN)} a month`
          )
        }
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input type="number" inputMode="decimal" min={0.5} max={50} step={0.5} value={hands} onChange={(e) => setHands(e.target.value)} className="num font-semibold" required />
          <span role="group" aria-label="Quick pick" className="flex rounded-full bg-ink-100 p-1">
            {['0.5', '1', '1.5', '2'].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHands(h)}
                aria-label={formatHands(Number(h))}
                aria-pressed={Number(hands) === Number(h)}
                className={`tap num min-w-[2.6rem] rounded-full px-2 text-[14px] font-semibold ${
                  Number(hands) === Number(h) ? 'bg-knob text-ink-900 shadow-thumb' : 'text-ink-500 hover:text-ink-900'
                }`}
              >
                {formatHands(Number(h)).split(' ')[0]}
              </button>
            ))}
          </span>
        </div>
      </Field>
      <Field label="Phone (optional)" hint="Used for WhatsApp reminders. Local numbers get 1-876 added.">
        <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="876-555-0123" />
      </Field>
      <Field label="Notes (optional)">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Wants to draw in December…" />
      </Field>
      {handsChangeNote && <Note tone="gold">{handsChangeNote}</Note>}
      {handsN % 1 !== 0 && halfSteps && (
        <Note>
          A half hand pays {formatMoney(partner.hand_amount / 2)} a month and shares one draw with another half hand. Each gets half.
        </Note>
      )}
    </form>
  )

  const formFooter = (
    <div className="flex gap-2.5">
      <Button
        variant="secondary"
        className="flex-1"
        onClick={
          member
            ? () => {
                resetForm()
                setEditing(false)
              }
            : onClose
        }
      >
        Cancel
      </Button>
      <Button type="submit" form={formId} className="flex-1" loading={saving} disabled={!valid}>
        {member ? 'Save' : 'Add member'}
      </Button>
    </div>
  )

  if (!summary || !member) {
    return (
      <Modal open={open} onClose={onClose} title="Add member" subtitle={partner.name} footer={formFooter}>
        {form}
      </Modal>
    )
  }

  const s = summary
  const owedMonths = s.behind > 0 ? arrearsByPeriod(partner, members, contributions, member.id, ctx.summary.period).map((a) => a.period) : []
  const remindHref = waLink(member.phone, reminderMessage(partner, s, owedMonths, profile?.display_name))
  const hasPhone = !!normalizePhone(member.phone)
  const reminded = lastReminded(ctx.reminders, member.id)

  const detailFooter = (
    <div className="grid grid-cols-2 gap-2.5">
      <Button variant="secondary" onClick={() => setShowStatement(true)}>
        Statement
      </Button>
      <LinkButton
        href={remindHref}
        target="_blank"
        rel="noreferrer"
        onClick={() => s.behind > 0 && logMessage(partner.id, member.id, 'reminder')}
        variant={s.behind > 0 ? 'primary' : 'secondary'}
        title={hasPhone ? undefined : 'No usable phone number. WhatsApp will ask who to send it to.'}
      >
        <Icon name="message" size={18} /> {s.behind > 0 ? 'Remind' : 'Message'}
      </LinkButton>
    </div>
  )

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editing ? `Edit ${member.name}` : member.name}
        subtitle={editing ? partner.name : `${formatHands(s.hands)}, ${formatMoney(s.monthlyDue)} a month`}
        footer={editing ? formFooter : detailFooter}
      >
        {editing ? (
          form
        ) : (
          <div key="detail" className="animate-fade">
            <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <Avatar id={member.id} name={member.name} size={48} className="animate-pop" />
              <StandingBadge m={s} />
              {s.behind > 0 && <span className="text-[14px] text-ink-500">{reminded ? `Reminded ${timeAgo(reminded)}` : 'Not reminded yet'}</span>}
              {member.phone && (
                <a href={`tel:${member.phone}`} className="num tap inline-flex min-h-[1.75rem] items-center gap-1.5 text-[14px] font-medium text-ink-700 underline decoration-ink-300 underline-offset-4 hover:text-ink-900">
                  <Icon name="phone" size={15} /> {member.phone}
                </a>
              )}
            </div>

            {s.risk && (
              <Note tone={s.risk === 'high' ? 'red' : 'gold'} className="mb-5">
                Drew {formatMoney(s.receivedGross)} but has paid in {formatMoney(s.paid)}. If they stop paying, the group is short{' '}
                {formatMoney(s.exposure)}.
                {s.risk === 'high' && owedMonths.length > 0 && <> Already behind for {monthsLabel(owedMonths).toLowerCase()}.</>}
              </Note>
            )}

            <dl className="rows">
              <Line label="Paid in" value={formatMoney(s.paid)} sub={`of ${formatMoney(s.dueToDate)} due so far`} tone={s.behind > 0 ? 'bad' : undefined} />
              <Line label="Still to pay" value={formatMoney(s.stillToPay)} sub={`of ${formatMoney(s.termTotal)} in total`} />
              <Line
                label="Gets in total"
                value={formatMoney(s.entitlementNet)}
                sub={s.entitlementFees > 0 ? `after ${formatMoney(s.entitlementFees)} fee` : undefined}
              />
              <Line label="Received" value={formatMoney(s.received)} sub={s.toReceive > 0 ? `${formatMoney(s.toReceive)} to come` : undefined} tone={s.received > 0 ? 'good' : undefined} />
            </dl>

            <SectionHead title={s.shares.length === 1 ? 'Their draw' : 'Their draws'} className="mt-7" />
            <ul className="rows num">
              {s.shares.map((slot) => {
                const overdue = !slot.payout && slot.period < ctx.summary.rawPeriod
                const thisMonth = !slot.payout && slot.period === ctx.summary.rawPeriod
                return (
                  <li key={`${slot.slotIndex}-${slot.handNo}`} className="flex items-baseline justify-between gap-4 py-3">
                    <span>
                      <span className="block font-medium text-ink-900">{periodLabel(partner.start_date, slot.period)}</span>
                      <span className="block text-[14px] text-ink-500">
                        Month {slot.period}
                        {slot.half && ', ½ hand'}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium text-ink-900">{formatMoney(slot.payout ? slot.payout.net : slot.net)}</span>
                      <Badge tone={slot.payout ? 'green' : overdue ? 'red' : thisMonth ? 'gold' : 'gray'}>
                        {slot.payout ? `Paid ${formatShortDate(slot.payout.paid_on)}` : overdue ? 'Overdue' : thisMonth ? 'This month' : 'To come'}
                      </Badge>
                    </span>
                  </li>
                )
              })}
            </ul>

            {member.notes && (
              <>
                <SectionHead title="Notes" className="mt-7" />
                <p className="whitespace-pre-line panel px-4 py-3.5 text-ink-700">{member.notes}</p>
              </>
            )}

            <div className="mt-7 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setReplacing(true)}>
                Replace
              </Button>
              {removable && (
                <Button variant="ghost" size="sm" onClick={remove} className="!text-rose-600">
                  Remove
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
      <StatementModal ctx={ctx} m={open && showStatement ? s : null} onClose={() => setShowStatement(false)} />
      <ReplaceMemberModal ctx={ctx} m={open && replacing ? s : null} onClose={() => setReplacing(false)} onDone={onClose} />
    </>
  )
}
