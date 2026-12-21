import { useSyncExternalStore } from 'react'
import { useOnline } from '../hooks/useOnline'
import { outbox } from '../lib/outbox'
import { plural } from '../lib/format'

export function OfflineBanner() {
  const online = useOnline()
  const queue = useSyncExternalStore(outbox.subscribe, outbox.snapshot)
  const waiting = queue.filter((e) => e.state === 'pending').length
  if (online && waiting === 0) return null
  const cls = 'num animate-fade block w-full bg-accent-50 px-5 py-2.5 text-center text-[13px] font-medium leading-[1.4] text-accent-700'
  if (online) {
    return (
      <button type="button" onClick={() => void outbox.flush()} className={cls}>
        Syncing {plural(waiting, 'change')}. Tap to retry now.
      </button>
    )
  }
  return (
    <div role="status" className={cls}>
      No signal. Payments, payouts and voids are saved on this phone{waiting > 0 ? ` (${waiting} waiting)` : ''} and sync when you’re back.
    </div>
  )
}
