import { useEffect } from 'react'

declare global {
  interface Window {
    /** Set by index.html: hands the loading screen over to the app. */
    plSplashDone?: () => void
  }
}
import { useAuth } from './context/AuthContext'
import { outbox } from './lib/outbox'
import { useToast } from './components/ui/Toast'
import { useAdmin } from './hooks/useAdmin'
import { useHashRoute } from './hooks/useHashRoute'
import { AuthScreen } from './components/AuthScreen'
import { AccessGate } from './components/AccessGate'
import { Header } from './components/Header'
import { PartnerList } from './components/partner/PartnerList'
import { PartnerView } from './components/partner/PartnerView'
import { PublicStatement } from './components/PublicStatement'
import { Spinner } from './components/ui/Spinner'

export default function App() {
  const { session, loading } = useAuth()
  const admin = useAdmin(session?.user.id)
  const { route, navigate } = useHashRoute()
  const { toast } = useToast()

  // A write queued earlier (e.g. before closing the app offline) that the server then refused.
  useEffect(
    () => outbox.onFailed((entry, message) => toast(`Couldn’t save ${entry.label}: ${message}`, 'error')),
    [toast],
  )

  // Members' statement links work without an account.
  const statement = route.name === 'statement'
  const booting = !statement && (loading || (!!session && admin.state === 'checking'))
  // Once there's a screen to show, the loading screen fades.
  useEffect(() => {
    if (!booting) window.plSplashDone?.()
  }, [booting])

  if (statement) return <PublicStatement token={route.token} />
  if (booting) return <Spinner fullScreen />
  if (!session) return <AuthScreen />
  if (admin.state !== 'admin') return <AccessGate admin={admin} />

  const isPartner = route.name === 'partner'

  return (
    <div className="min-h-[100dvh] pb-20">
      <Header onHome={isPartner ? () => navigate({ name: 'home' }) : undefined} />
      <main className="px-safe">
        <div className="mx-auto max-w-3xl px-5 pb-8 pt-2 sm:px-8 sm:pt-6 lg:max-w-6xl">
          {/* Keyed so each page starts fresh when you move between them. */}
          <div key={isPartner ? route.id : 'home'} className="animate-fade">
            {isPartner ? (
              <PartnerView partnerId={route.id} onGone={() => navigate({ name: 'home' })} onOpen={(id) => navigate({ name: 'partner', id })} />
            ) : (
              <PartnerList onOpen={(id) => navigate({ name: 'partner', id })} />
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
