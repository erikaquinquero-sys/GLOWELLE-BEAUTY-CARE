
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
    ArrowRight,
    Search,
    ShoppingBag,
    SlidersHorizontal,
    Sparkles,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'
import { getSupabaseClient } from '../../lib/supabase'

type Category = {
    id: string
    name: string
}

type Product = {
    id: string
    category_id: string
    brand_id: string | null
    name: string
    slug: string
    short_description: string | null
    description: string | null
    is_active: boolean
    is_featured: boolean
}

type Brand = {
    id: string
    name: string
}

type Variant = {
    id: string
    product_id: string
    sku: string
    variant_name: string
    price: number
    is_default: boolean
    is_active: boolean
}

type ProductImage = {
    id: string
    product_id: string
    variant_id: string | null
    storage_bucket: string
    storage_path: string
    alt_text: string | null
    sort_order: number
    is_primary: boolean
}

type ShopProduct = {
    product: Product
    category: string
    brand: string
    variants: Variant[]
    imageUrl: string | null
}

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

function getStartingPrice(variants: Variant[]) {
    const prices = variants.map((variant) => Number(variant.price))
    return prices.length > 0 ? Math.min(...prices) : 0
}

export function ShopPage() {
    const navigate = useNavigate()

    const [products, setProducts] = useState<ShopProduct[]>([])
    const [categories, setCategories] = useState<Category[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [selectedCategory, setSelectedCategory] = useState('all')
    const [sortBy, setSortBy] = useState('featured')

    const loadShop = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [
                productsResult,
                categoriesResult,
                brandsResult,
                variantsResult,
                imagesResult,
            ] = await Promise.all([
                supabase
                    .from('products')
                    .select(
                        'id, category_id, brand_id, name, slug, short_description, description, is_active, is_featured',
                    )
                    .eq('is_active', true)
                    .order('name'),

                supabase
                    .from('categories')
                    .select('id, name')
                    .eq('is_active', true)
                    .order('sort_order'),

                supabase
                    .from('brands')
                    .select('id, name')
                    .eq('is_active', true),

                supabase
                    .from('product_variants')
                    .select('id, product_id, sku, variant_name, price, is_default, is_active')
                    .eq('is_active', true),

                supabase
                    .from('product_images')
                    .select(
                        'id, product_id, variant_id, storage_bucket, storage_path, alt_text, sort_order, is_primary',
                    )
                    .order('sort_order'),
            ])

            if (productsResult.error) throw productsResult.error
            if (categoriesResult.error) throw categoriesResult.error
            if (brandsResult.error) throw brandsResult.error
            if (variantsResult.error) throw variantsResult.error
            if (imagesResult.error) throw imagesResult.error

            const productRows = (productsResult.data ?? []) as Product[]
            const categoryRows = (categoriesResult.data ?? []) as Category[]
            const brandRows = (brandsResult.data ?? []) as Brand[]
            const variantRows = (variantsResult.data ?? []) as Variant[]
            const imageRows = (imagesResult.data ?? []) as ProductImage[]

            const categoryMap = new Map(
                categoryRows.map((category) => [category.id, category.name]),
            )

            const brandMap = new Map(
                brandRows.map((brand) => [brand.id, brand.name]),
            )

            const groupedProducts: ShopProduct[] = productRows
                .map((product) => {
                    const productVariants = variantRows.filter(
                        (variant) => variant.product_id === product.id,
                    )

                    const productImages = imageRows
                        .filter((image) => image.product_id === product.id)
                        .sort((a, b) => {
                            if (a.is_primary !== b.is_primary) {
                                return a.is_primary ? -1 : 1
                            }

                            return a.sort_order - b.sort_order
                        })

                    const image = productImages[0]
                    let imageUrl: string | null = null

                    if (image) {
                        const { data } = supabase.storage
                            .from(image.storage_bucket)
                            .getPublicUrl(image.storage_path)

                        imageUrl = data.publicUrl
                    }

                    return {
                        product,
                        category: categoryMap.get(product.category_id) ?? 'Uncategorized',
                        brand: product.brand_id
                            ? brandMap.get(product.brand_id) ?? ''
                            : '',
                        variants: productVariants,
                        imageUrl,
                    }
                })
                .filter((item) => item.variants.length > 0)

            setProducts(groupedProducts)
            setCategories(categoryRows)
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load the shop.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadShop()
    }, [loadShop])

    const filteredProducts = useMemo(() => {
        let result = products.filter((item) => {
            const term = search.toLowerCase().trim()

            const matchesSearch =
                item.product.name.toLowerCase().includes(term) ||
                item.brand.toLowerCase().includes(term) ||
                item.category.toLowerCase().includes(term) ||
                item.variants.some(
                    (variant) =>
                        variant.variant_name.toLowerCase().includes(term) ||
                        variant.sku.toLowerCase().includes(term),
                )

            const matchesCategory =
                selectedCategory === 'all' ||
                item.product.category_id === selectedCategory

            return matchesSearch && matchesCategory
        })

        if (sortBy === 'price-low') {
            result = [...result].sort(
                (a, b) =>
                    getStartingPrice(a.variants) - getStartingPrice(b.variants),
            )
        } else if (sortBy === 'price-high') {
            result = [...result].sort(
                (a, b) =>
                    getStartingPrice(b.variants) - getStartingPrice(a.variants),
            )
        } else if (sortBy === 'name') {
            result = [...result].sort((a, b) =>
                a.product.name.localeCompare(b.product.name),
            )
        } else if (sortBy === 'featured') {
            result = [...result].sort(
                (a, b) =>
                    Number(b.product.is_featured) - Number(a.product.is_featured),
            )
        }

        return result
    }, [products, search, selectedCategory, sortBy])

    return (
        <div className="min-h-screen bg-ivory">
            <section className="relative overflow-hidden border-b border-rose-gold/15 bg-gradient-to-br from-[#f7e5e1] via-[#fcfaf5] to-[#f2e5dc]">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-blush/40 blur-3xl"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-rose-gold/10 blur-3xl"
                />

                <Container className="relative py-16 text-center sm:py-20 lg:py-24">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-rose-gold/30 bg-white/70 text-rose-gold-deep shadow-sm">
                        <Sparkles className="h-5 w-5" />
                    </div>

                    <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.3em] text-rose-gold-deep">
                        {BRAND.name}
                    </p>

                    <h1 className="mt-4 font-display text-5xl font-semibold leading-tight text-dark-brown sm:text-6xl lg:text-7xl">
                        Discover Your
                        <span className="block italic text-rose-gold-deep">Glow</span>
                    </h1>

                    <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-warm-brown sm:text-base">
                        Explore beauty and care essentials selected to celebrate your
                        beauty, confidence, and individuality.
                    </p>

                    <div className="mt-8 flex items-center justify-center gap-3 text-xs font-medium uppercase tracking-[0.16em] text-rose-gold-deep">
                        <span className="h-px w-8 bg-rose-gold/50" />
                        Find your beauty favorites
                        <span className="h-px w-8 bg-rose-gold/50" />
                    </div>
                </Container>
            </section>

            <section className="bg-white py-5">
                <Container className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                        Beauty Essentials
                    </span>
                    <span className="hidden h-1 w-1 rounded-full bg-rose-gold sm:block" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                        Everyday Self-care
                    </span>
                    <span className="hidden h-1 w-1 rounded-full bg-rose-gold sm:block" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                        Made for Your Glow
                    </span>
                </Container>
            </section>

            <section className="py-12 sm:py-16">
                <Container>
                    <div className="flex flex-col gap-5 border-b border-rose-gold/20 pb-8 lg:flex-row lg:items-end lg:justify-between">
                        <div>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-rose-gold-deep">
                                The GLOWELLE collection
                            </p>
                            <h2 className="mt-2 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                                Shop All Products
                            </h2>
                            <p className="mt-3 text-sm text-warm-brown">
                                {loading
                                    ? 'Discovering our collection...'
                                    : `${filteredProducts.length} ${filteredProducts.length === 1 ? 'product' : 'products'} available`}
                            </p>
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row">
                            <label className="relative block sm:w-72">
                                <span className="sr-only">Search products</span>
                                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-rose-gold" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="Search products, brands, shades..."
                                    className="w-full rounded-full border border-rose-gold/25 bg-white py-3 pl-11 pr-4 text-sm text-dark-brown outline-none transition focus:border-rose-gold focus:ring-2 focus:ring-rose-gold/10"
                                />
                            </label>

                            <label className="relative block sm:w-52">
                                <span className="sr-only">Sort products</span>
                                <SlidersHorizontal className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-rose-gold" />
                                <select
                                    value={sortBy}
                                    onChange={(event) => setSortBy(event.target.value)}
                                    className="w-full appearance-none rounded-full border border-rose-gold/25 bg-white py-3 pl-11 pr-4 text-sm text-dark-brown outline-none transition focus:border-rose-gold focus:ring-2 focus:ring-rose-gold/10"
                                >
                                    <option value="featured">Featured First</option>
                                    <option value="name">Name A–Z</option>
                                    <option value="price-low">Price: Low to High</option>
                                    <option value="price-high">Price: High to Low</option>
                                </select>
                            </label>
                        </div>
                    </div>

                    <div className="py-7">
                        <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-warm-brown">
                            Explore by category
                        </p>

                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('all')}
                                aria-pressed={selectedCategory === 'all'}
                                className={`rounded-full px-5 py-2.5 text-xs font-semibold transition-all ${selectedCategory === 'all'
                                        ? 'bg-rose-gold text-white shadow-md shadow-rose-gold/20'
                                        : 'border border-rose-gold/25 bg-white text-warm-brown hover:border-rose-gold hover:text-rose-gold-deep'
                                    }`}
                            >
                                All Products
                            </button>

                            {categories.map((category) => (
                                <button
                                    key={category.id}
                                    type="button"
                                    onClick={() => setSelectedCategory(category.id)}
                                    aria-pressed={selectedCategory === category.id}
                                    className={`rounded-full px-5 py-2.5 text-xs font-semibold transition-all ${selectedCategory === category.id
                                            ? 'bg-rose-gold text-white shadow-md shadow-rose-gold/20'
                                            : 'border border-rose-gold/25 bg-white text-warm-brown hover:border-rose-gold hover:text-rose-gold-deep'
                                        }`}
                                >
                                    {category.name}
                                </button>
                            ))}
                        </div>
                    </div>

                    {error && (
                        <div
                            role="alert"
                            className="mb-8 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
                        >
                            <p className="font-semibold">Unable to load products</p>
                            <p className="mt-1">{error}</p>
                            <button
                                type="button"
                                onClick={() => void loadShop()}
                                className="mt-3 font-semibold underline underline-offset-4"
                            >
                                Try again
                            </button>
                        </div>
                    )}

                    {loading ? (
                        <div className="rounded-3xl border border-rose-gold/15 bg-white px-6 py-20 text-center">
                            <Sparkles className="mx-auto h-8 w-8 animate-pulse text-rose-gold" />
                            <p className="mt-4 font-display text-2xl text-dark-brown">
                                Preparing your beauty collection...
                            </p>
                            <p className="mt-2 text-sm text-warm-brown">
                                Please wait while we load the products.
                            </p>
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="rounded-3xl border border-rose-gold/15 bg-white px-6 py-16 text-center">
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blush-soft text-rose-gold-deep">
                                <ShoppingBag className="h-6 w-6" />
                            </div>
                            <h3 className="mt-5 font-display text-3xl font-semibold text-dark-brown">
                                No products found
                            </h3>
                            <p className="mt-2 text-sm text-warm-brown">
                                Try another search term or select a different category.
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch('')
                                    setSelectedCategory('all')
                                    setSortBy('featured')
                                }}
                                className="mt-6 rounded-full border border-rose-gold/40 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-rose-gold-deep transition hover:bg-rose-gold hover:text-white"
                            >
                                Clear Filters
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:grid-cols-5">
                            {filteredProducts.map((item) => {
                                const startingPrice = getStartingPrice(item.variants)

                                return (
                                    <button
                                        key={item.product.id}
                                        type="button"
                                        onClick={() =>
                                            navigate(`/customer/product/${item.product.slug}`)
                                        }
                                        className="group overflow-hidden rounded-3xl border border-rose-gold/15 bg-white text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-rose-gold/40 hover:shadow-xl hover:shadow-rose-gold/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-gold"
                                    >
                                        <div className="relative aspect-[4/5] overflow-hidden bg-gradient-to-br from-blush-soft to-cream">
                                            {item.imageUrl ? (
                                                <img
                                                    src={item.imageUrl}
                                                    alt={item.product.name}
                                                    loading="lazy"
                                                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                                />
                                            ) : (
                                                <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
                                                    <Sparkles className="h-8 w-8 text-rose-gold/60" />
                                                    <span className="text-xs text-warm-brown">
                                                        Product image not available
                                                    </span>
                                                </div>
                                            )}

                                            {item.product.is_featured && (
                                                <span className="absolute left-3 top-3 rounded-full border border-white/60 bg-white/90 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-rose-gold-deep shadow-sm">
                                                    Featured
                                                </span>
                                            )}

                                            <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-rose-gold-deep shadow-md transition-all group-hover:bg-rose-gold group-hover:text-white">
                                                <ArrowRight className="h-4 w-4" />
                                            </span>
                                        </div>

                                        <div className="p-3 sm:p-4">
                                            <p className="truncate text-[9px] font-semibold uppercase tracking-[0.16em] text-rose-gold-deep">
                                                {item.brand || item.category}
                                            </p>

                                            <h3 className="mt-2 line-clamp-2 min-h-10 font-display text-lg font-semibold leading-snug text-dark-brown sm:text-xl">
                                                {item.product.name}
                                            </h3>

                                            <p className="mt-2 line-clamp-2 min-h-8 text-[11px] leading-relaxed text-warm-brown">
                                                {item.product.short_description || item.category}
                                            </p>

                                            <div className="mt-4 border-t border-rose-gold/15 pt-3">
                                                <p className="text-sm font-semibold text-rose-gold-deep">
                                                    {peso(startingPrice)}
                                                </p>
                                                <p className="mt-1 text-[10px] text-warm-brown">
                                                    {item.variants.length}{' '}
                                                    {item.variants.length === 1 ? 'variant' : 'variants'}
                                                </p>
                                            </div>
                                        </div>
                                    </button>
                                )
                            })}
                        </div>
                    )}
                </Container>
            </section>
        </div>
    )
}
