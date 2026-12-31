import type { ReactNode } from 'react'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Tick } from '../ui/Tick'

export interface NowStep {
  key: string
  done: boolean
  text: string
  detail?: string
  onClick?: () => void
}

/** The one thing that matters now, in its pale blue frame: what it is, where it stands, and the button to press. */
export function NowCard({
  label,
  right,
  urgent = false,
  title,
  sub,
  steps = [],
  more,
  action,
}: {
  label: string
  right?: string
  urgent?: boolean
  title: string
  sub?: ReactNode
  steps?: NowStep[]
  more?: { label: string; onClick: () => void }
  action: { label: string; onClick: () => void }
}) {
  return (
    <section className="card" aria-label="What to do now">
      <div className="num flex items-center justify-between gap-3 px-4 pb-2.5 pt-2 text-[14px] font-semibold">
        <span className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${urgent ? 'bg-rose-600' : 'bg-brand-600'}`} aria-hidden />
          <span className="truncate">{label}</span>
        </span>
        {right && <span className="shrink-0">{right}</span>}
      </div>
      <div className="card-in px-5 pb-4 pt-5">
        <h2 className="title break-words text-[22px]">{title}</h2>
        {sub && <p className="num mt-1.5 text-[15px] text-ink-500">{sub}</p>}
        {steps.length > 0 && (
          <ul className="mt-3">
            {steps.map((s) => {
              const body = (
                <>
                  <Tick done={s.done} size={26} />
                  <span className={`min-w-0 flex-1 py-1 text-[16px] leading-snug ${s.done ? 'text-ink-500' : 'font-medium text-ink-900'}`}>
                    <span className="sr-only">{s.done ? 'Done: ' : 'Not yet: '}</span>
                    {s.text}
                  </span>
                  {s.detail && <span className={`num shrink-0 text-[14px] ${s.done ? 'text-ink-500' : 'font-semibold text-ink-900'}`}>{s.detail}</span>}
                </>
              )
              return (
                <li key={s.key}>
                  {s.onClick ? (
                    <button type="button" onClick={s.onClick} className="tap flex min-h-[2.875rem] w-full items-center gap-3.5 text-left">
                      {body}
                      <Icon name="chevron-right" size={16} className="-ml-1.5 shrink-0 text-ink-400" />
                    </button>
                  ) : (
                    <div className="flex min-h-[2.875rem] items-center gap-3.5">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {more && (
          <button type="button" onClick={more.onClick} className="tap flex h-11 items-center text-[15px] font-semibold text-brand-700">
            {more.label}
          </button>
        )}
        <Button className="mt-3.5 w-full" onClick={action.onClick}>
          {action.label}
        </Button>
      </div>
    </section>
  )
}
