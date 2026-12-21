import type { ReactNode } from 'react'
import { Icon } from './Icon'

type Tone = 'plain' | 'gold' | 'red' | 'green'

const tones: Record<Tone, string> = {
  plain: 'bg-ink-50 text-ink-700',
  gold: 'bg-accent-50 text-accent-700',
  red: 'bg-rose-50 text-rose-700',
  green: 'bg-brand-50 text-brand-700',
}

/** An explanation or a warning beside what it's about. Warnings carry an icon; plain ones don't need it. */
export function Note({ tone = 'plain', className = '', role, children }: { tone?: Tone; className?: string; role?: 'alert' | 'status'; children: ReactNode }) {
  return (
    <div role={role} className={`num flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[14px] leading-[1.45] ${tones[tone]} ${className}`}>
      {(tone === 'gold' || tone === 'red') && <Icon name="alert" size={17} className="mt-[1.5px] shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
