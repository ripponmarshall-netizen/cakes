import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { clearCache, readCache, writeCache } from '../lib/cache'
import { outbox } from '../lib/outbox'
import { storedSession, supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

interface SignUpArgs {
  email: string
  password: string
  displayName: string
}

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (args: SignUpArgs) => Promise<{ needsConfirmation: boolean }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(storedSession)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(() => !storedSession())

  useEffect(() => {
    // "No session" also comes back when the token has run out and there's no
    // signal to renew it. The stored sign-in is still good then, so the saved
    // ledger stays open; it's renewed once the connection is back.
    const accept = (next: Session | null) => setSession(next ?? storedSession())
    supabase.auth
      .getSession()
      .then(({ data }) => accept(data.session))
      .catch(() => accept(null))
      // Whatever happened, never leave the app on its loading screen.
      .finally(() => setLoading(false))

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') setSession(null)
      else accept(next)
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  // Queued payments only go out with a session behind them.
  useEffect(() => {
    outbox.setEnabled(!!session)
  }, [session])

  // Load the signed-in user's profile (their display name).
  useEffect(() => {
    const userId = session?.user.id
    if (!userId) {
      setProfile(null)
      return
    }
    let active = true
    // The saved copy, so the banker's name still signs messages offline.
    setProfile(readCache<Profile>(`profile:${userId}`))
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return
        setProfile(data as Profile)
        writeCache(`profile:${userId}`, data)
      })
    return () => {
      active = false
    }
  }, [session?.user.id])

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  async function signUp({ email, password, displayName }: SignUpArgs) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    })
    if (error) throw error
    // If email confirmation is on, there's a user but no session yet.
    const needsConfirmation = !data.session && !!data.user
    return { needsConfirmation }
  }

  async function signOut() {
    // Without a signal the server can't be told, and supabase-js then keeps the
    // session: you'd stay signed in with the offline copy already wiped. End it
    // on this device regardless; the token simply expires on the server.
    const { error } = await supabase.auth.signOut()
    if (error) await supabase.auth.signOut({ scope: 'local' })
    outbox.clear()
    clearCache()
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
