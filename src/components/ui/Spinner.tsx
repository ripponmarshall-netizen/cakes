import { Logo } from '../Logo'

export function Spinner({ fullScreen = false }: { fullScreen?: boolean }) {
  if (fullScreen) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center" role="status" aria-label="Loading">
        <Logo size={64} />
      </div>
    )
  }
  return (
    <div className="flex justify-center py-14" role="status" aria-label="Loading">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-ink-200 border-t-ink-700" />
    </div>
  )
}
