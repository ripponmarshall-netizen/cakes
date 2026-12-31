import { defineConfig } from '@playwright/test'
const phone = { viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const before = !!process.env.BEFORE
export default defineConfig({
  testDir: '.',
  testMatch: before ? 'before.spec.ts' : process.env.FRAME ? 'frame.spec.ts' : 'check.spec.ts',
  timeout: 45000,
  expect: { timeout: 6000 },
  reporter: 'list',
  workers: 2,
  fullyParallel: true,
  use: { baseURL: `http://127.0.0.1:${before ? 4174 : 4173}`, timezoneId: 'America/Jamaica', locale: 'en-US' },
  projects: before
    ? [{ name: 'iphone', use: { browserName: 'webkit', ...phone } }]
    : [
        { name: 'iphone', use: { browserName: 'webkit', ...phone } },
        { name: 'chrome', use: { browserName: 'chromium', ...phone } },
        { name: 'small', use: { browserName: 'webkit', ...phone, viewport: { width: 320, height: 640 } } },
        { name: 'ipad', use: { browserName: 'webkit', viewport: { width: 1180, height: 820 }, hasTouch: true } },
        { name: 'ipad-tall', use: { browserName: 'webkit', viewport: { width: 820, height: 1180 }, hasTouch: true } },
      ],
})
