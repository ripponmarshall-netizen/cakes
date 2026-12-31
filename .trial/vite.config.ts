import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
// APP is the folder holding the app to build: this one, or a copy of main for the "before" pictures.
const app = process.env.APP || fileURLToPath(new URL('..', import.meta.url))
const here = fileURLToPath(new URL('.', import.meta.url))
const swap: Plugin = {
  name: 'trial',
  enforce: 'pre',
  resolveId(id, from) {
    if (from && /(^|\/)supabase$/.test(id) && !from.includes('/.trial/')) return here + 'supabase.ts'
    if (id === '../src/main' && from?.includes('/.trial/')) return app + '/src/main.tsx'
    return null
  },
  transformIndexHtml: { order: 'pre', handler: (h) => h.replace('/src/main.tsx', '/@fs' + here + 'main.tsx').replace('<title>Partner Ledger</title>', '<title>Partner Ledger, new look (trial)</title>\n    <meta name="claude:search" content="A working trial copy of Partner Ledger, an app for running a partner (a rotating savings club), filled with made-up members. Tick payments, record part payments with a slider, pay out draws, and see the cycle calendar, who has paid each month, and the pot over time. Light grey screens, white cards, blue accents and a floating tab bar, like a day planner." />').replace(', viewport-fit=cover', '') },
}
export default defineConfig({
  root: app,
  base: './',
  plugins: [swap, react()],
  build: { outDir: process.env.OUT || here + 'dist', emptyOutDir: true, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } },
  define: { 'import.meta.env.VITE_SIGNUP_INVITE_CODE': '"trial"' },
})
