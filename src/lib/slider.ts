/** A round step (1, 2.5 or 5 × a power of ten) giving a slider up to `max` at most 20 stops. */
export function sliderStep(max: number): number {
  const rough = max / 20
  if (!(rough > 0)) return 1
  const pow = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2.5, 5, 10].map((n) => n * pow).find((n) => n >= rough - 1e-9)!
  // Nobody pays a partner in cents.
  return Math.max(1, Math.ceil(step))
}
