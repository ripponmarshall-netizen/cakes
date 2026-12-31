/** The small grey tile a dated row opens with: the month over the day (or the year). */
export function DateTile({ top, bottom, tone = 'plain' }: { top: string; bottom: string; tone?: 'plain' | 'now' | 'done' }) {
  const look = tone === 'now' ? 'bg-primary text-primary-ink' : tone === 'done' ? 'bg-brand-50 text-brand-700' : 'bg-raised text-ink-900'
  return (
    <span className={`num flex h-[3.5rem] w-[3.5rem] shrink-0 flex-col items-center justify-center rounded-[18px] leading-none ${look}`}>
      <span className="text-[16px] font-bold tracking-[-0.01em]">{top}</span>
      <span className={`mt-1.5 text-[12.5px] font-medium ${tone === 'plain' ? 'text-ink-500' : 'opacity-85'}`}>{bottom}</span>
    </span>
  )
}
