import { useSyncExternalStore } from 'react'
import { outbox } from '../lib/outbox'
import { friendlyError } from '../lib/errors'
import { Button } from './ui/Button'
import { Icon } from './ui/Icon'

/**
 * A draw the server refused, usually because another banker had already
 * recorded it. Cash may have gone out twice, so unlike a toast this stays until
 * someone dismisses it, even if the app is closed first. One at a time.
 */
export function RefusedDraws() {
  const refused = useSyncExternalStore(outbox.subscribe, outbox.refusedDraws)
  if (refused.length === 0) return null
  const [first] = refused
  return (
    <div role="alert" className="animate-fade bg-rose-50 text-rose-700">
      <div className="num mx-auto flex max-w-3xl items-start gap-3 px-5 py-3 text-[14px] leading-[1.45] sm:px-8 lg:max-w-6xl">
        <Icon name="alert" size={18} className="mt-px shrink-0" />
        <div className="min-w-0 flex-1 break-words">
          <p className="font-semibold">
            {first.label} was not saved
            {refused.length > 1 && <span className="whitespace-nowrap"> (1 of {refused.length})</span>}
          </p>
          <p>{friendlyError(first.message)}</p>
        </div>
        <Button variant="secondary" size="sm" className="!h-11" onClick={() => outbox.dismissRefused(first.key)}>
          Dismiss
        </Button>
      </div>
    </div>
  )
}
