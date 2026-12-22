import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { summarizePartner } from '../lib/calc'
import { friendlyError } from '../lib/errors'
import type { Contribution, Member, Partner, Payout } from '../lib/types'
import { StatementView } from './partner/StatementView'
import { Logo } from './Logo'
import { Button } from './ui/Button'
import { Icon } from './ui/Icon'
import { LoadError } from './ui/LoadError'
import { Skeleton } from './ui/Skeleton'
import { PrintRoot } from './ui/PrintRoot'

interface StatementPayload {
  member_id: string
  partner: Omit<Partner, 'notes'>
  members: Pick<Member, 'id' | 'partner_id' | 'name' | 'hands' | 'created_at' | 'replaced_by' | 'transfer_mode' | 'left_on'>[]
  contributions: Pick<Contribution, 'id' | 'partner_id' | 'member_id' | 'period' | 'amount' | 'paid_on' | 'method' | 'created_at'>[]
  payouts: Pick<Payout, 'id' | 'partner_id' | 'member_id' | 'period' | 'gross' | 'fee' | 'net' | 'kind' | 'paid_on' | 'created_at'>[]
}

const noVoid = { voided_at: null, voided_by: null, void_reason: null }

/**
 * What a member sees when they open the link the banker sent: their own record,
 * read-only, no sign-in. The server decides what's included (member_statement).
 */
export function PublicStatement({ token }: { token: string }) {
  const [data, setData] = useState<StatementPayload | null | undefined>(undefined)
  // The request failed (no signal, server down): not the same as a link that's been reset.
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setError(null)
    // Never leave the last link's member on screen under a new one.
    setData(undefined)
    if (!token) return setData(null)
    supabase.rpc('member_statement', { p_token: token }).then(({ data, error }) => {
      if (!active) return
      // A mistyped token isn't a uuid; the database refuses it, and trying again won't help.
      if (error && error.code !== '22P02') return setError(friendlyError(error.message))
      setData(error ? null : ((data as StatementPayload | null) ?? null))
    })
    return () => {
      active = false
    }
  }, [token, attempt])

  // Try again by itself once the signal is back.
  useEffect(() => {
    if (!error) return
    const retry = () => setAttempt((n) => n + 1)
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [error])

  const view = useMemo(() => {
    if (!data) return null
    const partner: Partner = {
      ...data.partner,
      pay_details: data.partner.pay_details ?? null,
      no_draw_months: data.partner.no_draw_months ?? [],
      notes: null,
    }
    const members: Member[] = data.members.map((m) => ({ ...m, phone: null, notes: null, share_token: '' }))
    const contributions: Contribution[] = data.contributions.map((c) => ({ ...c, ref: null, note: null, ...noVoid }))
    const payouts: Payout[] = data.payouts.map((p) => ({ ...p, method: 'cash', ref: null, note: null, ...noVoid }))
    const summary = summarizePartner(partner, members, contributions, payouts)
    const m = summary.members.find((x) => x.member.id === data.member_id)
    return m ? { partner, summary, m, contributions, names: new Map(members.map((x) => [x.id, x.name])) } : null
  }, [data])

  return (
    <div className="px-safe min-h-screen pb-16">
      <header className="pt-safe border-b border-line-soft print:hidden">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-3 px-5 sm:px-8">
          <span className="flex min-w-0 items-center gap-2.5">
            <Logo size={28} />
            <span className="title truncate text-[17px]">Your statement</span>
          </span>
          {view && (
            <Button size="sm" variant="secondary" onClick={() => window.print()}>
              <Icon name="printer" size={16} /> Print
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        {error ? (
          <LoadError title="Couldn’t load your statement" message={error} retry={() => setAttempt((n) => n + 1)} />
        ) : data === undefined ? (
          <div className="space-y-4" aria-busy="true">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-5 w-64" />
            <Skeleton className="!mt-8 h-52" />
          </div>
        ) : !view ? (
          <>
            <h1 className="title text-[24px]">This link doesn’t work</h1>
            <p className="mt-2 text-ink-600">It may have been reset. Ask your banker to send you a new one.</p>
          </>
        ) : (
          <div className="animate-fade">
            <StatementView
              partner={view.partner}
              summary={view.summary}
              m={view.m}
              payments={view.contributions}
              names={view.names}
              showSchedule={view.partner.share_schedule}
            />
            <PrintRoot>
              <StatementView
                partner={view.partner}
                summary={view.summary}
                m={view.m}
                payments={view.contributions}
                names={view.names}
                showSchedule={view.partner.share_schedule}
              />
            </PrintRoot>
            <p className="mt-8 text-[13px] text-ink-500">A read-only copy of the banker’s ledger. If something looks wrong, message your banker.</p>
          </div>
        )}
      </main>
    </div>
  )
}
