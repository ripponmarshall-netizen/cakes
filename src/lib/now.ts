import { periodStartDate, type NowTask, type PartnerSummary } from './calc'
import { formatDate, formatMoney, periodDay, periodLabel, plural } from './format'
import { firstName } from './whatsapp'
import type { Partner } from './types'

/** What the "now" card says about a task. The home screen and the partner's own screen word it the same way. */
export interface NowWords {
  label: string
  right?: string
  urgent: boolean
  title: string
  sub?: string
  action: string
}

/** Whole days from today to a month's start. */
export function daysUntil(startIso: string, period: number, today: Date = new Date()): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((day(periodStartDate(startIso, period)) - day(today)) / 86_400_000)
}

export function nowWords(partner: Partner, summary: PartnerSummary, task: NowTask, today: Date = new Date()): NowWords {
  const { start_date: start } = partner
  const nameOf = (id: string) => summary.members.find((m) => m.member.id === id)?.member.name ?? 'Former member'
  const month = summary.period >= 1 ? periodLabel(start, summary.period) : ''
  const left = daysUntil(start, summary.rawPeriod + 1, today)
  const right = summary.status === 'active' ? `${plural(left, 'day')} left` : undefined

  switch (task.kind) {
    case 'empty':
      return { label: 'Getting started', urgent: false, title: 'Add your members', sub: 'Everyone throwing a hand, with their half, one or more hands.', action: 'Add members' }
    case 'draw': {
      const { share, overdue } = task
      return {
        label: overdue ? `Overdue since ${periodLabel(start, share.period)}` : `Now, ${month}`,
        right: overdue ? undefined : right,
        urgent: overdue,
        title: `Pay out ${nameOf(share.memberId)}`,
        sub: `${formatMoney(share.net)}${share.half ? ' for a ½ hand' : ''}${share.fee > 0 ? `, after your ${formatMoney(share.fee)} fee` : ''}`,
        action: `Pay out ${firstName(nameOf(share.memberId)).slice(0, 14)}`,
      }
    }
    case 'collect': {
      const n = task.behind.length
      const waits = task.waiting && nameOf(task.waiting.memberId)
      return {
        label: summary.status === 'complete' ? 'Cycle finished' : `Now, ${month}`,
        right,
        urgent: false,
        title: `Collect ${formatMoney(summary.behind)}`,
        sub: waits ? `${firstName(waits)}’s draw is waiting on it.` : `${plural(n, 'member')} still ${n === 1 ? 'owes' : 'owe'}.`,
        action: `Remind ${n === 1 ? firstName(task.behind[0].member.name).slice(0, 14) : `all ${n}`}`,
      }
    }
    case 'finished':
      return { label: 'Cycle finished', urgent: false, title: 'This round is done', sub: 'Everyone has paid and drawn. Start the next one with the same members.', action: 'Next round' }
    case 'upcoming': {
      const days = daysUntil(start, 1, today)
      return { label: 'Coming up', right: `${plural(days, 'day')} to go`, urgent: false, title: `Starts ${formatDate(start)}`, sub: 'Nothing is due yet.', action: 'Count the cash' }
    }
    case 'clear': {
      const next = summary.nextDraw
      const who = next?.shares.filter((s) => !s.payout).map((s) => firstName(nameOf(s.memberId))).join(' and ')
      return {
        label: `Now, ${month}`,
        right,
        urgent: false,
        title: 'All done for this month',
        sub: next ? `${who} ${next.shares.length > 1 ? 'draw' : 'draws'} next, from ${periodDay(start, next.period)}.` : 'Everyone is paid up and every draw is out.',
        action: 'Count the cash',
      }
    }
  }
}
