import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'accent'
type Size = 'sm' | 'md'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  children: ReactNode
}

// One black pill per view; everything beside it is grey. `accent` is money leaving the pot.
const variants: Record<Variant, string> = {
  primary: 'btn-primary bg-primary text-primary-ink hover:bg-primary-hover',
  secondary: 'btn-secondary bg-ink-900/[0.07] text-ink-900 hover:bg-ink-900/[0.11]',
  ghost: 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
  destructive: 'bg-rose-600 text-canvas hover:bg-rose-700',
  accent: 'bg-primary text-primary-ink hover:bg-primary-hover',
}

const sizes: Record<Size, string> = {
  sm: 'h-10 px-4 text-[14px] rounded-full',
  md: 'h-[3.25rem] px-5 text-[16px] rounded-full',
}

const base = 'btn tap inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-semibold disabled:pointer-events-none disabled:opacity-40'

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', className = '') {
  return `${base} ${variants[variant]} ${sizes[size]} ${className}`
}

export function Button({ variant = 'primary', size = 'md', loading = false, className = '', disabled, children, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  )
}

/** A link styled as a button (WhatsApp, tel:). */
export function LinkButton({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; size?: Size; children: ReactNode }) {
  return (
    <a className={buttonClass(variant, size, className)} {...props}>
      {children}
    </a>
  )
}

/** An icon on its own, with a 44px target around it. */
export function IconButton({ label, className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`tap inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-500 hover:bg-ink-50 hover:text-ink-900 disabled:pointer-events-none disabled:opacity-30 ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
