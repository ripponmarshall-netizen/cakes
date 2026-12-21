import { useState } from 'react'
import { Button } from './Button'
import { EmptyState } from './EmptyState'

/** The ledger couldn't be read and there's no saved copy to show instead. */
export function LoadError({ message, retry, title = 'Couldn’t load the ledger' }: { message: string; retry: () => unknown; title?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <EmptyState
      title={title}
      action={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true)
            await retry()
            setBusy(false)
          }}
        >
          Try again
        </Button>
      }
    >
      {message}
    </EmptyState>
  )
}
