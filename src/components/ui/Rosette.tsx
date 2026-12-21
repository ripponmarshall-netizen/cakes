/** The engraved rosette from a banknote: one wavy circle, turned a little at a time. */
const wave = (() => {
  const pts: string[] = []
  for (let i = 0; i <= 360; i++) {
    const a = (i * Math.PI) / 180
    const r = 74 + 22 * Math.sin(8 * a)
    pts.push(`${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`)
  }
  return `M${pts.join('L')}Z`
})()

export function Rosette({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="0.45" aria-hidden className={`pointer-events-none ${className}`}>
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={wave} transform={`rotate(${i * 5} 100 100)`} />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <path key={`in-${i}`} d={wave} transform={`rotate(${i * 7.5} 100 100) translate(100 100) scale(0.5) translate(-100 -100)`} strokeWidth="0.9" />
      ))}
    </svg>
  )
}
