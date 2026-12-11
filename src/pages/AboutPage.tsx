
import { ButtonLink } from '../components/ui/ButtonLink'
import { Container } from '../components/ui/Container'
import { BRAND } from '../config/brand'
import { isSupabaseConfigured, supabaseConfigError } from '../lib/supabase'

export function AboutPage() {
  return (
    <section className="min-h-screen bg-gradient-to-b from-cream/60 via-ivory to-pure-white py-16 sm:py-24">
      <Container className="max-w-5xl">
        <div className="rounded-[2rem] border border-rose-gold/20 bg-pure-white p-7 shadow-beauty sm:p-12">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-rose-gold-deep">
              Get to Know Us
            </p>

            <h1 className="font-display text-4xl font-semibold text-dark-brown sm:text-6xl">
              About {BRAND.name}
            </h1>

            <p className="font-display text-2xl italic text-rose-gold-deep sm:text-3xl">
              {BRAND.tagline}
            </p>

            <div className="mx-auto h-px w-20 bg-rose-gold/50" />

            <p className="text-base leading-8 text-warm-brown sm:text-lg">
              {BRAND.description}
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <article className="rounded-3xl border border-rose-gold/20 bg-cream/40 p-7">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-blush-pink text-rose-gold-deep">
                <span className="text-xl">✦</span>
              </div>

              <h2 className="font-display text-2xl font-semibold text-dark-brown">
                Our Design Philosophy
              </h2>

              <p className="mt-3 text-sm leading-7 text-warm-brown">
                GLOWELLE embraces a soft and elegant visual identity through
                blush pink, ivory, warm cream, crisp white, and rose gold
                accents. Every page is designed to provide a welcoming,
                organized, and comfortable experience across desktop and
                mobile devices.
              </p>
            </article>

            <article className="rounded-3xl border border-rose-gold/20 bg-cream/40 p-7">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-blush-pink text-rose-gold-deep">
                <span className="text-xl">♡</span>
              </div>

              <h2 className="font-display text-2xl font-semibold text-dark-brown">
                System Configuration
              </h2>

              <p className="mt-3 text-sm leading-7 text-warm-brown">
                GLOWELLE uses Supabase for its backend configuration and
                database connection.
              </p>

              <div className="mt-5 rounded-2xl border border-rose-gold/20 bg-pure-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-warm-brown">
                  Supabase Connection
                </p>

                <p className="mt-2 text-sm font-semibold text-dark-brown">
                  {isSupabaseConfigured
                    ? 'Configured via environment variables'
                    : supabaseConfigError}
                </p>

                <span className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-warm-brown">
                  <span
                    className={`h-2 w-2 rounded-full ${isSupabaseConfigured ? 'bg-green-600' : 'bg-rose-gold'
                      }`}
                  />
                  {isSupabaseConfigured ? 'Configuration ready' : 'Needs configuration'}
                </span>
              </div>
            </article>
          </div>

          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <ButtonLink to="/" variant="outline">
              Back to Home
            </ButtonLink>

            <ButtonLink to="/services" variant="primary">
              Explore Our Services
            </ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  )
}
