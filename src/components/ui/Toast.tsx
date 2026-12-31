import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { friendlyError } from '../../lib/errors'
import { Icon } from './Icon'

type ToastTone = 'success' | 'error' | 'info'

export interface ToastAction {
  label: string
  onClick: () => void
}

interface ToastItem {
  id: number
  message: string
  tone: ToastTone
  actions: ToastAction[]
  leaving: boolean
}

interface ToastContextValue {
  /** Shows a message and returns a function that takes it away early. */
  toast: (message: string, tone?: ToastTone, opts?: { actions?: ToastAction[] }) => () => void
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setItems((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 220)
  }, [])

  const toast = useCallback<ToastContextValue['toast']>(
    (message, tone = 'success', opts = {}) => {
      const id = Date.now() + Math.random()
      const actions = opts.actions ?? []
      setItems((prev) => [...prev.slice(-2), { id, message: tone === 'error' ? friendlyError(message) : message, tone, actions, leaving: false }])
      // Long enough to read and reach for Undo.
      timers.current.set(id, setTimeout(() => dismiss(id), actions.length ? 8000 : tone === 'error' ? 5200 : 3200))
      return () => dismiss(id)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {/* At the top, so a toast never covers the buttons of a sheet that's still open. Tap to dismiss. */}
      <div
        className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4"
        role="status"
        aria-live="polite"
      >
        {items.map((t) => (
          <div
            key={t.id}
            onClick={() => dismiss(t.id)}
            className={`pointer-events-auto flex w-full max-w-md cursor-pointer items-center gap-3 rounded-full py-2 pl-5 text-[15px] font-medium shadow-pop ${
              t.tone === 'error' ? 'bg-rose-600 text-canvas' : 'bg-ink-900 text-canvas'
            } ${t.actions.length ? 'pr-3' : 'pr-5'} ${t.leaving ? 'animate-fade-out' : 'animate-toast-in'}`}
          >
            {t.tone !== 'info' && <Icon name={t.tone === 'error' ? 'alert' : 'check'} size={18} className="shrink-0" />}
            <span className="min-w-0 flex-1 py-1">{t.message}</span>
            {t.actions.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  a.onClick()
                  dismiss(t.id)
                }}
                className="tap h-9 shrink-0 rounded-full bg-canvas/15 px-3.5 text-[14px] font-semibold hover:bg-canvas/25"
              >
                {a.label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within a ToastProvider')
  return ctx
}
