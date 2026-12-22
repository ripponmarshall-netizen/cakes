import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { formatMoney } from '../../lib/format'

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * An amount that runs to its new value when it changes, so you see which way
 * the pot moved. On arrival it's simply there: nobody should wait for a number.
 */
export function AnimatedMoney({ value, className = '', style }: { value: number; className?: string; style?: CSSProperties }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)

  useEffect(() => {
    const start = from.current
    if (start === value || reduceMotion()) {
      from.current = value
      setShown(value)
      return
    }
    let frame = 0
    let t0 = 0
    const tick = (now: number) => {
      t0 ||= now
      const p = Math.min(1, (now - t0) / 400)
      // Whole dollars on the way, the exact amount at the end; it never overshoots.
      const v = p === 1 ? value : Math.round(start + (value - start) * (1 - (1 - p) ** 3))
      from.current = v
      setShown(v)
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return (
    <span className={`fig ${className}`} style={style}>
      {formatMoney(shown)}
    </span>
  )
}

/**
 * The big figure on a card, sized so the whole amount fits on one line. `taken`
 * is the width (px) of everything beside it on a phone: margins, padding, a pill.
 */
export function CardMoney({ value, taken, className = '' }: { value: number; taken: number; className?: string }) {
  const chars = formatMoney(value).length
  return <AnimatedMoney value={value} className={`block whitespace-nowrap leading-none ${className}`} style={{ fontSize: `clamp(19px, calc((100vw - ${taken}px) / ${(chars * 0.6).toFixed(1)}), 44px)` }} />
}
