import { NO_SIGNAL } from './errors'
import { canReachAsBanker, supabase } from './supabase'

/** Every row of a table, fetched a page at a time (Supabase returns at most 1,000 per request). */
export async function fetchAll<T>(table: string, orderBy = 'id'): Promise<{ data: T[]; error: string | null }> {
  const PAGE = 1000
  const out: T[] = []
  // Signed-out requests get empty lists back, which would pass for "nothing recorded".
  if (!(await canReachAsBanker())) return { data: out, error: NO_SIGNAL }
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderBy, { ascending: true })
      // On id too, so rows saved at the same moment can't repeat or go missing between pages.
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return { data: out, error: error.message }
    out.push(...((data ?? []) as T[]))
    if (!data || data.length < PAGE) return { data: out, error: null }
  }
}
