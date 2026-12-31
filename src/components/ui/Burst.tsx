const pieces = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2
  const reach = 58 + (i % 3) * 26
  return { dx: Math.cos(angle) * reach * 1.5, dy: Math.sin(angle) * reach, color: ['#2b72f0', '#a8c8f9', '#26a050', '#f0a53c', '#c9b8f7'][i % 5] }
})

/** A quick scatter of dots. Mount it when there's something to celebrate; it plays once. */
export function Burst() {
  return (
    <span className="burst pointer-events-none absolute inset-0 z-10" aria-hidden>
      {pieces.map((p, i) => (
        <i key={i} style={{ background: p.color, '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, animationDelay: `${(i % 4) * 25}ms` } as React.CSSProperties} />
      ))}
    </span>
  )
}
