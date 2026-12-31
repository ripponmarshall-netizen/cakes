import { test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
test('before', async ({ page }) => {
  await page.goto('/index.html')
  await page.addStyleTag({ content: '#trial-bar{display:none!important}' })
  await page.waitForTimeout(1500)
  const s = (n: string) => page.screenshot({ path: `shots/before-${n}.jpg`, type: 'jpeg', quality: 80, scale: process.env.CI ? 'device' : 'css' })
  await s('today')
  for (const t of ['Payments', 'Draws', 'Members']) {
    await page.getByRole('tab', { name: t }).click()
    await page.waitForTimeout(900)
    await s(t.toLowerCase())
  }
  await page.goto('/index.html#/')
  await page.waitForTimeout(1500)
  await s('home')
})
