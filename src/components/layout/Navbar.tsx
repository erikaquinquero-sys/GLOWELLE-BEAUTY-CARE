
import { Menu, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { PRIMARY_NAV_ITEMS } from '../../config/navigation'
import { Container } from '../ui/Container'
import { BrandMark } from './BrandMark'

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const linkClassName = ({ isActive }: { isActive: boolean }) =>
    `relative py-2 text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors duration-200 ${isActive
      ? 'text-rose-gold-deep after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-rose-gold'
      : 'text-warm-brown hover:text-rose-gold-deep'
    }`

  return (
    <header className="sticky top-0 z-40 border-b border-rose-gold/20 bg-ivory/95 shadow-[0_4px_24px_rgba(120,75,65,0.06)] backdrop-blur-xl">
      <div className="border-b border-rose-gold/15 bg-blush-soft/60">
        <Container className="flex min-h-8 items-center justify-center gap-2 py-1">
          <Sparkles className="h-3 w-3 text-rose-gold" />
          <p className="text-center text-[9px] font-semibold uppercase tracking-[0.22em] text-warm-brown sm:text-[10px]">
            Your Glow, Your Beauty, Your Confidence
          </p>
          <Sparkles className="h-3 w-3 text-rose-gold" />
        </Container>
      </div>

      <Container className="flex h-[76px] items-center justify-between gap-5">
        <BrandMark />

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-7 lg:flex"
        >
          {PRIMARY_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={linkClassName}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:block">
          <NavLink
            to="/contact"
            className="inline-flex items-center justify-center rounded-full border border-rose-gold bg-rose-gold px-6 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-gold-deep hover:bg-rose-gold-deep"
          >
            Connect With Us
          </NavLink>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label={
            mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'
          }
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-rose-gold/30 bg-pure-white text-dark-brown shadow-sm transition-colors hover:bg-blush-soft lg:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </Container>

      {mobileMenuOpen && (
        <div className="border-t border-rose-gold/20 bg-ivory shadow-lg lg:hidden">
          <Container className="flex flex-col gap-2 py-5">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em] transition-colors ${isActive
                    ? 'bg-blush-soft text-rose-gold-deep'
                    : 'text-warm-brown hover:bg-cream hover:text-dark-brown'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            <NavLink
              to="/contact"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-2 inline-flex items-center justify-center rounded-full bg-rose-gold px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-rose-gold-deep"
            >
              Connect With Us
            </NavLink>
          </Container>
        </div>
      )}
    </header>
  )
}
