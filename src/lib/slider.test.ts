import { describe, expect, it } from 'vitest'
import { sliderStep } from './slider'

describe('sliderStep', () => {
  it('gives round steps that scale with the amount', () => {
    expect(sliderStep(10_000)).toBe(500)
    expect(sliderStep(5_000)).toBe(250)
    expect(sliderStep(187_500)).toBe(10_000)
    expect(sliderStep(6_000)).toBe(500)
  })
  it('never goes below a dollar or divides by zero', () => {
    expect(sliderStep(3)).toBe(1)
    expect(sliderStep(0)).toBe(1)
  })
})
