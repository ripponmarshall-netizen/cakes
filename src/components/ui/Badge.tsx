import type { ReactNode } from 'react'

export type Tone = 'green' | 'red' | 'gold' | 'gray' | 'blue'

const text: Record<Tone, string> = {
  green: 'text-ok-700',
  red: 'text-rose-600',
  gold: 'text-accent-700',
  gray: 'text-ink-500',
  blue: 'text-brand-700',
}
const pill: Record<Tone, string> = {
  green: 'bg-ok-50',
  red: 'bg-rose-50',
  gold: 'bg-accent-50',
  gray: 'bg-ink-50',
  blue: 'bg-brand-50',
}
const dot: Record<Tone, string> = {
  green: 'bg-ok-600',
  red: 'bg-rose-600',
  gold: 'bg-accent-500',
  gray: 'bg-ink-300',
  blue: 'bg-brand-600',
}

/** A status, said in colour and words. `chip` puts it in a soft pill with a dot: at most one to a card. */
export function Badge({ tone = 'gray', chip = false, className = '', children }: { tone?: Tone; chip?: boolean; className?: string; children: ReactNode }) {
  if (!chip) return <span className={`num inline-flex items-center gap-1 whitespace-nowrap text-[14px] font-medium ${text[tone]} ${className}`}>{children}</span>
  return (
    <span className={`num inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[14px] font-semibold ${pill[tone]} ${text[tone]} ${className}`}>
      <span className={`h-2 w-2 rounded-full ${dot[tone]}`} aria-hidden />
      {children}
    </span>
  )
}
