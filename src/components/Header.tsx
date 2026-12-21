import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { initials } from '../lib/format'
import { Logo } from './Logo'
import { Icon } from './ui/Icon'
import { OfflineBanner } from './OfflineBanner'
import { AccountModal } from './AccountModal'

export function Header({ onHome }: { onHome?: () => void }) {
  const { profile, session } = useAuth()
  const name = profile?.display_name ?? session?.user.email ?? 'You'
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

  // Sticky bits further down (the partner tab bar) sit under the header. Its
  // height changes with the notch (safe area) and the offline banner, so it's
  // published as --header-h rather than hard-coded.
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

  return (
    // Solid, not frosted: it runs up under the status bar and Dynamic Island,
    // where a blur smears whatever scrolls beneath it.
    <header ref={ref} className={`pt-safe px-safe sticky top-0 z-30 border-b bg-canvas transition-colors duration-150 ${scrolled ? 'border-line-soft' : 'border-transparent'}`}>
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-5 sm:px-8 lg:max-w-6xl">
        {onHome ? (
          <button type="button" onClick={onHome} className="tap -ml-2.5 flex h-11 items-center gap-0.5 rounded-xl pr-3 text-[16px] font-medium text-ink-700 hover:text-ink-900">
            <Icon name="chevron-left" size={24} />
            Partners
          </button>
        ) : (
          <div className="flex min-w-0 items-center gap-2.5">
            <Logo size={28} />
            <h1 className="title truncate text-[17px]">Partner Ledger</h1>
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowAccount(true)}
          aria-label={`Account: ${name}`}
          title={`${name}: account, bankers and appearance`}
          className="tap -mr-1 flex h-11 w-11 items-center justify-center"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-[13px] font-semibold text-ink-700">{initials(name)}</span>
        </button>
      </div>
      <OfflineBanner />
      <AccountModal open={showAccount} onClose={() => setShowAccount(false)} name={name} />
    </header>
  )
}
