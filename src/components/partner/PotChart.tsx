import { useId, useMemo, useState } from 'react'
import { potTimeline, type PotMonth } from '../../lib/calc'
import { formatMoney, formatMoneyShort, periodLabel } from '../../lib/format'
import { Note } from '../ui/Note'
import type { PartnerCtx } from './shared'

/** A round number at or above n, for the top of the scale. */
function roundUp(n: number): number {
  if (n <= 0) return 1
  const unit = 10 ** Math.floor(Math.log10(n))
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].find((k) => k * unit >= n) ?? 10) * unit
}

const H = 118 // the pot's own plot
const FLOW = 26 // the tallest money-in or money-out bar
const W = 100 // the plot is drawn in percent across, pixels down

/**
 * The pot month by month. On top, what it holds once each month's payments and
 * draws are counted: solid for what's recorded, dashed for what's expected if
 * everyone pays. Under it, money in (up) and out (down) on their own shared
 * scale. Tap a month to read it.
 */
export function PotChart({ ctx }: { ctx: PartnerCtx }) {
  const { partner, contributions, payouts, summary } = ctx
  const { months, short } = useMemo(() => potTimeline(partner, contributions, payouts, summary), [partner, contributions, payouts, summary])
  const now = summary.status === 'upcoming' ? 0 : summary.period
  const [picked, setPicked] = useState<number | null>(null)
  const clip = useId()
  const n = months.length
  const at = months[(picked ?? Math.max(now, 1)) - 1]
  if (!at) return null

  // Where the line stands today is what the pot holds, not where the month should end.
  const held = (m: PotMonth) => (m.state === 'now' ? summary.pot : m.balance)
  const top = roundUp(Math.max(...months.map(held), 0))
  const low = Math.min(...months.map(held), 0)
  const bottom = low < 0 ? -roundUp(-low) : 0
  const x = (i: number) => ((i + 0.5) / n) * W
  const y = (v: number) => 6 + ((top - v) / (top - bottom)) * (H - 12)
  const flowMax = Math.max(1, ...months.map((m) => Math.max(m.in + m.toCome, m.out + m.toPay)))
  const flow = (v: number) => (v / flowMax) * FLOW
  const line = (list: PotMonth[]) => list.map((m) => `${x(m.period - 1)},${y(held(m))}`).join(' ')
  const past = months.filter((m) => m.period <= now)
  const ahead = months.filter((m) => m.period >= now)
  const every = Math.ceil(n / 12)
  const bar = Math.min(9, 60 / n) // percent wide

  return (
    <div>
      {/* The month being read. */}
      <div className="num flex items-end justify-between gap-3" aria-live="polite">
        <div className="min-w-0">
          <p className="text-[13.5px] text-ink-500">
            {at.state === 'past' ? `After ${periodLabel(partner.start_date, at.period)}` : at.state === 'now' ? `${periodLabel(partner.start_date, at.period)}, so far` : `${periodLabel(partner.start_date, at.period)}, expected`}
          </p>
          <p className={`fig mt-0.5 text-[19px] ${held(at) < 0 ? 'text-rose-600' : 'text-ink-900'}`}>{formatMoney(held(at))}</p>
        </div>
        <dl className="shrink-0 space-y-0.5 text-right text-[13.5px]">
          <Flow swatch="bg-brand-600" label="In" value={at.state === 'ahead' ? at.toCome : at.in} />
          <Flow swatch="bg-ink-900" label="Out" value={at.state === 'ahead' ? at.toPay : at.out} />
        </dl>
      </div>

      <div className="relative mt-3">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full" style={{ height: H }} fill="none" aria-hidden>
          <defs>
            <clipPath id={clip}>
              <rect x="0" y="0" width={now > 0 ? x(now - 1) : 0} height={H} />
            </clipPath>
          </defs>
          {[top, bottom].concat(bottom < 0 ? [0] : []).map((v) => (
            <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} strokeWidth="1" vectorEffect="non-scaling-stroke" className="stroke-line-soft" />
          ))}
          {past.length > 1 && <polygon points={`${x(0)},${y(0)} ${line(past)} ${x(now - 1)},${y(0)}`} className="fill-brand-600/10" />}
          {ahead.length > 1 && <polyline points={line(ahead)} strokeWidth="2" strokeDasharray="5 5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-brand-600" />}
          {past.length > 1 && <polyline points={line(past)} clipPath={`url(#${clip})`} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-brand-600" />}
        </svg>
        {/* Marks that must stay round are laid over in HTML: the drawing is stretched to fit. */}
        {now > 0 && <Dot left={x(now - 1)} top={y(summary.pot)} />}
        {at.period !== now && <Dot left={x(at.period - 1)} top={y(held(at))} hollow={at.state === 'ahead'} />}
        <span className="num absolute left-0 text-[11.5px] leading-none text-ink-500" style={{ top: y(top) + 5 }}>
          {formatMoneyShort(top)}
        </span>
        {bottom < 0 && (
          <span className="num absolute bottom-0 left-0 text-[11.5px] leading-none text-rose-600" style={{ top: y(0) + 5 }}>
            0
          </span>
        )}

        <svg viewBox={`0 0 ${W} ${FLOW * 2 + 6}`} preserveAspectRatio="none" className="mt-2 block w-full" style={{ height: FLOW * 2 + 6 }} aria-hidden>
          {months.map((m, i) => {
            const left = x(i) - bar / 2
            const mid = FLOW + 3
            const delay = { animationDelay: `${Math.min(i, 14) * 30}ms` }
            const up = flow(m.in)
            const upTo = flow(m.toCome)
            const down = flow(m.out)
            const downTo = flow(m.toPay)
            return (
              <g key={m.period}>
                <g className="chart-bar" style={{ transformOrigin: 'bottom', ...delay }}>
                  {up > 0 && <rect x={left} width={bar} y={mid - 1 - up} height={up} className="fill-brand-600" />}
                  {upTo > 0 && <rect x={left} width={bar} y={mid - 1 - up - upTo} height={upTo} className="fill-brand-200" />}
                </g>
                <g className="chart-bar" style={{ transformOrigin: 'top', ...delay }}>
                  {down > 0 && <rect x={left} width={bar} y={mid + 1} height={down} className="fill-ink-900" />}
                  {downTo > 0 && <rect x={left} width={bar} y={mid + 1 + down} height={downTo} className="fill-ink-200" />}
                </g>
              </g>
            )
          })}
        </svg>

        <div className="relative mt-1.5 h-4" aria-hidden>
          {months.map((m, i) =>
            (n - 1 - i) % every === 0 || m.period === now ? (
              <span
                key={m.period}
                className={`absolute -translate-x-1/2 text-[12px] leading-4 ${m.period === at.period ? 'font-bold text-ink-900' : 'text-ink-500'} ${every > 1 && m.period === now ? 'hidden' : ''}`}
                style={{ left: `${x(i)}%` }}
              >
                {periodLabel(partner.start_date, m.period).slice(0, 3)}
              </span>
            ) : null,
          )}
        </div>

        {/* A tap target the height of the chart for each month. */}
        <div role="group" aria-label="Pick a month to read" className="absolute inset-0 flex">
          {months.map((m) => (
            <button
              key={m.period}
              type="button"
              onClick={() => setPicked(m.period)}
              aria-pressed={m.period === at.period}
              aria-label={`${periodLabel(partner.start_date, m.period)}: ${m.state === 'ahead' ? 'expected ' : ''}${formatMoney(held(m))} in the pot, ${formatMoney(m.state === 'ahead' ? m.toCome : m.in)} in, ${formatMoney(m.state === 'ahead' ? m.toPay : m.out)} out`}
              className={`min-w-0 flex-1 rounded-xl transition-colors duration-150 ${m.period === at.period ? 'bg-ink-900/[0.045]' : ''}`}
            />
          ))}
        </div>
      </div>

      {months.some((m) => m.toCome > 0 || m.toPay > 0) && (
        <p className="mt-2.5 flex items-center gap-2 text-[13px] text-ink-500">
          <svg width="20" height="4" aria-hidden className="shrink-0">
            <line x1="0" x2="20" y1="2" y2="2" strokeWidth="2" strokeDasharray="5 4" className="stroke-brand-600" />
          </svg>
          Dashed and pale: expected, if everyone pays on time.
        </p>
      )}
      {short && (
        <Note tone="gold" className="mt-3">
          Even if everyone pays, the pot would be {formatMoney(short.amount)} short in {periodLabel(partner.start_date, short.period)}.
        </Note>
      )}
    </div>
  )
}

function Flow({ swatch, label, value }: { swatch: string; label: string; value: number }) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <dt className="flex items-center gap-1.5 text-ink-500">
        <span className={`h-2 w-2 rounded-full ${swatch}`} aria-hidden /> {label}
      </dt>
      <dd className="font-semibold text-ink-900">{formatMoney(value)}</dd>
    </div>
  )
}

function Dot({ left, top, hollow = false }: { left: number; top: number; hollow?: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-well ${hollow ? 'border-[2.5px] border-brand-600 bg-well' : 'bg-brand-600'}`}
      style={{ left: `${left}%`, top }}
    />
  )
}
