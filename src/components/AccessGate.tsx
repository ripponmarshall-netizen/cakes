import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import type { useAdmin } from '../hooks/useAdmin'
import { AuthShell } from './AuthScreen'
import { friendlyError } from '../lib/errors'
import { Button } from './ui/Button'

export function AccessGate({ admin }: { admin: ReturnType<typeof useAdmin> }) {
  const { session, signOut } = useAuth()
  const [busy, setBusy] = useState(false)

  const content = {
    claimable: {
      title: 'Set up your ledger',
      body: 'No banker has been set yet. Claim banker access to start tracking partners. Anyone else who signs up later will need you to add them.',
    },
    denied: {
      title: 'Waiting for access',
      body: 'Your account is created, but only the banker can open the ledger. Ask them to add you as a co-banker.',
    },
    error: {
      title: 'Couldn’t check access',
      body: admin.message ? friendlyError(admin.message) : 'Something went wrong talking to the server.',
    },
    checking: { title: '', body: '' },
    admin: { title: '', body: '' },
  }[admin.state]

  return (
    <AuthShell>
      <div>
        <h2 className="title text-[22px]">{content.title}</h2>
        <p className="mt-2 text-ink-600">{content.body}</p>
        <p className="mt-3 text-[14px] text-ink-500">Signed in as {session?.user.email}</p>
        <div className="mt-6 flex flex-col gap-2">
          {admin.state === 'claimable' && (
            <Button
              loading={busy}
              onClick={async () => {
                setBusy(true)
                await admin.claim()
                setBusy(false)
              }}
            >
              Claim banker access
            </Button>
          )}
          {admin.state !== 'claimable' && (
            <Button variant="secondary" onClick={() => admin.recheck()}>
              Check again
            </Button>
          )}
          <Button variant="ghost" onClick={() => signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </AuthShell>
  )
}
