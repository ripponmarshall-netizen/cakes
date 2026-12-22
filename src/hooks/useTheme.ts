import { useCallback, useState } from 'react'
import { readCache, writeCache } from '../lib/cache'

/** 'dark' is Dusk, the look the app was drawn in and what you get until you choose. */
export type ThemePref = 'system' | 'light' | 'dark'

const KEY = 'pref:theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')
const saved = (): ThemePref => readCache<ThemePref>(KEY) ?? 'dark'

/** Applies a preference to <html>. The same logic runs inline in index.html before first paint. */
function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && media().matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#4a426b' : '#ece8de')
}

/** On Auto, changes with the phone on every screen (sign-in and members' statements too). Called once at start-up. */
export function followSystemTheme() {
  media().addEventListener('change', () => {
    if (saved() === 'system') apply('system')
  })
}

/** Dusk, light, or follow the phone. Remembered on this device. */
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(saved)
  const choose = useCallback((next: ThemePref) => {
    writeCache(KEY, next)
    apply(next)
    setPref(next)
  }, [])
  return { pref, choose }
}
