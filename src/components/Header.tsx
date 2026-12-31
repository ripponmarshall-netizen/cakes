import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { firstName } from '../lib/whatsapp'
import { Avatar } from './ui/Avatar'
import { Icon } from './ui/Icon'
import { OfflineBanner } from './OfflineBanner'
import { RefusedDraws } from './RefusedDraws'
import { AccountModal } from './AccountModal'

export function Header({ onHome }: { onHome?: () => void }) {
  const { profile, session } = useAuth()
  const name = profile?.display_name ?? session?.user.email ?? 'there'
  const id = session?.user.id ?? ''
  const ref = useRef<HTMLElement>(null)
  const [showAccount, setShowAccount] = useState(false)
  // The rule under the header only shows once the page has scrolled.
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Its height changes with the notch (safe area) and the offline banner, so
  // it's published as --header-h for anything that has to sit under it.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const root = document.documentElement
    const publish = () => root.style.setProperty('--header-h', `${el.offsetHeight}px`)
    publish()
    const ro = new ResizeObserver(publish)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--header-h')
    }
  }, [])

  const account = (
    <button
      type="button"
      onClick={() => setShowAccount(true)}
      aria-label={`Account: ${name}`}
      title={`${name}: account, bankers and appearance`}
      className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-well"
    >
      <Avatar id={id} name={name} size={36} />
    </button>
  )

  return (
    <>
      {/* Solid, not frosted: it runs up under the status bar and Dynamic Island,
          where a blur smears whatever scrolls beneath it. */}
      <header ref={ref} className={`pt-safe px-safe sticky top-0 z-30 border-b bg-canvas transition-colors duration-150 print:hidden ${scrolled ? 'border-line-soft' : 'border-transparent'}`}>
        <div className="mx-auto flex h-[3.75rem] max-w-3xl items-center justify-between gap-3 px-5 sm:px-8 lg:max-w-6xl">
          {onHome ? (
            <button type="button" onClick={onHome} aria-label="Back to all partners" title="All partners" className="tap group flex h-11 w-11 items-center justify-center rounded-full bg-well text-ink-900">
              <Icon name="chevron-left" size={22} strokeWidth={2.1} className="-ml-0.5 transition-transform duration-200 group-active:-translate-x-1" />
            </button>
          ) : (
            <p className="truncate text-[16px] text-ink-500">Hi {firstName(name.split('@')[0])}</p>
          )}
          {account}
        </div>
        <OfflineBanner />
        <RefusedDraws />
      </header>
      <AccountModal open={showAccount} onClose={() => setShowAccount(false)} name={name} />
    </>
  )
}
