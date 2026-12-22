import type { ReactNode } from 'react'

/** Says what goes here and gives the one thing to do about it. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel animate-rise px-6 py-8">
      {/* Empty seats round the table. */}
      <div className="stagger mb-5 flex" aria-hidden>
        {['bg-tint-lilac', 'bg-tint-sky', 'bg-tint-salmon', 'bg-tint-butter'].map((c) => (
          <span key={c} className={`-mr-2.5 h-11 w-11 rounded-full border-2 border-white ${c}`} />
        ))}
      </div>
      <h3 className="title text-[20px]">{title}</h3>
      {children && <p className="mt-2 max-w-md text-[15px] text-ink-500">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
