
import { ArrowLeft, Search, Sparkles } from 'lucide-react'
import { ButtonLink } from '../components/ui/ButtonLink'
import { Container } from '../components/ui/Container'

export function NotFoundPage() {
  return (
    <section className="relative flex min-h-[75vh] items-center overflow-hidden bg-gradient-to-br from-[#f8e7e4] via-ivory to-[#f3e8df] py-24 sm:py-32">
      <div
        aria-hidden="true"
        className="absolute -right-24 -top-20 h-80 w-80 rounded-full bg-blush/30 blur-3xl"
      />

      <div
        aria-hidden="true"
        className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-rose-gold/10 blur-3xl"
      />

      <Container className="relative max-w-2xl text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-rose-gold/30 bg-white/80 shadow-lg shadow-rose-gold/10">
          <Search className="h-9 w-9 text-rose-gold-deep" />
        </div>

        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.3em] text-rose-gold-deep">
          Error 404
        </p>

        <h1 className="mt-4 font-display text-4xl font-semibold text-dark-brown sm:text-6xl">
          Page Not Found
        </h1>

        <p className="mx-auto mt-5 max-w-lg text-sm leading-8 text-warm-brown sm:text-base">
          Oops! The page you're looking for may have been moved, deleted, or
          doesn't exist. Let's get you back to exploring GLOWELLE BEAUTY &amp;
          CARE.
        </p>

        <div className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <ButtonLink to="/" variant="primary">
            <span className="inline-flex items-center gap-2">
              <ArrowLeft className="h-4 w-4" />
              Return Home
            </span>
          </ButtonLink>
        </div>

        <div className="mt-12 flex items-center justify-center gap-2 text-xs text-warm-brown">
          <Sparkles className="h-4 w-4 text-rose-gold" />
          <span>Your beauty journey is just one click away.</span>
        </div>
      </Container>
    </section>
  )
}
