
import { Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BRAND } from '../../config/brand'

interface BrandMarkProps {
  inverted?: boolean
}

export function BrandMark({ inverted = false }: BrandMarkProps) {
  const titleColor = inverted ? 'text-ivory' : 'text-dark-brown'
  const subtitleColor = inverted ? 'text-blush' : 'text-rose-gold-deep'
  const ringBorder = inverted ? 'border-blush/60' : 'border-rose-gold/60'
  const emblemBackground = inverted ? 'bg-ivory/10' : 'bg-blush-soft'

  return (
    <Link
      to="/"
      aria-label={`${BRAND.shortName} - Home`}
      className="group inline-flex items-center gap-3.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-gold"
    >
      <span
        aria-hidden="true"
        className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border ${ringBorder} ${emblemBackground} transition-all duration-300 group-hover:scale-105 group-hover:rotate-6`}
      >
        <span className="font-display text-2xl font-semibold text-rose-gold">
          G
        </span>
        <Sparkles className="absolute -right-1 -top-1 h-4 w-4 text-rose-gold" />
      </span>

      <span className="flex flex-col">
        <span
          className={`font-display text-xl font-semibold leading-tight tracking-[0.16em] sm:text-2xl ${titleColor}`}
        >
          {BRAND.shortName}
        </span>

        <span
          className={`mt-1 text-[9px] font-semibold uppercase tracking-[0.25em] ${subtitleColor}`}
        >
          {BRAND.subtitle}
        </span>
      </span>
    </Link>
  )
}
