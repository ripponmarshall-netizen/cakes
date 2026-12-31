import { useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from './ui/Toast'
import { Button } from './ui/Button'
import { Field, Input, Segmented } from './ui/Input'
import { Icon, type IconName } from './ui/Icon'
import { Logo } from './Logo'
import { Note } from './ui/Note'
import { friendlyError } from '../lib/errors'

const INVITE_CODE = import.meta.env.VITE_SIGNUP_INVITE_CODE as string

type Mode = 'signin' | 'signup'

export function AuthScreen() {
  const { signIn, signUp } = useAuth()
  const { toast } = useToast()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (mode === 'signup') {
      if (!displayName.trim()) {
        setError('Please enter your name.')
        return
      }
      if (inviteCode.trim() !== INVITE_CODE) {
        setError('That invite code is not correct.')
        return
      }
    }

    setSubmitting(true)
    try {
      if (mode === 'signin') {
        await signIn(email.trim(), password)
      } else {
        const { needsConfirmation } = await signUp({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
        })
        if (needsConfirmation) {
          toast('Account created. Check your email to confirm, then sign in.', 'info')
          setMode('signin')
        } else {
          toast('Welcome! Your account is ready.', 'success')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <Segmented
        label="Sign in or create an account"
        value={mode}
        onChange={(m) => {
          setMode(m)
          setError(null)
        }}
        options={[
          { value: 'signin', label: 'Sign in' },
          { value: 'signup', label: 'Create account' },
        ]}
      />

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {mode === 'signup' && (
          <Field label="Your name">
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Miss Pearl" autoComplete="name" />
          </Field>
        )}
        <Field label="Email">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
        </Field>
        <Field label="Password" hint={mode === 'signup' ? 'At least 6 characters.' : undefined}>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
          />
        </Field>
        {mode === 'signup' && (
          <Field label="Invite code" hint="Ask the banker for the code.">
            <Input value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} />
          </Field>
        )}
        {error && <Note tone="red">{friendlyError(error)}</Note>}
        <Button type="submit" loading={submitting} className="w-full">
          {mode === 'signin' ? 'Sign in' : 'Create account'}
        </Button>
      </form>

      <p className="mt-6 text-[14px] text-ink-500">Accounts are for bankers. Members use the link their banker sends them.</p>
    </AuthShell>
  )
}

const seats: { icon: IconName; text: string }[] = [
  { icon: 'coins', text: 'Every payment ticked off' },
  { icon: 'calendar', text: 'Every month in view' },
  { icon: 'draw', text: 'Every draw in order' },
]

/** The framed card that says what this is, and whatever's needed to get in underneath. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] sm:justify-center">
      <div className="card shrink-0 animate-rise">
        <div className="card-in px-6 pb-4 pt-6">
          <Logo size={48} />
          <h1 className="title mt-5 text-[30px]">Partner Ledger</h1>
          <ul className="stagger mt-3">
            {seats.map((s) => (
              <li key={s.icon} className="flex h-10 items-center gap-3 text-[16px] text-ink-600">
                <Icon name={s.icon} size={20} className="text-brand-600" /> {s.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-8">{children}</div>
    </div>
  )
}
