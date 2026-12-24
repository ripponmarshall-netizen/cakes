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
    <>
      {/* Solid, not frosted: it runs up under the status bar and Dynamic Island,
          where a blur smears whatever scrolls beneath it. */}
      <header ref={ref} className={`pt-safe px-safe sticky top-0 z-30 border-b bg-canvas transition-colors duration-150 ${scrolled && onHome ? 'border-line-soft' : 'border-transparent'}`}>
        {onHome && (
          <div className="mx-auto flex h-[4.25rem] max-w-3xl items-center justify-between gap-3 px-5 sm:px-8 lg:max-w-6xl">
            <button type="button" onClick={onHome} className="tap group flex items-center gap-3 text-[16px] font-medium text-blush">
              <span className="flex h-12 w-12 items-center justify-center rounded-[18px] bg-well shadow-tile">
                <Icon name="chevron-left" size={22} className="transition-transform duration-200 group-active:-translate-x-1" />
              </span>
              Partners
            </button>
            <button type="button" onClick={() => setShowAccount(true)} aria-label={`Account: ${name}`} title={`${name}: account, bankers and appearance`} className="tap flex h-12 w-12 items-center justify-center">
              <Avatar id={id} name={name} size={40} />
            </button>
          </div>
        )}
        <OfflineBanner />
        <RefusedDraws />
      </header>
      {!onHome && (
        // Home opens with a greeting that scrolls away with the page.
        <div className="px-safe">
          <div className="mx-auto flex max-w-3xl items-end justify-between gap-4 px-5 pb-3 pt-9 sm:px-8 lg:max-w-6xl">
            <h1 className="min-w-0 animate-rise text-[28px] leading-[1.2] text-blush">
              <span className="block truncate font-light">Hi {firstName(name.split('@')[0])}</span>
              <span className="block font-bold tracking-[-0.015em]">Partner Ledger</span>
            </h1>
            <button
              type="button"
              onClick={() => setShowAccount(true)}
              aria-label={`Account: ${name}`}
              title={`${name}: account, bankers and appearance`}
              className="tap relative flex h-[4.5rem] w-[5.25rem] shrink-0 items-end justify-center overflow-visible rounded-[20px] bg-well shadow-tile"
            >
              <Avatar id={id} name={name} size={50} className="!absolute -top-3.5 left-1/2 -ml-[25px] animate-pop" />
              <span className="w-full truncate rounded-b-[20px] bg-raised px-2 py-[5px] text-center text-[12px] font-semibold text-ink-900">Account</span>
            </button>
          </div>
        </div>
      )}
      <AccountModal open={showAccount} onClose={() => setShowAccount(false)} name={name} />
    </>
  )
}
