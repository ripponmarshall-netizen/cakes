import { useCallback, useEffect, useState } from 'react'

export type Route = { name: 'home' } | { name: 'partner'; id: string } | { name: 'statement'; token: string }

function parse(hash: string): Route {
  // A statement link that got cut short still belongs to a member: say it's
  // broken (empty token) rather than show them the bankers' sign-in.
  if (/^#\/s\b/i.test(hash)) return { name: 'statement', token: hash.match(/^#\/s\/([0-9a-f-]{36})/i)?.[1] ?? '' }
  const m = hash.match(/^#\/p\/([0-9a-f-]{36})/i)
  return m ? { name: 'partner', id: m[1] } : { name: 'home' }
}

/** Tiny hash router so a refresh keeps you on the same partner (works on GitHub Pages). */
export function useHashRoute() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash))

  useEffect(() => {
    const onChange = () => {
      setRoute(parse(window.location.hash))
      // Instant: the page has scroll-behavior: smooth, and a new screen shouldn't scroll into view.
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback((to: Route) => {
    window.location.hash = to.name === 'partner' ? `/p/${to.id}` : to.name === 'statement' ? `/s/${to.token}` : '/'
  }, [])

  return { route, navigate }
}
