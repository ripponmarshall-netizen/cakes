import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'accent'
type Size = 'sm' | 'md'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  children: ReactNode
}

// One primary per view. Gold is kept for the moment money leaves the pot.
const variants: Record<Variant, string> = {
  primary: 'btn-primary shadow-tile bg-primary text-primary-ink hover:bg-primary-hover',
  secondary: 'btn-secondary shadow-tile bg-raised text-ink-900 hover:bg-raised/80',
  ghost: 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
  destructive: 'shadow-tile bg-rose-600 text-canvas hover:bg-rose-700',
  accent: 'shadow-tile bg-accent-500 text-accent-ink hover:bg-accent-600',
}

const sizes: Record<Size, string> = {
  sm: 'h-10 px-4 text-[14px] rounded-xl',
  md: 'h-[3.25rem] px-5 text-[15px] rounded-[18px]',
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
      className={`tap inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-ink-500 hover:bg-ink-50 hover:text-ink-900 disabled:pointer-events-none disabled:opacity-30 ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
