import { describe, expect, it } from 'vitest'
import { friendlyError } from './errors'

describe('friendlyError', () => {
  it('replaces the browser’s network errors', () => {
    expect(friendlyError('TypeError: Load failed')).toBe('Couldn’t reach the server. Check your signal and try again.')
    expect(friendlyError('TypeError: Failed to fetch (abc.supabase.co)')).toBe('Couldn’t reach the server. Check your signal and try again.')
    expect(friendlyError('Not saved: Failed to fetch')).toBe('Not saved: couldn’t reach the server. Check your signal and try again.')
  })
  it('leaves the server’s own messages alone', () => {
    expect(friendlyError('There has to be at least one banker.')).toBe('There has to be at least one banker.')
  })
})
