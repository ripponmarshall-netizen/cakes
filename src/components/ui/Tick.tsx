import { Icon } from './Icon'

/** The round tick: hollow until it's done, then filled. `fresh` plays the tick being drawn (it has just happened). */
export function Tick({ done, fresh = false, size = 28 }: { done: boolean; fresh?: boolean; size?: number }) {
  return done ? (
    <span key="on" aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-brand-600 text-brand-ink ${fresh ? 'tick-in' : ''}`} style={{ width: size, height: size }}>
      <Icon name="check" size={size * 0.58} strokeWidth={3} />
    </span>
  ) : (
    <span key="off" aria-hidden className="shrink-0 rounded-full border-2 border-ink-300 bg-transparent" style={{ width: size, height: size }} />
  )
}
