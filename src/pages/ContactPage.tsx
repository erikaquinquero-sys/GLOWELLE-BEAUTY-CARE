
import { Mail, MapPin, MessageCircle } from 'lucide-react'
import { Container } from '../components/ui/Container'
import { BRAND } from '../config/brand'

export function ContactPage() {
  return (
    <section className="min-h-screen bg-gradient-to-b from-cream/60 to-ivory py-16 sm:py-24">
      <Container className="max-w-5xl">
        <div className="mb-12 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-rose-gold-deep">
            We'd Love to Hear From You
          </p>

          <h1 className="mt-4 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
            Let's Start a Conversation
          </h1>

          <p className="mt-5 text-sm leading-7 text-warm-brown sm:text-base">
            Have questions about {BRAND.name}? This page provides a contact
            layout where customers can find inquiry information and prepare
            their messages.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-3xl border border-rose-gold/20 bg-pure-white p-7 shadow-beauty">
              <h2 className="font-display text-2xl font-semibold text-dark-brown">
                Contact Information
              </h2>

              <p className="mt-2 text-sm leading-6 text-warm-brown">
                Our contact channels and location details can be added once
                they are finalized.
              </p>

              <div className="mt-7 space-y-4">
                <div className="flex items-start gap-4 rounded-2xl bg-cream/60 p-4">
                  <div className="rounded-xl bg-blush-pink p-3">
                    <Mail className="h-5 w-5 text-rose-gold-deep" />
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-dark-brown">
                      Email Inquiries
                    </p>
                    <p className="mt-1 text-sm text-warm-brown">
                      Contact channels to be configured
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 rounded-2xl bg-cream/60 p-4">
                  <div className="rounded-xl bg-blush-pink p-3">
                    <MapPin className="h-5 w-5 text-rose-gold-deep" />
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-dark-brown">
                      Location
                    </p>
                    <p className="mt-1 text-sm text-warm-brown">
                      Location details to be added
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 rounded-2xl bg-cream/60 p-4">
                  <div className="rounded-xl bg-blush-pink p-3">
                    <MessageCircle className="h-5 w-5 text-rose-gold-deep" />
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-dark-brown">
                      Customer Support
                    </p>
                    <p className="mt-1 text-sm text-warm-brown">
                      Support channel to be configured
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-rose-gold/20 bg-pure-white p-6 shadow-beauty sm:p-9">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                Send Us a Message
              </p>

              <h2 className="mt-3 font-display text-3xl font-semibold text-dark-brown">
                Contact Form
              </h2>

              <p className="mt-3 text-sm leading-6 text-warm-brown">
                Complete form submission will be available once the inquiry
                backend or email service is configured.
              </p>

              <form
                className="mt-8 space-y-5"
                onSubmit={(event) => event.preventDefault()}
              >
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-dark-brown"
                  >
                    Full Name
                  </label>

                  <input
                    id="contact-name"
                    type="text"
                    placeholder="Enter your full name"
                    disabled
                    className="mt-2 w-full rounded-xl border border-rose-gold/25 bg-ivory px-4 py-3 text-sm text-dark-brown placeholder:text-warm-brown/50 disabled:cursor-not-allowed disabled:opacity-70"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-dark-brown"
                  >
                    Email Address
                  </label>

                  <input
                    id="contact-email"
                    type="email"
                    placeholder="Enter your email address"
                    disabled
                    className="mt-2 w-full rounded-xl border border-rose-gold/25 bg-ivory px-4 py-3 text-sm text-dark-brown placeholder:text-warm-brown/50 disabled:cursor-not-allowed disabled:opacity-70"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-semibold uppercase tracking-wider text-dark-brown"
                  >
                    Your Message
                  </label>

                  <textarea
                    id="contact-message"
                    rows={5}
                    placeholder="Write your message here..."
                    disabled
                    className="mt-2 w-full resize-none rounded-xl border border-rose-gold/25 bg-ivory px-4 py-3 text-sm text-dark-brown placeholder:text-warm-brown/50 disabled:cursor-not-allowed disabled:opacity-70"
                  />
                </div>

                <button
                  type="submit"
                  disabled
                  className="w-full rounded-full bg-dark-brown/45 px-6 py-3.5 text-sm font-semibold text-ivory disabled:cursor-not-allowed"
                >
                  Submit Inquiry (Coming Soon)
                </button>
              </form>
            </div>
          </div>
        </div>
      </Container>
    </section>
  )
}
