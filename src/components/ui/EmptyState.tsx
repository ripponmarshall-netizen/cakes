import type { ReactNode } from 'react'

/** Says what goes here and gives the one thing to do about it. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="animate-fade border-y border-line-soft py-10">
      <h3 className="title text-[20px]">{title}</h3>
      {children && <p className="mt-2 max-w-md text-[15px] text-ink-500">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
