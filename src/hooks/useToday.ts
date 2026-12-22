import { useEffect, useState } from 'react'
import { todayIso } from '../lib/format'

/**
 * Today's date, kept current. An installed app can stay open past midnight or
 * be frozen for days, and what's due depends on the month it is now.
 */
export function useToday(): string {
  const [today, setToday] = useState(todayIso)
  useEffect(() => {
    const check = () => setToday(todayIso())
    const t = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return today
}
