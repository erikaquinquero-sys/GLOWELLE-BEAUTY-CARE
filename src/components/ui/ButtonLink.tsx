import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

type ButtonVariant = 'primary' | 'secondary' | 'outline'

interface ButtonLinkProps {
  to: string
  children: ReactNode
  variant?: ButtonVariant
  className?: string
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-dark-brown text-ivory hover:bg-warm-brown focus-visible:outline-dark-brown shadow-sm',
  secondary:
    'bg-blush-soft text-dark-brown border border-blush hover:bg-blush/60 focus-visible:outline-rose-gold',
  outline:
    'border border-rose-gold/50 bg-pure-white/80 text-dark-brown hover:border-rose-gold hover:bg-cream focus-visible:outline-rose-gold',
}

export function ButtonLink({
  to,
  children,
  variant = 'primary',
  className = '',
}: ButtonLinkProps) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium tracking-wide transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </Link>
  )
}
