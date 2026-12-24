import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })

let answer = { status: 400, error: { message: 'Andre’s month 1 draw is already recorded.' } as { message: string } | null }
vi.mock('./supabase', () => ({
  canReachAsBanker: async () => true,
  supabase: { rpc: async () => answer, from: () => ({ upsert: async () => answer }) },
}))

/** The app as it is after a fresh start: only what's in storage survives. */
async function start() {
  vi.resetModules()
  const { outbox } = await import('./outbox')
  return outbox
}
const draw = { kind: 'rpc' as const, fn: 'record_payout', args: {}, shows: [] }

beforeEach(() => {
  store.clear()
  answer = { status: 400, error: { message: 'Andre’s month 1 draw is already recorded.' } }
})

describe('refused draws', () => {
  it('are kept until dismissed, across restarts', async () => {
    let outbox = await start()
    outbox.setEnabled(true)
    await outbox.enqueue(draw, 'Draw for Andre').done
    expect(outbox.refusedDraws()).toMatchObject([{ label: 'Draw for Andre', message: 'Andre’s month 1 draw is already recorded.' }])
    expect(outbox.pendingCount()).toBe(0)

    outbox = await start()
    expect(outbox.refusedDraws()).toHaveLength(1)
    outbox.dismissRefused(outbox.refusedDraws()[0].key)
    expect(outbox.refusedDraws()).toHaveLength(0)
    expect((await start()).refusedDraws()).toHaveLength(0)
  })

  it('queued before a restart are kept once, not also sent to the toast', async () => {
    ;(await start()).enqueue(draw, 'Draw for Andre') // no signal: never enabled
    const outbox = await start()
    const failed = vi.fn()
    outbox.onFailed(failed)
    outbox.setEnabled(true)
    await vi.waitFor(() => expect(outbox.refusedDraws()).toHaveLength(1))
    expect(failed).not.toHaveBeenCalled()
  })

  it('leaves other refusals, lost signal and saved draws alone', async () => {
    const outbox = await start()
    outbox.setEnabled(true)
    await outbox.enqueue({ kind: 'insert', table: 'contributions', rows: [{ id: 'c' }] }, 'Payment').done
    answer = { status: 200, error: null }
    await outbox.enqueue(draw, 'Draw for Andre').done
    answer = { status: 503, error: { message: 'busy' } }
    expect(await outbox.enqueue(draw, 'Draw for Andre').done).toBe('queued')
    expect(outbox.refusedDraws()).toHaveLength(0)
    outbox.clear()
  })

  it('are forgotten on signing out', async () => {
    const outbox = await start()
    outbox.setEnabled(true)
    await outbox.enqueue(draw, 'Draw for Andre').done
    outbox.clear()
    expect(outbox.refusedDraws()).toHaveLength(0)
    expect((await start()).refusedDraws()).toHaveLength(0)
  })
})
