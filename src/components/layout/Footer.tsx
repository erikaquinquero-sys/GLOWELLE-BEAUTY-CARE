import { Link } from 'react-router-dom'
import { BRAND } from '../../config/brand'
import { PRIMARY_NAV_ITEMS } from '../../config/navigation'
import { Container } from '../ui/Container'
import { BrandMark } from './BrandMark'

const CURRENT_YEAR = new Date().getFullYear()

export function Footer() {
  return (
    <footer className="border-t border-rose-gold/20 bg-dark-brown text-ivory">
      <Container className="py-12">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3">
            <BrandMark inverted />
            <p className="max-w-md text-sm leading-relaxed text-cream/80">
              {BRAND.tagline}
            </p>
          </div>

          <nav aria-label="Footer Navigation" className="flex flex-wrap gap-6">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="text-sm text-cream/85 transition-colors hover:text-blush"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-ivory/15 pt-6 text-xs text-cream/65 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {CURRENT_YEAR} {BRAND.name}. All rights reserved.
          </p>
          <p className="tracking-wide text-blush/85">{BRAND.tagline}</p>
        </div>
      </Container>
    </footer>
  )
}
