import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { formatMoney } from '../../lib/format'

/**
 * An amount in running text. When it changes, only the digits that differ
 * cross-fade: upwards if it grew, downwards if it shrank. Adapted from
 * transitions.dev's "Number subtle change" (free tier).
 */
export function AnimatedMoney({ value, className = '', style }: { value: number; className?: string; style?: CSSProperties }) {
  const [shown, setShown] = useState({ value, before: '', up: true, turn: 0 })
  if (shown.value !== value) setShown({ value, before: formatMoney(shown.value), up: value > shown.value, turn: shown.turn + 1 })

  const text = formatMoney(value)
  // Lined up from the right, so the ones stay the ones when an amount gains a digit.
  const old = shown.before.padStart(text.length)
  const from = old.length - text.length
  return (
    <span className={`fig ${className}`} style={{ ...style, '--dir': shown.up ? 1 : -1 } as CSSProperties}>
      {shown.turn === 0 ? (
        text
      ) : (
        <>
          <span className="sr-only">{text}</span>
          <span aria-hidden>
            {[...text].map((ch, i) => {
              const was = old[from + i]
              return was === ch ? (
                <span key={`${i}`}>{ch}</span>
              ) : (
                <span key={`${i}-${shown.turn}`} className="digit">
                  {was?.trim() && <span className="digit-old">{was}</span>}
                  <span className="digit-new">{ch}</span>
                </span>
              )
            })}
          </span>
        </>
      )}
    </span>
  )
}

const mod10 = (n: number) => ((n % 10) + 10) % 10
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * The big figure: each digit is a small column that rolls to its new value, up
 * when the pot grows and down when it shrinks, and rolls in when the screen
 * opens. Sized so the whole amount fits on one line: `taken` is the width (px)
 * of everything beside it on a phone (margins and padding).
 *
 * The rolling digits are adapted from affectUI's Number Ticker
 * (github.com/flohoeller/affectui). MIT License, Copyright (c) 2026 Florian
 * Höller (adfects): see THIRD_PARTY_NOTICES.md.
 */
export function PotFigure({ value, taken, max = 48, className = '' }: { value: number; taken: number; max?: number; className?: string }) {
  const text = formatMoney(value)
  const root = useRef<HTMLSpanElement>(null)
  const rolls = useRef(new Map<string, { pos: number; from: number; to: number }>())
  const before = useRef(0)

  useLayoutEffect(() => {
    const up = value >= before.current
    before.current = value
    const columns = [...(root.current?.querySelectorAll<HTMLElement>('[data-col]') ?? [])]
    const live = new Set<string>()
    const moving = columns.map((el) => {
      const key = el.dataset.col!
      live.add(key)
      const digit = Number(el.dataset.digit)
      const r = rolls.current.get(key) ?? { pos: 0, from: 0, to: 0 }
      r.from = r.pos
      r.to = r.pos + (up ? mod10(digit - r.pos) : -mod10(r.pos - digit))
      rolls.current.set(key, r)
      return { el, r }
    })
    for (const k of rolls.current.keys()) if (!live.has(k)) rolls.current.delete(k)
    // The stack holds 0 to 9 and another 0, so 9 to 0 rolls on without a jump.
    const place = () => {
      for (const { el, r } of moving) el.style.transform = `translateY(${(-mod10(r.pos) / 11) * 100}%)`
    }
    const settle = () => {
      for (const { r } of moving) r.pos = r.from = r.to
      place()
    }
    if (reduceMotion()) return settle()
    let raf = 0
    let t0 = 0
    // Money must never be left showing a half-rolled figure, even if the phone
    // stops drawing frames (low power, a background tab).
    const sure = window.setTimeout(() => {
      cancelAnimationFrame(raf)
      settle()
    }, 900)
    const tick = (now: number) => {
      t0 ||= now
      const t = Math.min(1, (now - t0) / 750)
      if (t === 1) return settle()
      for (const { r } of moving) r.pos = r.from + (r.to - r.from) * (1 - (1 - t) ** 4)
      place()
      raf = requestAnimationFrame(tick)
    }
    place()
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(sure)
    }
  }, [value])

  const chars = [...text]
  return (
    <span
      ref={root}
      className={`odo fig ${className}`}
      style={{ fontSize: `clamp(20px, calc((100vw - ${taken}px) / ${(chars.length * 0.6).toFixed(1)}), ${max}px)` }}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden className="odo-track">
        {chars.map((ch, i) => {
          // Counted from the right, so the ones column stays the ones column.
          const place = chars.length - i
          return ch >= '0' && ch <= '9' ? (
            <span key={`d${place}`} className="odo-col">
              <span className="odo-stack" data-col={`d${place}`} data-digit={ch}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n, j) => (
                  <span key={j}>{n}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={`s${place}`} className="odo-char">
              {ch}
            </span>
          )
        })}
      </span>
    </span>
  )
}
