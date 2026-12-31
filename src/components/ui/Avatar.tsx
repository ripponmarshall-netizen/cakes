import { initials } from '../../lib/format'
import { Icon } from './Icon'

const tints = ['sky', 'lilac', 'salmon', 'sage', 'butter', 'mint'] as const
export type Tint = (typeof tints)[number]

export const tintBg: Record<Tint, string> = {
  sky: 'bg-tint-sky',
  lilac: 'bg-tint-lilac',
  salmon: 'bg-tint-salmon',
  sage: 'bg-tint-sage',
  butter: 'bg-tint-butter',
  mint: 'bg-tint-mint',
}

/** A member's colour, from their id, so it's the same on every screen and phone. */
export function tintFor(id: string): Tint {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return tints[h % tints.length]
}

/** A member as a pastel disc. Decorative: their name is always in text beside it. */
export function Avatar({ id, name, size = 40, done = false, className = '' }: { id: string; name: string; size?: number; done?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-tint-ink ${tintBg[tintFor(id)]} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.34 }}
    >
      {initials(name)}
      {done && (
        <span className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand-600 text-brand-ink ring-2 ring-well">
          <Icon name="check" size={11} strokeWidth={3.5} />
        </span>
      )}
    </span>
  )
}
