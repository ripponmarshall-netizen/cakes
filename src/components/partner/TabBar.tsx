import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from '../ui/Icon'

export type Tab = 'today' | 'calendar' | 'draws' | 'members'

export const tabs: { value: Tab; label: string; icon: IconName }[] = [
  { value: 'today', label: 'Today', icon: 'sun' },
  { value: 'calendar', label: 'Calendar', icon: 'calendar' },
  { value: 'draws', label: 'Draws', icon: 'draw' },
  { value: 'members', label: 'Members', icon: 'users' },
]

/** Width of a tab showing only its icon. */
const ICON = 44
const PAD = 6
/** How far the name tucks in beside its icon. */
const TUCK = 6

/**
 * The floating tab bar: a white pill of icons where the open tab grows its
 * name, and a round button for recording something. The grey marker slides
 * between tabs (transitions.dev's "Tabs sliding", free tier). Rendered under
 * <body> so nothing that moves on the page can carry it along.
 */
export function TabBar({ value, wide, onChange, onAdd }: { value: Tab; wide: boolean; onChange: (t: Tab) => void; onAdd: () => void }) {
  // On an iPad in landscape Today is always there on the left, so it needs no tab.
  const shown = wide ? tabs.filter((t) => t.value !== 'today') : tabs
  const labels = useRef(new Map<Tab, HTMLSpanElement>())
  const [widths, setWidths] = useState<Partial<Record<Tab, number>>>({})
  useLayoutEffect(() => {
    // On the narrowest phones there's no room for the name: the icons keep to themselves.
    const measure = () => setWidths(window.innerWidth < 365 ? {} : Object.fromEntries([...labels.current].map(([k, el]) => [k, el.offsetWidth - TUCK])))
    measure()
    // The names change width when the typeface arrives.
    const ro = new ResizeObserver(measure)
    for (const el of labels.current.values()) ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [wide])

  const index = shown.findIndex((t) => t.value === value)
  const glide = 'duration-[280ms] ease-glide'
  return createPortal(
    <nav aria-label="Partner sections" className="px-safe pointer-events-none fixed inset-x-0 bottom-0 z-30 print:hidden">
      {/* The page fades out under the bar instead of being cut by it. */}
      <div className="absolute inset-x-0 bottom-0 h-[8.5rem] bg-gradient-to-t from-canvas via-canvas/80 to-transparent" aria-hidden />
      <div className="relative mx-auto flex max-w-3xl items-center justify-between gap-2 px-5 pb-[max(1rem,calc(env(safe-area-inset-bottom)-0.25rem))] sm:px-8 lg:max-w-6xl lg:justify-end">
        <div role="tablist" className="pointer-events-auto relative isolate flex rounded-full bg-well shadow-bar" style={{ padding: PAD }}>
          <span
            aria-hidden
            className={`absolute left-0 -z-10 rounded-full bg-raised transition-[transform,width] ${glide}`}
            style={{ top: PAD, bottom: PAD, width: ICON + (widths[value] ?? 0), transform: `translateX(${PAD + index * ICON}px)` }}
          />
          {shown.map((t) => {
            const on = t.value === value
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={on}
                aria-label={t.label}
                tabIndex={on ? 0 : -1}
                onClick={() => onChange(t.value)}
                onKeyDown={(e) => {
                  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
                  if (!step) return
                  e.preventDefault()
                  const next = shown[(index + step + shown.length) % shown.length]
                  onChange(next.value)
                  ;(e.currentTarget.parentElement?.children[shown.indexOf(next) + 1] as HTMLElement | undefined)?.focus()
                }}
                className={`flex h-12 items-center overflow-hidden rounded-full transition-[width,color] ${glide} ${on ? 'text-ink-900' : 'text-ink-500 hover:text-ink-900'}`}
                style={{ width: ICON + (on ? (widths[t.value] ?? 0) : 0) }}
              >
                <span className="flex shrink-0 items-center justify-center" style={{ width: ICON }}>
                  <Icon name={t.icon} size={22} strokeWidth={on ? 2.1 : 1.85} />
                </span>
                <span
                  ref={(el) => {
                    if (el) labels.current.set(t.value, el)
                    else labels.current.delete(t.value)
                  }}
                  aria-hidden
                  className={`shrink-0 pr-3.5 text-[15px] font-semibold transition-opacity ${glide} ${on && widths[t.value] ? '' : 'opacity-0'}`}
                  style={{ marginLeft: -TUCK }}
                >
                  {t.label}
                </span>
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={onAdd}
          aria-label="Record something"
          title="Record something"
          className="tap pointer-events-auto flex h-[3.75rem] w-[3.75rem] shrink-0 items-center justify-center rounded-full bg-primary text-primary-ink shadow-bar"
        >
          <Icon name="plus" size={26} strokeWidth={2.1} />
        </button>
      </div>
    </nav>,
    document.body,
  )
}
