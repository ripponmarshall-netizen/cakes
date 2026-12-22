/**
 * The mark: the circle of members, with one of them (gold) taking the draw.
 * The same ring, drawn from real data, runs through the app (ui/CycleRing).
 * index.html and public/partner.svg carry their own copies; keep them in step.
 */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="block shrink-0">
      <rect width="64" height="64" rx="15" fill="#372f55" />
      <g fill="none" strokeWidth="8.5" transform="rotate(-90 32 32)">
        <circle cx="32" cy="32" r="17" stroke="#8f84bd" pathLength="8" strokeDasharray="0.72 0.28" strokeDashoffset="-0.14" />
        <circle cx="32" cy="32" r="17" stroke="#372f55" strokeWidth="9.5" pathLength="8" strokeDasharray="1 7" />
        <circle cx="32" cy="32" r="17" stroke="#efc28e" pathLength="8" strokeDasharray="0.72 7.28" strokeDashoffset="-0.14" />
      </g>
    </svg>
  )
}
