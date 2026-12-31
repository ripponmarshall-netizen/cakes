import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
const PID = '11111111-1111-4111-8111-111111111111'
mkdirSync('shots', { recursive: true })
let errors: string[] = []
const shot = async (page: Page, name: string, full = false) => {
  await page.evaluate(() => document.getElementById('trial-bar')?.setAttribute('hidden', ''))
  await page.addStyleTag({ content: '#trial-bar[hidden]{display:none!important}body[data-full]>nav{display:none!important}' })
  if (full) await page.evaluate(() => document.body.setAttribute('data-full', ''))
  await page.waitForTimeout(1100)
  await page.screenshot({ path: `shots/${test.info().project.name}-${name}.jpg`, type: 'jpeg', quality: 80, fullPage: full, scale: process.env.CI ? 'device' : 'css' })
  await page.evaluate(() => {
    document.getElementById('trial-bar')?.removeAttribute('hidden')
    document.body.removeAttribute('data-full')
  })
}
const fits = async (page: Page, where: string) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(over, `${where} runs ${over}px off the side`).toBeLessThanOrEqual(0)
}
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto('/index.html')
  await expect(page.getByRole('heading', { name: 'Sample Partner' })).toBeVisible()
})
test.afterEach(() => expect(errors).toEqual([]))
const tab = async (page: Page, name: string) => {
  await page.getByRole('tab', { name, exact: true }).click()
  await page.waitForTimeout(350)
}
/** The digits the rolling figure is actually showing, read off the screen's geometry. */
const rolled = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.odo-col')].map((c) => {
      const top = c.getBoundingClientRect().top
      return [...c.querySelectorAll('.odo-stack > span')].find((d) => Math.abs(d.getBoundingClientRect().top - top) < 2)?.textContent ?? '?'
    }).join(''),
  )
const wide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024

test('every screen', async ({ page }) => {
  await shot(page, '01-today')
  await shot(page, '02-today-full', true)
  await fits(page, 'Today')
  expect(await rolled(page)).toBe('146000')
  for (const t of ['Calendar', 'Draws', 'Members']) {
    await tab(page, t)
    await shot(page, `03-${t.toLowerCase()}`, t !== 'Calendar')
    if (t === 'Calendar') await shot(page, '03-calendar-full', true)
    await fits(page, t)
  }
  await tab(page, 'Calendar')
  await page.getByRole('tab', { name: 'Everyone' }).click()
  await shot(page, '04-everyone')
  await fits(page, 'Everyone')
  await page.getByRole('button', { name: 'Record something' }).click()
  await shot(page, '05-record')
  await page.getByRole('dialog').getByRole('button', { name: /Keisha Brown/ }).click()
  await expect(page.getByRole('heading', { name: 'Keisha Brown' })).toBeVisible()
  await shot(page, '06-payment')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Back to all partners' }).click()
  await expect(page.getByRole('heading', { name: 'Partners', exact: true })).toBeVisible()
  await shot(page, '07-home', true)
  await fits(page, 'Partners')
})

test('dark', async ({ page }) => {
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'))
  await shot(page, '08-dark-today', true)
  await tab(page, 'Calendar')
  await shot(page, '08-dark-calendar')
  await page.getByRole('tab', { name: 'Everyone' }).click()
  await shot(page, '08-dark-everyone')
  await tab(page, 'Members')
  await shot(page, '08-dark-members')
})

test('tick a payment, undo it, and take a part payment with the slider', async ({ page }) => {
  await tab(page, 'Calendar')
  await page.getByRole('button', { name: /^Mark Simone Bailey paid/ }).click()
  await expect(page.getByRole('button', { name: 'Simone Bailey: paid. See details' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: /^Mark Simone Bailey paid/ })).toBeVisible()
  await page.getByRole('button', { name: /^SB Simone Bailey|^Simone Bailey J/ }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Simone Bailey' })).toBeVisible()
  await page.waitForTimeout(900)
  const range = dialog.getByRole('slider')
  await range.fill('5')
  const amount = await dialog.getByRole('spinbutton').inputValue()
  expect(Number(amount)).toBeGreaterThan(0)
  expect(Number(amount)).toBeLessThan(10000)
  const box = (await range.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width + 60, box.y + box.height / 2, { steps: 8 })
  await page.screenshot({ path: `shots/${test.info().project.name}-09-slider.jpg`, type: 'jpeg', quality: 80, scale: process.env.CI ? 'device' : 'css' })
  await page.mouse.up()
  await expect(dialog.getByRole('spinbutton')).toHaveValue('10000')
  await range.fill('3')
  await dialog.getByRole('button', { name: 'Record payment' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByText('J$8,500 left of J$10,000')).toBeVisible()
})

test('void a payment', async ({ page }) => {
  await tab(page, 'Calendar')
  await page.getByRole('button', { name: 'Marcia Reid: paid. See details' }).click()
  await page.getByRole('button', { name: /^Void J\$20,000 payment/ }).click()
  await page.getByLabel('Reason').fill('Recorded twice')
  await page.getByRole('button', { name: 'Void payment' }).click()
  await expect(page.getByText('Voided: Recorded twice')).toBeVisible()
  await shot(page, '10-void')
})

test('offline: record, wait, sync', async ({ page }) => {
  await tab(page, 'Calendar')
  await page.locator('#t-off').click()
  await page.getByRole('button', { name: /^Mark Nadine Foster paid/ }).click()
  await expect(page.getByRole('button', { name: 'Nadine Foster: paid. See details' })).toBeVisible()
  await expect(page.getByText(/No signal\..*1 waiting/)).toBeVisible()
  await shot(page, '11-offline')
  await page.locator('#t-off').click()
  await expect(page.getByText(/No signal/)).toHaveCount(0)
  await page.waitForTimeout(600)
  await expect(page.getByRole('button', { name: 'Nadine Foster: paid. See details' })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pl:v2:outbox') ?? '[]').length)).toBe(0)
})

test('pay out a draw, then have one refused', async ({ page }) => {
  await page.getByRole('button', { name: 'Pay out Kemar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Pay out Kemar Wright' }).last()).toBeVisible()
  await shot(page, '12-payout')
  await page.getByRole('button', { name: 'Record payout' }).click()
  await expect(page.getByRole('heading', { name: /^Collect J\$/ })).toBeVisible()
  await shot(page, '13-collect')
  await page.evaluate(() => (window as any).trial.refuseNext())
  await page.getByRole('button', { name: 'Record something' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pay out' }).click()
  await page.getByRole('button', { name: 'Record payout' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'was not saved' })).toBeVisible()
  await expect(page.getByText('J$84,000 paid to Keisha Brown')).toHaveCount(0)
  await shot(page, '14-refused')
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(page.getByText('was not saved')).toHaveCount(0)
})

test('void a payout and reorder', async ({ page }) => {
  await tab(page, 'Draws')
  await page.getByRole('button', { name: 'Void Devon Clarke’s payout' }).click()
  await page.getByLabel('Reason').fill('Wrong member')
  await page.getByRole('button', { name: 'Void payout' }).click()
  await expect(page.getByRole('button', { name: /^Pay out Devon Clarke/ })).toBeVisible()
  await page.getByRole('button', { name: 'Reorder' }).click()
  await shot(page, '15-reorder')
  await fits(page, 'Reorder')
})

test('statement: on screen, printed, and by link', async ({ page, browserName }) => {
  await tab(page, 'Members')
  await page.getByRole('button', { name: /Devon Clarke/ }).first().click()
  await shot(page, '16-member')
  await page.getByRole('button', { name: 'Statement' }).click()
  await expect(page.getByRole('heading', { name: 'Statement' })).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.print-root')).toBeVisible()
  await expect(page.locator('#root')).toBeHidden()
  await expect(page.locator('nav')).toBeHidden()
  await page.screenshot({ path: `shots/${test.info().project.name}-17-print.jpg`, type: 'jpeg', quality: 80, fullPage: true, scale: process.env.CI ? 'device' : 'css' })
  if (browserName === 'chromium') writeFileSync('shots/statement.pdf', await page.pdf({ format: 'A4' }))
  await page.emulateMedia({ media: 'screen' })
  await page.goto('/index.html' + (await page.evaluate(() => (window as any).trial.statementLink())))
  await page.reload()
  await expect(page.getByText('Your statement')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Devon Clarke' }).first()).toBeVisible()
  await shot(page, '18-link', true)
})

test('reduced motion leaves nothing moving or hidden', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sample Partner' })).toBeVisible()
  await tab(page, 'Calendar')
  await page.waitForTimeout(100)
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
  expect(running).toBe(0)
})

test('the other sheets open', async ({ page }) => {
  if (wide(page)) await tab(page, 'Draws')
  for (const [button, title] of [['Count', 'Count the cash'], ['History', 'History'], ['Export', 'Export'], ['Settings', 'Settings']] as const) {
    await page.getByRole('button', { name: button, exact: true }).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await shot(page, `19-${button.toLowerCase()}`)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    void title
  }
  await page.getByRole('button', { name: /^Account/ }).click()
  await shot(page, '19-account')
})
void PID

test('two months in one payment settles the next month', async ({ page }) => {
  await tab(page, 'Calendar')
  await page.getByRole('button', { name: /^SB Simone Bailey|^Simone Bailey J/ }).first().click()
  const dialog = page.getByRole('dialog')
  await page.waitForTimeout(900)
  await dialog.getByRole('spinbutton').fill('20000')
  await expect(dialog.getByText('The extra goes to the other months, oldest first.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Record payment' }).click()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Month after' }).click()
  await expect(page.getByText('with another month')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Simone Bailey: paid. See details' })).toBeVisible()
  await shot(page, '20-two-months')
  await page.getByRole('button', { name: 'Simone Bailey: paid. See details' }).click()
  await expect(page.getByRole('dialog').getByText('Paid with another month')).toBeVisible()
  await shot(page, '21-two-months-sheet')
})
