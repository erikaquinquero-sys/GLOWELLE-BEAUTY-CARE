
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Heart,
  Leaf,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Container } from '../components/ui/Container'
import { BRAND } from '../config/brand'
import { getSupabaseClient } from '../lib/supabase'

type FeaturedProduct = {
  id: string
  name: string
  slug: string
  short_description: string | null
  imageUrl: string | null
}

const PILLARS = [
  {
    icon: Sparkles,
    title: 'Celebrate Your Glow',
    description:
      'Discover beauty essentials that complement your personal style and everyday routine.',
  },
  {
    icon: Heart,
    title: 'Beauty With Care',
    description:
      'Find thoughtful beauty and personal-care selections for the moments that matter.',
  },
  {
    icon: ShieldCheck,
    title: 'Confidence in Every Choice',
    description:
      'Enjoy a shopping experience designed around your comfort, convenience, and confidence.',
  },
]

const CATEGORIES = [
  {
    name: 'Face Make-up',
    description: 'Create your everyday beauty look.',
    number: '01',
  },
  {
    name: 'Lip Make-up',
    description: 'Find shades that express you.',
    number: '02',
  },
  {
    name: 'Make-up Essentials',
    description: 'Discover tools for your beauty routine.',
    number: '03',
  },
  {
    name: 'Hair & Body Care',
    description: 'Make self-care part of every day.',
    number: '04',
  },
]

export function HomePage() {
  const [featuredProducts, setFeaturedProducts] = useState<FeaturedProduct[]>([])
  const [productsLoading, setProductsLoading] = useState(true)

  useEffect(() => {
    let isMounted = true

    async function loadFeaturedProducts() {
      try {
        const supabase = getSupabaseClient()

        const { data: products, error } = await supabase
          .from('products')
          .select('id, name, slug, short_description')
          .eq('is_active', true)
          .eq('is_featured', true)
          .order('created_at', { ascending: false })
          .limit(4)

        if (error) throw error

        const productList = products ?? []

        if (productList.length === 0) {
          if (isMounted) setFeaturedProducts([])
          return
        }

        const productIds = productList.map((product) => product.id)

        const { data: productImages } = await supabase
          .from('product_images')
          .select(
            'product_id, storage_bucket, storage_path, is_primary, sort_order',
          )
          .in('product_id', productIds)
          .order('sort_order', { ascending: true })

        const productsWithImages = productList.map((product) => {
          const productImage =
            (productImages ?? []).find(
              (image) => image.product_id === product.id && image.is_primary,
            ) ??
            (productImages ?? []).find(
              (image) => image.product_id === product.id,
            )

          const imageUrl = productImage
            ? supabase.storage
              .from(productImage.storage_bucket)
              .getPublicUrl(productImage.storage_path).data.publicUrl
            : null

          return {
            ...product,
            imageUrl,
          }
        })

        if (isMounted) setFeaturedProducts(productsWithImages)
      } catch {
        if (isMounted) setFeaturedProducts([])
      } finally {
        if (isMounted) setProductsLoading(false)
      }
    }

    void loadFeaturedProducts()

    return () => {
      isMounted = false
    }
  }, [])

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#f8e7e4] via-[#fcfaf5] to-[#f3e8df]">
        <div
          aria-hidden="true"
          className="absolute -right-32 top-0 -z-10 h-[30rem] w-[30rem] rounded-full bg-blush/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-40 left-0 -z-10 h-96 w-96 rounded-full bg-rose-gold/10 blur-3xl"
        />

        <Container className="grid min-h-[590px] items-center gap-12 py-16 sm:py-20 lg:grid-cols-2 lg:py-24">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-gold/30 bg-white/70 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-rose-gold-deep shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Welcome to {BRAND.name}
            </div>

            <h1 className="mt-7 font-display text-5xl font-semibold leading-[1.08] text-dark-brown sm:text-6xl lg:text-7xl">
              Beauty that feels like
              <span className="block italic text-rose-gold-deep">you.</span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-8 text-warm-brown sm:text-lg">
              {BRAND.description}
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                to="/shop"
                className="inline-flex items-center gap-3 rounded-full bg-rose-gold px-7 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-white shadow-lg shadow-rose-gold/20 transition-all hover:-translate-y-1 hover:bg-rose-gold-deep"
              >
                Shop Collection
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to="/about"
                className="inline-flex items-center gap-2 rounded-full border border-rose-gold/50 bg-white/60 px-7 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-dark-brown transition-colors hover:bg-white"
              >
                Discover GLOWELLE
              </Link>
            </div>

            <div className="mt-12 flex items-center gap-4 border-t border-rose-gold/20 pt-6">
              <div className="flex -space-x-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-ivory bg-blush-soft">
                  <Heart className="h-4 w-4 text-rose-gold-deep" />
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-ivory bg-cream">
                  <Sparkles className="h-4 w-4 text-rose-gold-deep" />
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-ivory bg-white">
                  <Leaf className="h-4 w-4 text-rose-gold-deep" />
                </span>
              </div>
              <p className="font-display text-lg italic text-warm-brown">
                {BRAND.tagline}
              </p>
            </div>
          </div>

          {/* Brand Feature */}
          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-4 rounded-t-[12rem] rounded-b-[3rem] border border-rose-gold/30" />

            <div className="relative overflow-hidden rounded-t-[11rem] rounded-b-[2.5rem] border-[7px] border-white/80 bg-gradient-to-b from-[#f1d7d1] via-[#f8e9e3] to-[#e8c9bd] p-8 shadow-2xl shadow-rose-gold/15 sm:p-10">
              <div className="flex aspect-[4/5] flex-col items-center justify-between rounded-t-[9rem] rounded-b-[2rem] border border-white/70 bg-gradient-to-br from-[#fffaf5]/90 via-[#f7e5df]/80 to-[#e8c8bd]/80 px-5 py-10 text-center">
                <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-rose-gold-deep">
                  A little beauty, a lot of confidence
                </span>

                <div>
                  <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-rose-gold/40 bg-white/70 shadow-lg shadow-rose-gold/10">
                    <span className="font-display text-6xl italic text-rose-gold">
                      G
                    </span>
                  </div>

                  <h2 className="mt-7 font-display text-4xl font-semibold tracking-[0.12em] text-dark-brown">
                    {BRAND.shortName}
                  </h2>

                  <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
                    {BRAND.subtitle}
                  </p>
                </div>

                <p className="max-w-[15rem] font-display text-xl italic leading-relaxed text-dark-brown">
                  Your beauty ritual starts here.
                </p>
              </div>
            </div>

            <div className="absolute -bottom-5 -left-7 hidden rounded-2xl border border-rose-gold/20 bg-white/90 px-5 py-4 shadow-xl sm:block">
              <div className="flex items-center gap-3">
                <Sparkles className="h-5 w-5 text-rose-gold" />
                <div>
                  <p className="font-display text-lg font-semibold text-dark-brown">
                    Feel beautiful
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.16em] text-warm-brown">
                    Every single day
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Brand Highlights */}
      <section className="border-y border-rose-gold/15 bg-white py-5">
        <Container className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-center">
          <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
            <Sparkles className="h-4 w-4 text-rose-gold" />
            Beauty Essentials
          </span>
          <span className="hidden h-4 w-px bg-rose-gold/30 sm:block" />
          <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
            <Heart className="h-4 w-4 text-rose-gold" />
            Everyday Self-care
          </span>
          <span className="hidden h-4 w-px bg-rose-gold/30 sm:block" />
          <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
            <Leaf className="h-4 w-4 text-rose-gold" />
            Your Beauty Journey
          </span>
        </Container>
      </section>

      {/* Categories */}
      <section className="bg-ivory py-20 sm:py-24">
        <Container>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
                A little something for you
              </p>
              <h2 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                Shop by Category
              </h2>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-rose-gold-deep transition-colors hover:text-dark-brown"
            >
              Explore the shop
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((category) => (
              <Link
                key={category.number}
                to="/shop"
                className="group relative overflow-hidden rounded-3xl border border-rose-gold/20 bg-gradient-to-br from-white via-[#fff8f5] to-[#f4e5df] p-7 transition-all duration-300 hover:-translate-y-1 hover:border-rose-gold/50 hover:shadow-xl hover:shadow-rose-gold/10"
              >
                <span className="font-display text-5xl italic text-rose-gold/40">
                  {category.number}
                </span>
                <div className="mt-10 flex items-end justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-dark-brown">
                      {category.name}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-warm-brown">
                      {category.description}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-gold/30 bg-white text-rose-gold transition-all group-hover:bg-rose-gold group-hover:text-white">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* Featured Products */}
      <section className="bg-[#f5e9e3] py-20 sm:py-24">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
              Selected for your glow
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
              Featured Favorites
            </h2>
            <p className="mt-4 text-sm leading-7 text-warm-brown">
              Explore the products currently highlighted in our collection.
            </p>
          </div>

          {productsLoading ? (
            <p className="mt-10 text-center text-sm text-warm-brown">
              Loading featured products...
            </p>
          ) : featuredProducts.length > 0 ? (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {featuredProducts.map((product) => (
                <article
                  key={product.id}
                  className="group overflow-hidden rounded-3xl border border-rose-gold/15 bg-white p-3 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-rose-gold/10"
                >
                  <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-blush-soft to-cream">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <Sparkles className="h-12 w-12 text-rose-gold/60" />
                    )}
                  </div>

                  <div className="px-2 pb-2 pt-4">
                    <h3 className="font-display text-xl font-semibold text-dark-brown">
                      {product.name}
                    </h3>
                    <p className="mt-2 min-h-10 text-xs leading-relaxed text-warm-brown">
                      {product.short_description ||
                        'Discover this featured beauty essential.'}
                    </p>
                    <Link
                      to="/shop"
                      className="mt-4 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-rose-gold-deep hover:text-dark-brown"
                    >
                      View in shop
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="mx-auto mt-10 max-w-xl rounded-3xl border border-rose-gold/20 bg-white/70 px-6 py-10 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-rose-gold" />
              <p className="mt-4 font-display text-2xl font-semibold text-dark-brown">
                Something lovely is coming.
              </p>
              <p className="mt-2 text-sm text-warm-brown">
                Our featured collection will appear here when products are
                marked as featured.
              </p>
              <Link
                to="/shop"
                className="mt-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-rose-gold-deep hover:text-dark-brown"
              >
                Visit the shop
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}

          <div className="mt-10 text-center">
            <Link
              to="/shop"
              className="inline-flex items-center gap-3 rounded-full border border-rose-gold bg-white px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-rose-gold-deep transition-colors hover:bg-rose-gold hover:text-white"
            >
              <ShoppingBag className="h-4 w-4" />
              Browse All Products
            </Link>
          </div>
        </Container>
      </section>

      {/* Brand Promise */}
      <section className="bg-ivory py-20 sm:py-24">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
              The GLOWELLE promise
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
              Your Glow. Your Beauty. Your Confidence.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon

              return (
                <article
                  key={pillar.title}
                  className="rounded-3xl border border-rose-gold/20 bg-white p-8 text-center shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-rose-gold/10"
                >
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-gold/30 bg-blush-soft text-rose-gold-deep">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-6 font-display text-2xl font-semibold text-dark-brown">
                    {pillar.title}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-warm-brown">
                    {pillar.description}
                  </p>
                </article>
              )
            })}
          </div>
        </Container>
      </section>

      {/* Closing Banner */}
      <section className="relative overflow-hidden bg-dark-brown py-16 sm:py-20">
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-32 h-80 w-80 rounded-full bg-rose-gold/20 blur-3xl"
        />
        <Container className="relative text-center">
          <Sparkles className="mx-auto h-7 w-7 text-blush" />
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.25em] text-blush">
            Your next beauty favorite awaits
          </p>
          <h2 className="mx-auto mt-4 max-w-2xl font-display text-4xl font-semibold leading-tight text-ivory sm:text-5xl">
            Make a little time for yourself.
          </h2>
          <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-cream/75">
            Explore the GLOWELLE collection and find something that makes you
            feel wonderful.
          </p>
          <Link
            to="/shop"
            className="mt-8 inline-flex items-center gap-3 rounded-full bg-blush px-8 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-dark-brown transition-all hover:-translate-y-1 hover:bg-ivory"
          >
            Start Shopping
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Container>
      </section>
    </>
  )
}
