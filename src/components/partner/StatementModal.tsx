import { supabase } from '../../lib/supabase'
import { isLive, ownerResolver, type MemberSummary } from '../../lib/calc'
import { statementUrl } from '../../lib/format'
import { statementMessage, waLink } from '../../lib/whatsapp'
import { logMessage } from '../../lib/ledgerWrites'
import { uid } from '../../lib/outbox'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/Confirm'
import { Modal } from '../ui/Modal'
import { Button, IconButton, LinkButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { StatementView } from './StatementView'
import { PrintRoot } from '../ui/PrintRoot'
import { SectionHead, type PartnerCtx } from './shared'
import { useLast } from '../../hooks/usePresence'

/** Printable statement plus the member's read-only link: share, copy or reset it. */
export function StatementModal({ ctx, m: liveM, onClose }: { ctx: PartnerCtx; m: MemberSummary | null; onClose: () => void }) {
  const { partner, members, contributions, summary, refresh } = ctx
  const { toast } = useToast()
  const confirm = useConfirm()
  const m = useLast(liveM)
  if (!m) return null

  const owner = ownerResolver(members)
  const payments = contributions.filter((c) => isLive(c) && owner(c.member_id) === m.member.id)
  const names = new Map(members.map((x) => [x.id, x.name]))
  const link = statementUrl(m.member.share_token)

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast('Link copied')
    } catch {
      window.prompt('Copy this link', link)
    }
  }

  async function resetLink() {
    const ok = await confirm({
      title: 'Reset this link?',
      message: `The link you sent ${m!.member.name} stops working. You’ll need to send them the new one.`,
      confirmLabel: 'Reset link',
      danger: true,
    })
    if (!ok) return
    const { error } = await supabase.from('members').update({ share_token: uid() }).eq('id', m!.member.id)
    if (error) return toast(error.message, 'error')
    refresh()
    toast('New link created')
  }

  return (
    <Modal
      open={!!liveM}
      onClose={onClose}
      title="Statement"
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={() => window.print()}>
            <Icon name="printer" size={18} /> Print
          </Button>
          <LinkButton
            variant="primary"
            href={waLink(m.member.phone, statementMessage(partner, m, link))}
            target="_blank"
            rel="noreferrer"
            onClick={() => logMessage(partner.id, m.member.id, 'statement')}
          >
            <Icon name="message" size={18} /> WhatsApp
          </LinkButton>
        </div>
      }
    >
      <StatementView partner={partner} summary={summary} m={m} payments={payments} names={names} showSchedule={partner.share_schedule} />
      {liveM && (
        <PrintRoot>
          <StatementView partner={partner} summary={summary} m={m} payments={payments} names={names} showSchedule={partner.share_schedule} />
        </PrintRoot>
      )}

      <section className="mt-9">
        <SectionHead title="Their read-only link" />
        <div className="flex items-center gap-1 border-y border-line-soft">
          <p className="min-w-0 flex-1 truncate py-3 text-[14px] text-ink-600">{link.replace(/^https?:\/\//, '')}</p>
          <IconButton label="Copy link" onClick={copy} className="-mr-2.5">
            <Icon name="copy" size={19} />
          </IconButton>
        </div>
        <p className="mt-3 text-[13px] text-ink-500">
          Shows only their own payments and draws
          {partner.share_schedule ? ', plus the full draw order with names' : ''}. You can change that in partner settings.
        </p>
        <Button size="sm" variant="secondary" onClick={resetLink} className="mt-3">
          Reset link
        </Button>
      </section>
    </Modal>
  )
}
