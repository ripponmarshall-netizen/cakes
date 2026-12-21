import { createClient, type Session } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. Copy .env.example to .env.local and fill in the values.',
  )
}

/** supabase-js's own default key, spelled out because storedSession() reads it too. */
const storageKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey,
  },
})

/**
 * The sign-in kept on this device, even when its hour-long token has run out.
 * getSession() answers "no session" when it can't reach the server to renew
 * one, but only a real sign-out (or a refused renewal) clears the stored copy,
 * so this tells "signed out" apart from "no signal".
 */
export function storedSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Session | null
    return s?.refresh_token && s.user?.id ? s : null
  } catch {
    return null
  }
}

/**
 * Whether requests would go out as the signed-in banker right now. When the
 * token can't be renewed supabase-js falls back to the public key, and the
 * database then answers reads with no rows and updates with "nothing to
 * change" — both look like success.
 */
export async function canReachAsBanker(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  const { data } = await supabase.auth.getSession()
  return !!data.session
}
