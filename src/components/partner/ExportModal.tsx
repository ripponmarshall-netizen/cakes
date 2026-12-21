import { downloadFile, membersCsv, slug, transactionsCsv } from '../../lib/csv'
import { todayIso } from '../../lib/format'
import { Modal } from '../ui/Modal'
import { Icon } from '../ui/Icon'
import type { PartnerCtx } from './shared'

export function ExportModal({ ctx, open, onClose }: { ctx: PartnerCtx; open: boolean; onClose: () => void }) {
  const { partner, members, contributions, payouts, summary } = ctx
  const base = `${slug(partner.name)}-${todayIso()}`

  const options = [
    {
      title: 'Transactions',
      body: 'Every payment, draw and refund with method, reference and who voided what.',
      run: () => downloadFile(`${base}-transactions.csv`, transactionsCsv(members, contributions, payouts)),
    },
    {
      title: 'Members',
      body: 'One row per member: paid, owing, what they get, draw months, amount at risk.',
      run: () => downloadFile(`${base}-members.csv`, membersCsv(partner, summary)),
    },
  ]

  return (
    <Modal open={open} onClose={onClose} title="Export" subtitle="CSV files open in Excel, Google Sheets or Numbers.">
      <ul className="rows">
        {options.map((o) => (
          <li key={o.title}>
            <button type="button" onClick={o.run} className="tap flex w-full items-center gap-4 py-4 text-left hover:bg-ink-50">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink-900">{o.title}</span>
                <span className="block text-[14px] text-ink-500">{o.body}</span>
              </span>
              <Icon name="download" size={20} className="shrink-0 text-ink-500" />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-ink-500">To back up every partner at once, use “Download a backup of everything” on the home screen.</p>
    </Modal>
  )
}
