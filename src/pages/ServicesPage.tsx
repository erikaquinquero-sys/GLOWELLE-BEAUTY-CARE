
import { ArrowRight, Flower2, Heart, Sparkles, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Container } from '../components/ui/Container'

const SERVICE_FOUNDATIONS = [
  {
    icon: Sparkles,
    category: 'Facial & Skin Care',
    summary:
      'Discover a dedicated space for curated skincare treatments and personalized skin-care experiences.',
    number: '01',
  },
  {
    icon: Flower2,
    category: 'Beauty Rituals',
    summary:
      'Explore the foundation for signature beauty care sessions and tailored beauty consultations.',
    number: '02',
  },
  {
    icon: Sun,
    category: 'Wellness & Aftercare',
    summary:
      'Find a calm space for future wellness services, beauty recommendations, and aftercare guides.',
    number: '03',
  },
] as const

export function ServicesPage() {
  return (
    <section className="min-h-screen bg-gradient-to-b from-cream/60 via-ivory to-pure-white py-16 sm:py-24">
      <Container>
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-rose-gold/30 bg-white/70 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-rose-gold-deep">
            <Sparkles className="h-3.5 w-3.5" />
            The GLOWELLE Experience
          </span>

          <h1 className="mt-6 font-display text-4xl font-semibold text-dark-brown sm:text-6xl">
            Care &amp; Beauty Experiences
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-8 text-warm-brown sm:text-base">
            Explore the service categories being prepared for GLOWELLE BEAUTY
            &amp; CARE. This page provides the foundation for our upcoming
            service catalog and beauty experiences.
          </p>

          <div className="mx-auto mt-7 h-px w-20 bg-rose-gold/50" />
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {SERVICE_FOUNDATIONS.map((item) => {
            const Icon = item.icon

            return (
              <article
                key={item.category}
                className="group flex flex-col justify-between rounded-3xl border border-rose-gold/20 bg-pure-white p-8 shadow-sm transition-all duration-300 hover:-translate-y-2 hover:border-rose-gold/40 hover:shadow-xl hover:shadow-rose-gold/10"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-4xl italic text-rose-gold/40">
                      {item.number}
                    </span>

                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blush-soft text-rose-gold-deep transition-transform group-hover:scale-110">
                      <Icon className="h-6 w-6" />
                    </div>
                  </div>

                  <h2 className="mt-8 font-display text-2xl font-semibold text-dark-brown">
                    {item.category}
                  </h2>

                  <p className="mt-4 text-sm leading-7 text-warm-brown">
                    {item.summary}
                  </p>
                </div>

                <div className="mt-8 border-t border-rose-gold/15 pt-5">
                  <span className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-rose-gold-deep">
                    <span className="h-2 w-2 rounded-full bg-rose-gold" />
                    Catalog Pending Setup
                  </span>
                </div>
              </article>
            )
          })}
        </div>

        <div className="mt-16 rounded-3xl border border-rose-gold/20 bg-gradient-to-br from-[#f8e7e4] via-[#fffaf6] to-[#f3e8df] px-6 py-12 text-center sm:px-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-gold/30 bg-white/80">
            <Heart className="h-6 w-6 text-rose-gold-deep" />
          </div>

          <h2 className="mt-5 font-display text-3xl font-semibold text-dark-brown">
            Your Beauty Journey Starts Here
          </h2>

          <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-warm-brown">
            Have questions or want to learn more about GLOWELLE? Visit our
            contact page to find out more.
          </p>

          <Link
            to="/contact"
            className="mt-7 inline-flex items-center gap-3 rounded-full bg-rose-gold px-7 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-white shadow-lg shadow-rose-gold/20 transition-all hover:-translate-y-1 hover:bg-rose-gold-deep"
          >
            Get in Touch
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Container>
    </section>
  )
}
