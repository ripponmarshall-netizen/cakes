export const NO_SIGNAL = 'couldn’t reach the server. Check your signal and try again.'

/** Browsers' own wording for a failed request ("TypeError: Load failed") in words that help. */
export function friendlyError(message: string): string {
  const out = message.replace(/(TypeError:\s*)?(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?|The Internet connection appears to be offline\.?)(\s*\([^)]*\))?/i, NO_SIGNAL)
  return out.charAt(0).toUpperCase() + out.slice(1)
}
