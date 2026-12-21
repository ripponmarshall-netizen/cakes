import type { ReactNode } from 'react'

export type Tone = 'green' | 'red' | 'gold' | 'gray'

const tones: Record<Tone, string> = {
  green: 'text-brand-700',
  red: 'text-rose-600',
  gold: 'text-accent-700',
  gray: 'text-ink-500',
}

/** A status, said in colour and words. No capsule: rows of them turn into confetti. */
export function Badge({ tone = 'gray', className = '', children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <span className={`num inline-flex items-center gap-1 whitespace-nowrap text-[14px] font-medium ${tones[tone]} ${className}`}>{children}</span>
}
