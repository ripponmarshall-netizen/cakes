import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Icon } from './Icon'

// 16px text: anything smaller makes iOS Safari zoom the page in on focus.
const fieldBase =
  'block w-full rounded-xl border border-line/60 bg-well px-3.5 py-3 text-base text-ink-900 placeholder:text-ink-300 transition-colors duration-150 hover:border-ink-300 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 disabled:text-ink-400'

/**
 * A labelled form control. Pass `group` when the child is a set of buttons
 * (Segmented): a <label> would pass taps on its text to the first button.
 */
export function Field({ label, hint, group, children }: { label: string; hint?: ReactNode; group?: boolean; children: ReactNode }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className="block min-w-0" {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="mb-1.5 block text-[14px] font-medium text-ink-700">{label}</span>
      {children}
      {hint && <span className="num mt-1.5 block text-[13px] leading-[1.4] text-ink-500">{hint}</span>}
    </Tag>
  )
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  // Dates get a tighter right edge so "10/11/2026" and the picker icon fit a half-width column.
  return <input {...props} className={`${fieldBase} h-12 ${props.type === 'date' ? 'pr-2.5' : ''} ${props.className ?? ''}`} />
}

/** Number input with a "J$" prefix. */
export function MoneyInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-base text-ink-400">J$</span>
      <input type="number" inputMode="decimal" step="0.01" min="0" {...props} className={`${fieldBase} num h-12 pl-10 font-medium ${props.className ?? ''}`} />
    </div>
  )
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${fieldBase} resize-none ${props.className ?? ''}`} />
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...props} className={`${fieldBase} h-12 appearance-none py-0 pr-10 ${props.className ?? ''}`} />
      <Icon name="chevron-down" size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
    </div>
  )
}

/** An on/off setting laid out as a tappable row, with a switch. */
export function Toggle({
  checked,
  onChange,
  title,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-center gap-4 panel px-4 py-4">
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink-900">{title}</span>
        {children && <span className="mt-0.5 block text-[13px] leading-[1.4] text-ink-500">{children}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="switch" />
    </label>
  )
}

/**
 * One choice out of a few, with a pill that slides to it (transitions.dev's
 * "Tabs sliding"). `md` sits inside forms and is announced as a radio group;
 * `lg` switches between views of a page and is announced as tabs.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  size?: 'md' | 'lg'
  /** What the choice is, for screen readers. */
  label?: string
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [mark, setMark] = useState<{ left: number; width: number } | null>(null)
  const index = options.findIndex((o) => o.value === value)
  const tabs = size === 'lg'
  // The marker only glides once it's in place, so it doesn't slide in from the edge on mount.
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!mark || settled) return
    const raf = requestAnimationFrame(() => setSettled(true))
    return () => cancelAnimationFrame(raf)
  }, [mark, settled])

  useLayoutEffect(() => {
    const measure = () => {
      const el = wrap.current?.children[index + 1] as HTMLElement | undefined
      setMark(el ? { left: el.offsetLeft, width: el.offsetWidth } : null)
    }
    measure()
    const ro = new ResizeObserver(measure)
    // The buttons too: they change width when the typeface arrives.
    if (wrap.current) for (const el of [wrap.current, ...wrap.current.children]) ro.observe(el)
    return () => ro.disconnect()
  }, [index, options.length])

  return (
    <div ref={wrap} role={tabs ? 'tablist' : 'radiogroup'} aria-label={label} className={`relative isolate flex rounded-full ${tabs ? 'bg-well p-1.5' : 'bg-ink-100 p-1'}`}>
      {/* Always the first child: the buttons are found as children[i + 1]. */}
      <span
        aria-hidden
        className={`absolute left-0 ${settled ? 'transition-[transform,width] duration-[250ms] ease-glide' : ''} ${
          tabs ? 'inset-y-1.5' : 'inset-y-1'
        } -z-10 rounded-full ${tabs ? 'bg-raised' : 'bg-knob shadow-thumb'}`}
        style={mark ? { width: mark.width, transform: `translateX(${mark.left}px)` } : { opacity: 0 }}
      />
      {options.map((o) => {
        const active = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role={tabs ? 'tab' : 'radio'}
            {...(tabs ? { 'aria-selected': active } : { 'aria-checked': active })}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (!step) return
              e.preventDefault()
              const next = options[(index + step + options.length) % options.length]
              onChange(next.value)
              ;(wrap.current?.children[options.indexOf(next) + 1] as HTMLElement | undefined)?.focus()
            }}
            className={`tap min-w-0 flex-1 truncate rounded-full px-2.5 font-semibold ${tabs ? 'h-11 text-[15px]' : 'h-10 text-[14px]'} ${
              active ? '!text-ink-900' : '!text-ink-500 hover:!text-ink-700'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
