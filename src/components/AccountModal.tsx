import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { formatDay } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { useToast } from './ui/Toast'
import { useConfirm } from './ui/Confirm'
import { Modal } from './ui/Modal'
import { Button } from './ui/Button'
import { Field, Input, Segmented } from './ui/Input'
import { Note } from './ui/Note'
import { Icon } from './ui/Icon'
import { Spinner } from './ui/Spinner'
import { friendlyError } from '../lib/errors'
import { SectionHead } from './partner/shared'
import { outbox } from '../lib/outbox'
import { Avatar } from './ui/Avatar'
import { useTheme, type ThemePref } from '../hooks/useTheme'

interface Banker {
  user_id: string
  display_name: string
  email: string
  added_at: string
}

/**
 * You, how the app looks, and who else can open the ledger. Co-bankers sign up
 * first, then get added here by email.
 */
export function AccountModal({ open, onClose, name }: { open: boolean; onClose: () => void; name: string }) {
  const { session, signOut } = useAuth()
  const theme = useTheme()
  const { toast } = useToast()
  const confirm = useConfirm()
  const [bankers, setBankers] = useState<Banker[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_admins')
    if (error) setError(error.message)
    else {
      setError(null)
      setBankers((data ?? []) as Banker[])
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setBankers(null)
    setEmail('')
    void load()
  }, [open, load])

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    setAdding(true)
    const { error } = await supabase.rpc('add_admin', { p_email: email.trim() })
    setAdding(false)
    if (error) return toast(error.message, 'error')
    toast(`${email.trim()} can now open the ledger`)
    setEmail('')
    void load()
  }

  async function remove(b: Banker) {
    const you = b.user_id === session?.user.id
    const ok = await confirm({
      title: you ? 'Remove yourself?' : `Remove ${b.display_name}?`,
      message: you
        ? 'You’ll lose access to the ledger straight away. Another banker can add you back.'
        : `${b.display_name} can’t open the ledger any more. Everything they recorded stays, with their name on it.`,
      confirmLabel: 'Remove',
      danger: true,
    })
    if (!ok) return
    const { error } = await supabase.rpc('remove_admin', { p_user: b.user_id })
    if (error) return toast(error.message, 'error')
    toast(`${b.display_name} removed`, 'info')
    if (you) window.location.reload()
    else void load()
  }

  async function askSignOut() {
    const waiting = outbox.pendingCount()
    const ok = await confirm({
      title: 'Sign out?',
      message: waiting
        ? `${waiting === 1 ? '1 change hasn’t' : `${waiting} changes haven’t`} reached the server yet and will be lost. Get a signal and let them sync first.`
        : 'The copy of the ledger saved on this device for offline use is cleared too.',
      confirmLabel: waiting ? 'Sign out anyway' : 'Sign out',
      danger: waiting > 0,
    })
    if (ok) void signOut()
  }

  return (
    <Modal open={open} onClose={onClose} title={name} subtitle={session?.user.email}>
      <Field label="Appearance" group hint={theme.pref === 'system' ? 'Dusk when your phone is in dark mode, light when it isn’t.' : undefined}>
        <Segmented
          label="Appearance"
          value={theme.pref}
          onChange={(v: ThemePref) => theme.choose(v)}
          options={[
            { value: 'dark', label: 'Dusk' },
            { value: 'light', label: 'Light' },
            { value: 'system', label: 'Auto' },
          ]}
        />
      </Field>

      <SectionHead title="Bankers" className="mt-8" />
      <p className="-mt-1.5 mb-3 text-[14px] text-ink-500">Everyone who can open and change this ledger.</p>
      {error ? (
        <Note tone="red">{friendlyError(error)}</Note>
      ) : !bankers ? (
        <Spinner />
      ) : (
        <ul className="rows">
          {bankers.map((b) => (
            <li key={b.user_id} className="flex items-center gap-3 py-3">
              <Avatar id={b.user_id} name={b.display_name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink-900">
                  {b.display_name}
                  {b.user_id === session?.user.id && <span className="font-normal text-ink-500"> (you)</span>}
                </p>
                <p className="truncate text-[13px] text-ink-500">
                  {b.email}, since {formatDay(b.added_at)}
                </p>
              </div>
              {bankers.length > 1 && (
                <Button size="sm" variant="ghost" onClick={() => remove(b)} aria-label={`Remove ${b.display_name}`} className="-mr-3.5">
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-5 space-y-3">
        <Field label="Add a co-banker" hint="They create an account first (with the invite code), then you add their email here.">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cobanker@example.com" autoComplete="off" />
        </Field>
        <Button type="submit" variant="secondary" className="w-full" loading={adding} disabled={!email.trim()}>
          Add banker
        </Button>
      </form>

      <button type="button" onClick={askSignOut} className="panel tap mt-8 flex w-full items-center gap-3 px-4 py-4 text-left font-medium text-ink-900">
        <Icon name="logout" size={19} className="text-ink-500" /> Sign out
      </button>
    </Modal>
  )
}
