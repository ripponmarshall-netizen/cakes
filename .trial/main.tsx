/* Trial copy only: starts clean each time, and adds the strip of switches at the top. */
import { trial, PID } from './supabase'
try {
  for (const k of Object.keys(localStorage)) if (k.startsWith('pl:') && !k.includes('pref:')) localStorage.removeItem(k)
} catch {
  // storage is off: nothing to clear
}
const bar = document.createElement('div')
bar.id = 'trial-bar'
bar.innerHTML = `<span>Trial copy with made-up members</span><button type="button" id="t-off" aria-pressed="false">Go offline</button><button type="button" id="t-link">Member’s link</button>`
bar.setAttribute('style', 'display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;justify-content:center;padding:8px 12px;background:#1c1c1e;color:#fff;font:500 13px/1.3 -apple-system,system-ui,sans-serif')
for (const b of bar.querySelectorAll('button')) b.setAttribute('style', 'min-height:32px;border:0;border-radius:99px;padding:0 12px;background:#3a3a3e;color:#fff;font:inherit;font-weight:600')
document.body.prepend(bar)
const off = bar.querySelector<HTMLButtonElement>('#t-off')!
off.onclick = () => {
  trial.setOffline(!trial.state.offline)
  off.textContent = trial.state.offline ? 'Go back online' : 'Go offline'
  off.setAttribute('aria-pressed', String(trial.state.offline))
}
const link = bar.querySelector<HTMLButtonElement>('#t-link')!
const label = () => (link.textContent = location.hash.startsWith('#/s') ? 'Back to the app' : 'Member’s link')
link.onclick = () => (location.hash = location.hash.startsWith('#/s') ? `/p/${PID}` : trial.statementLink())
window.addEventListener('hashchange', label)
// The page that shows this copy doesn't allow these three, so say so instead of doing nothing.
let hide = 0
const say = (what: string) => {
  bar.querySelector('span')!.textContent = `${what} in the real app, not in this copy`
  clearTimeout(hide)
  hide = window.setTimeout(() => (bar.querySelector('span')!.textContent = 'Trial copy with made-up members'), 5000)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
window.print = () => say('Printing works')
window.open = () => (say('WhatsApp opens'), null)
// Made-up numbers: never open a chat or a call to one.
document.addEventListener(
  'click',
  (e) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]')
    if (!a || !/wa\.me|whatsapp|^tel:/.test(a.href)) return
    e.preventDefault()
    say(a.href.startsWith('tel:') ? 'Calling works' : 'WhatsApp opens')
  },
  true,
)
const click = HTMLAnchorElement.prototype.click
HTMLAnchorElement.prototype.click = function () {
  if (this.download) say('Downloads work')
  else click.call(this)
}
// The page around this copy sets its own light or dark: keep to the app's setting.
const look = () => {
  let pref = 'light'
  try {
    pref = JSON.parse(localStorage.getItem('pl:v2:pref:look')!) || 'light'
  } catch {
    // storage is off: light
  }
  const want = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'
  if (document.documentElement.dataset.theme !== want) document.documentElement.dataset.theme = want
}
if (window.self !== window.top) new MutationObserver(() => setTimeout(look, 50)).observe(document.documentElement, { attributeFilter: ['data-theme'] })
if (!location.hash) location.hash = `/p/${PID}`
void import('../src/main')
