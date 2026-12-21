/** A colour defined as a CSS variable of RGB channels, so opacity modifiers work. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`
const scale = (name, steps) => Object.fromEntries(steps.map((s) => [s, v(`${name}-${s}`)]))

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // hover: styles only on devices that really hover. On iPhone a tap leaves
  // :hover stuck on what was tapped (a button stays in its hover colour until
  // you tap something else); presses are shown by .tap:active instead.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    // What each colour means is written up at the top of src/index.css. These
    // replace Tailwind's palette, so a colour outside the system won't compile.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#ffffff',
      black: '#000000',
      canvas: v('canvas'),
      surface: v('surface'),
      knob: v('knob'),
      cover: v('cover'),
      primary: { DEFAULT: v('primary'), hover: v('primary-hover'), ink: v('primary-ink') },
      line: { DEFAULT: v('line'), soft: v('line-soft') },
      ink: scale('ink', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
      brand: scale('brand', [50, 100, 600, 700]),
      accent: { ...scale('accent', [50, 500, 600, 700]), ink: v('accent-ink') },
      rose: scale('rose', [50, 500, 600, 700]),
    },
    borderRadius: {
      none: '0',
      sm: '4px',
      DEFAULT: '6px',
      lg: '8px',
      xl: '10px',
      '2xl': '16px',
      '3xl': '20px',
      full: '9999px',
    },
    extend: {
      fontFamily: {
        // Ships with the app (src/main.tsx), so it's the same on every phone and offline.
        sans: ['"Archivo Variable"', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', '"SF Mono"', 'Menlo', 'monospace'],
      },
      boxShadow: {
        sheet: 'var(--shadow-sheet)',
        pop: 'var(--shadow-pop)',
        thumb: 'var(--shadow-thumb)',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      // Motion explains where something came from, then gets out of the way.
      // Entrances use fill-mode backwards, so nothing is left transformed.
      keyframes: {
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        'sheet-out': { from: { transform: 'none' }, to: { transform: 'translateY(100%)' } },
        'dialog-in': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        'toast-in': { from: { opacity: '0', transform: 'translateY(-12px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: {
        fade: 'fade 0.2s ease-out backwards',
        'fade-out': 'fade-out 0.2s ease-in both',
        'sheet-in': 'sheet-in 0.36s cubic-bezier(0.2, 0.8, 0.2, 1) backwards',
        'sheet-out': 'sheet-out 0.22s ease-in both',
        'dialog-in': 'dialog-in 0.2s ease-out backwards',
        'toast-in': 'toast-in 0.24s cubic-bezier(0.2, 0.8, 0.2, 1) backwards',
      },
    },
  },
  plugins: [],
}
