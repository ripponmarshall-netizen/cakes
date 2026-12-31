import { useEffect, useRef, useState } from 'react'
import { springTo } from '../../hooks/useSheetDrag'
import { formatMoney } from '../../lib/format'
import { sliderStep } from '../../lib/slider'

/*
 * The stretch and the value tag are adapted from UI Arc's Elastic slider
 * (github.com/kuratlielia/uiarc). MIT License, Copyright (c) 2026 Elia
 * Kuratli: see THIRD_PARTY_NOTICES.md.
 */

/** How far (px) the track may stretch past an end. */
const STRETCH = 26
/** Each pixel past the end gives less, and never more than STRETCH. */
const rubber = (d: number) => Math.sign(d) * (1 - 1 / ((Math.abs(d) * 0.55) / STRETCH + 1)) * STRETCH
const THUMB = 30

/**
 * Drag to choose an amount up to `max`. Moves in round steps; the last one
 * lands exactly on `max`. Pulled past either end, the track stretches a little
 * and springs back, so you can feel that's as far as it goes.
 */
export function MoneySlider({ value, max, onChange, label }: { value: number; max: number; onChange: (v: number) => void; label: string }) {
  const [held, setHeld] = useState(false)
  const [pull, setPull] = useState(0)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  const step = sliderStep(max)
  const steps = Math.ceil(max / step)
  const at = Math.min(value, max)
  const share = max ? at / max : 0

  function letGo() {
    setHeld(false)
    if (!pull) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setPull(0)
    stop.current?.()
    stop.current = springTo({ from: pull, to: 0, onUpdate: setPull })
  }

  return (
    <div className="relative h-14 select-none">
      <input
        type="range"
        className="range"
        aria-label={label}
        min={0}
        max={steps}
        step={1}
        value={at >= max ? steps : Math.min(steps - 1, Math.round(at / step))}
        aria-valuetext={formatMoney(at)}
        onChange={(e) => onChange(Math.min(max, Number(e.target.value) * step))}
        onPointerDown={() => {
          stop.current?.()
          setHeld(true)
        }}
        onPointerMove={(e) => {
          if (!held) return
          const box = e.currentTarget.getBoundingClientRect()
          const past = e.clientX > box.right ? e.clientX - box.right : e.clientX < box.left ? e.clientX - box.left : 0
          setPull(rubber(past))
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onBlur={letGo}
      />
      <div aria-hidden className="absolute inset-y-0" style={{ left: THUMB / 2, right: THUMB / 2 }}>
        <div
          className="absolute inset-x-0 top-1/2 -mt-[6px] h-3 overflow-hidden rounded-full bg-ink-100"
          style={{ transform: `scaleX(${1 + Math.abs(pull) / 300}) scaleY(${1 - Math.abs(pull) / 90})`, transformOrigin: pull > 0 ? 'left' : 'right' }}
        >
          <div className={`h-full w-full origin-left bg-brand-600 ${held ? '' : 'transition-transform duration-500 ease-glide'}`} style={{ transform: `scaleX(${share})` }} />
        </div>
        <div className={`absolute inset-0 ${held ? '' : 'transition-transform duration-500 ease-glide'}`} style={{ transform: `translateX(${share * 100}%)` }}>
          <div className="absolute left-0 top-1/2" style={{ transform: `translateX(${pull}px)` }}>
            <span
              className={`absolute rounded-full border border-line/60 bg-white shadow-thumb transition-transform duration-200 ease-spring ${held ? 'scale-[1.2]' : ''}`}
              style={{ width: THUMB, height: THUMB, left: -THUMB / 2, top: -THUMB / 2 }}
            />
            <span
              className={`num absolute bottom-[26px] whitespace-nowrap rounded-full bg-ink-900 px-3 py-1 text-[14px] font-semibold text-canvas transition-[opacity,transform] duration-200 ease-glide ${
                held ? '' : 'translate-y-1.5 opacity-0'
              }`}
              // Slides from its left edge at the start to its right edge at the end, so it never leaves the sheet.
              style={{ left: `${-THUMB / 2}px`, marginLeft: 0, translate: `calc(${share} * (${THUMB}px - 100%)) 0` }}
            >
              {formatMoney(at)}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
