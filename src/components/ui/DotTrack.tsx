import { useEffect, useState } from 'react'
import { tintBg, type Tint } from './Avatar'

const DOTS = Array.from({ length: 13 }, (_, i) => i % 3 === 0)

/**
 * A dotted track with a fill and an apricot knob. Slides to its value when it
 * appears and when it changes; `live` turns that off while a finger is on it.
 */
export function DotTrack({ value, tint = 'sky', size = 'md', live = false }: { value: number; tint?: Tint; size?: 'sm' | 'md'; live?: boolean }) {
  const target = Math.max(0, Math.min(1, value || 0))
  const [shown, setShown] = useState(live ? target : 0)
  useEffect(() => {
    if (live) return setShown(target)
    const raf = requestAnimationFrame(() => setShown(target))
    return () => cancelAnimationFrame(raf)
  }, [target, live])
  const at = live ? target : shown

  const knob = size === 'md' ? 36 : 22
  // The knob's centre runs from half its width in to half its width short.
  const pos = `calc(${knob / 2}px + (100% - ${knob}px) * ${at})`
  const glide = live ? '' : 'duration-700 ease-out'
  return (
    <span aria-hidden className={`relative block rounded-full bg-ink-100 ${size === 'md' ? 'my-1 h-7' : 'my-[3px] h-4'}`}>
      <span className={`absolute inset-y-0 left-0 rounded-full transition-[width] ${glide} ${tintBg[tint]}`} style={{ width: pos }} />
      <span className={`absolute inset-0 flex items-center justify-between ${size === 'md' ? 'px-4' : 'px-2.5'}`}>
        {DOTS.map((big, i) => (
          <span key={i} className={`rounded-full bg-knob ${big ? (size === 'md' ? 'h-1.5 w-1.5' : 'h-1 w-1') : 'h-[2.5px] w-[2.5px] opacity-70'}`} />
        ))}
      </span>
      <span
        className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-white bg-accent-500 shadow-thumb transition-[left] ${glide} ${size === 'md' ? 'border-[3px]' : 'border-2'}`}
        style={{ left: pos, width: knob, height: knob }}
      />
    </span>
  )
}
