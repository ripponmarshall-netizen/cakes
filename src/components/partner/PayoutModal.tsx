import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { logMessage, outcomeMessage, recordPayout } from '../../lib/ledgerWrites'
import { normalizePhone, payoutReceiptMessage, waLink } from '../../lib/whatsapp'
import { useAuth } from '../../context/AuthContext'
import { arrearsByPeriod, toCents, type DrawShare } from '../../lib/calc'
import { formatMoney, monthsLabel, periodLabel, todayIso } from '../../lib/format'
import type { PayoutMethod } from '../../lib/types'
import { useToast } from '../ui/Toast'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Field, Input, MoneyInput } from '../ui/Input'
import { Note } from '../ui/Note'
import { AnimatedMoney } from '../ui/AnimatedMoney'
import { MethodPicker } from './MethodPicker'
import { lastMethod, rememberMethod } from './ContributionModal'
import { Line, type PartnerCtx } from './shared'
import { useLast } from '../../hooks/usePresence'

/**
 * Records a draw being handed over. Gross and fee are pre-filled from the
 * partner's terms. If the member is behind, their arrears can be taken out of
 * the draw: that records the missing payments (method "Taken from draw") and
 * they get the rest in hand.
 */
export function PayoutModal({ ctx, share: liveShare, onClose }: { ctx: PartnerCtx; share: DrawShare | null; onClose: () => void }) {
  const { partner, members, contributions, summary } = ctx
  const { toast } = useToast()
  const { profile } = useAuth()
  const [gross, setGross] = useState('')
  const [fee, setFee] = useState('')
  const [date, setDate] = useState(todayIso())
  const [method, setMethod] = useState<PayoutMethod>('cash')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [deduct, setDeduct] = useState(true)
  const share = useLast(liveShare)
  const shareKey = liveShare ? `${liveShare.slotIndex}:${liveShare.memberId}` : null

  useEffect(() => {
    if (!share) return
    setGross(String(share.gross))
    setFee(String(share.fee))
    setDate(todayIso())
    setMethod(lastMethod('payout'))
    setReference('')
    setNote('')
    setDeduct(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareKey])

  const arrears = useMemo(
    () => (share ? arrearsByPeriod(partner, members, contributions, share.memberId, summary.period) : []),
    [share, partner, members, contributions, summary.period],
  )

  if (!share) return null
  // Another banker may have paid this draw while the sheet was open.
  const alreadyPaid = !!liveShare && summary.schedule.some((s) => s.shares.some((x) => x.memberId === share.memberId && x.handNo === share.handNo && x.payout))
  const member = members.find((m) => m.id === share.memberId)
  if (!member) return null

  const grossN = Number(gross) || 0
  const feeN = Number(fee) || 0
  const netC = toCents(grossN) - toCents(feeN)
  const valid = grossN > 0 && feeN >= 0 && feeN <= grossN

  // Take arrears oldest-first, never more than the member would receive.
  let budget = Math.max(0, netC)
  const deductions = deduct
    ? arrears
        .map((a) => {
          const take = Math.min(toCents(a.amount), budget)
          budget -= take
          return { period: a.period, cents: take }
        })
        .filter((a) => a.cents > 0)
    : []
  const owedC = arrears.reduce((n, a) => n + toCents(a.amount), 0)
  const deductC = deductions.reduce((n, a) => n + a.cents, 0)
  const handOverC = netC - deductC
  const short = grossN - (summary.pot + deductC / 100)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || !liveShare || alreadyPaid || !share || !member) return
    // One transaction on the server: the draw and the arrears taken out of it
    // are saved together or not at all, and a retry can't save them twice.
    const handed = handOverC / 100
    const written = recordPayout(
      {
        partner_id: partner.id,
        member_id: member.id,
        period: share.period,
        gross: grossN,
        fee: feeN,
        paid_on: date,
        method,
        ref: reference.trim() || null,
        note: note.trim() || null,
      },
      deductions.map((d) => ({ period: d.period, amount: d.cents / 100, note: `Taken from month ${share.period} draw` })),
      `Draw for ${member.name}`,
    )
    rememberMethod(method, 'payout')
    const receipt = payoutReceiptMessage(
      partner,
      member.name,
      { period: share.period, gross: grossN, fee: feeN, arrears: deductC / 100, handed, paid_on: date },
      profile?.display_name,
    )
    const phone = member.phone
    toast(`${formatMoney(handed)} paid to ${member.name}`, 'success', {
      actions: normalizePhone(phone)
        ? [
            {
              label: 'Receipt',
              onClick: () => {
                window.open(waLink(phone, receipt), '_blank', 'noreferrer')
                logMessage(partner.id, member.id, 'receipt')
              },
            },
          ]
        : [],
    })
    onClose()
    const msg = outcomeMessage(await written.done)
    if (msg) toast(msg.text, msg.tone)
  }

  const handLabel = share.half ? ', ½ hand' : Number(member.hands) > 1 ? `, hand ${share.handNo}` : ''

  return (
    <Modal
      open={!!liveShare}
      onClose={onClose}
      title={`Pay out ${member.name}`}
      subtitle={`${periodLabel(partner.start_date, share.period)} draw${handLabel}`}
      footer={
        <div className="flex gap-2.5">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="payout-form" variant="accent" className="flex-1" disabled={!valid || alreadyPaid}>
            Record payout
          </Button>
        </div>
      }
    >
      <form id="payout-form" onSubmit={submit} className="space-y-4">
        {alreadyPaid && <Note tone="gold" role="alert">This draw has just been paid by another banker. Nothing more to do here.</Note>}

        {/* What they walk away with */}
        <div>
          <p className="text-[14px] text-ink-500">{member.name} receives</p>
          <AnimatedMoney value={handOverC / 100} className="mt-1 block text-[clamp(30px,10vw,38px)] leading-none text-ink-900" />
          {(feeN > 0 || deductC > 0) && (
            <dl className="rows mt-4">
              <Line label="Draw" value={formatMoney(grossN)} />
              {feeN > 0 && <Line label="Banker fee" value={`−${formatMoney(feeN)}`} />}
              {deductC > 0 && <Line label="Owed, taken out" value={`−${formatMoney(deductC / 100)}`} />}
            </dl>
          )}
        </div>

        {owedC > 0 && (
          <Note tone="red">
            {member.name} is behind {formatMoney(owedC / 100)} ({monthsLabel(arrears.map((a) => a.period)).toLowerCase()}). After the draw, anything
            unpaid is money the group can lose.
            <label className="mt-1 flex min-h-[2.75rem] cursor-pointer items-center gap-2.5 font-semibold">
              <input type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} className="tick h-[18px] w-[18px]" />
              Take it out of this draw
            </label>
          </Note>
        )}

        {short > 0 && !alreadyPaid && (
          <Note tone="gold">
            The pot holds {formatMoney(summary.pot)}, which is {formatMoney(short)} short of this draw.
            {summary.behind > 0 && <> Members owe {formatMoney(summary.behind)}.</>}
          </Note>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Draw amount">
            <MoneyInput value={gross} onChange={(e) => setGross(e.target.value)} required />
          </Field>
          <Field label="Banker fee">
            <MoneyInput value={fee} onChange={(e) => setFee(e.target.value)} />
          </Field>
        </div>
        {!valid && grossN > 0 && <p role="alert" className="-mt-2 text-[13px] font-medium text-rose-600">The fee can’t be more than the draw.</p>}

        <MethodPicker method={method} onMethod={setMethod} reference={reference} onReference={setReference} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date paid">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Note (optional)">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
