import { useState } from 'react'
import { formatMoney } from '../../lib/format'
import { DotTrack } from './DotTrack'
import type { Tint } from './Avatar'
import { sliderStep } from '../../lib/slider'

/** Drag to choose an amount up to `max`. Moves in round steps; the last one lands exactly on `max`. */
export function MoneySlider({ value, max, onChange, tint, label }: { value: number; max: number; onChange: (v: number) => void; tint?: Tint; label: string }) {
  const [held, setHeld] = useState(false)
  const step = sliderStep(max)
  const steps = Math.ceil(max / step)
  const at = Math.min(value, max)
  return (
    <div className="relative">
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
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onBlur={() => setHeld(false)}
      />
      <DotTrack value={max ? at / max : 0} tint={tint} live={held} />
    </div>
  )
}
