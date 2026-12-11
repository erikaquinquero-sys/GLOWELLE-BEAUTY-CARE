
import { useCallback, useEffect, useState } from 'react'
import {
    ArrowLeft,
    Check,
    Minus,
    Plus,
    ShoppingBag,
    Sparkles,
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'
import { getSupabaseClient } from '../../lib/supabase'

type Product = {
    id: string
    category_id: string
    brand_id: string | null
    name: string
    slug: string
    short_description: string | null
    description: string | null
    ingredients: string | null
    how_to_use: string | null
    is_active: boolean
}

type Variant = {
    id: string
    product_id: string
    sku: string
    variant_name: string
    attributes: Record<string, unknown>
    currency: string
    price: number
    compare_at_price: number | null
    is_default: boolean
    is_active: boolean
}

type ProductImage = {
    id: string
    storage_bucket: string
    storage_path: string
    alt_text: string | null
    sort_order: number
    is_primary: boolean
}

type InventoryItem = {
    variant_id: string
    quantity_on_hand: number
    quantity_reserved: number
}

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

export function ProductDetailsPage() {
    const { slug } = useParams<{ slug: string }>()
    const navigate = useNavigate()

    const [product, setProduct] = useState<Product | null>(null)
    const [variants, setVariants] = useState<Variant[]>([])
    const [images, setImages] = useState<ProductImage[]>([])
    const [inventory, setInventory] = useState<InventoryItem[]>([])
    const [selectedVariantId, setSelectedVariantId] = useState('')
    const [selectedImageId, setSelectedImageId] = useState('')
    const [quantity, setQuantity] = useState(1)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const loadProduct = useCallback(async () => {
        if (!slug) {
            setError('Product not found.')
            setLoading(false)
            return
        }

        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data: productData, error: productError } = await supabase
                .from('products')
                .select(`
          id,
          category_id,
          brand_id,
          name,
          slug,
          short_description,
          description,
          ingredients,
          how_to_use,
          is_active
        `)
                .eq('slug', slug)
                .eq('is_active', true)
                .single()

            if (productError) throw productError

            const productRecord = productData as Product

            const [variantsResult, imagesResult, inventoryResult] =
                await Promise.all([
                    supabase
                        .from('product_variants')
                        .select(`
              id,
              product_id,
              sku,
              variant_name,
              attributes,
              currency,
              price,
              compare_at_price,
              is_default,
              is_active
            `)
                        .eq('product_id', productRecord.id)
                        .eq('is_active', true)
                        .order('variant_name'),

                    supabase
                        .from('product_images')
                        .select(
                            'id, storage_bucket, storage_path, alt_text, sort_order, is_primary',
                        )
                        .eq('product_id', productRecord.id)
                        .order('sort_order'),

                    supabase
                        .from('inventory_items')
                        .select('variant_id, quantity_on_hand, quantity_reserved'),
                ])

            if (variantsResult.error) throw variantsResult.error
            if (imagesResult.error) throw imagesResult.error
            if (inventoryResult.error) throw inventoryResult.error

            const variantRows = (variantsResult.data ?? []) as Variant[]
            const imageRows = (imagesResult.data ?? []) as ProductImage[]

            imageRows.sort((a, b) => {
                if (a.is_primary !== b.is_primary) {
                    return a.is_primary ? -1 : 1
                }

                return a.sort_order - b.sort_order
            })

            setProduct(productRecord)
            setVariants(variantRows)
            setImages(imageRows)
            setInventory((inventoryResult.data ?? []) as InventoryItem[])

            const defaultVariant = variantRows.find(
                (variant) => variant.is_default,
            )

            setSelectedVariantId(
                (defaultVariant ?? variantRows[0])?.id ?? '',
            )
            setSelectedImageId(imageRows[0]?.id ?? '')
            setQuantity(1)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load product details.',
            )
        } finally {
            setLoading(false)
        }
    }, [slug])

    useEffect(() => {
        void loadProduct()
    }, [loadProduct])

    const selectedVariant = variants.find(
        (variant) => variant.id === selectedVariantId,
    )

    const selectedInventory = inventory.find(
        (item) => item.variant_id === selectedVariantId,
    )

    const availableStock = selectedInventory
        ? Math.max(
            0,
            selectedInventory.quantity_on_hand -
            selectedInventory.quantity_reserved,
        )
        : 0

    const supabase = getSupabaseClient()

    const imageUrls = images.map((image) => ({
        id: image.id,
        alt: image.alt_text || product?.name || 'Product image',
        url: supabase.storage
            .from(image.storage_bucket)
            .getPublicUrl(image.storage_path).data.publicUrl,
    }))

    const selectedImage =
        imageUrls.find((image) => image.id === selectedImageId) ??
        imageUrls[0]

    function addToCart() {
        setError('')

        if (!selectedVariant) {
            setError('Please select a product variant.')
            return
        }

        if (!selectedInventory || availableStock < quantity) {
            setError('The selected variant does not have enough available stock.')
            return
        }

        navigate('/customer/cart', {
            state: {
                variantId: selectedVariant.id,
                quantity,
            },
        })
    }

    if (loading) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <Sparkles className="h-8 w-8 animate-pulse text-rose-gold" />
                <p className="mt-4 font-display text-2xl text-dark-brown">
                    Preparing your beauty find...
                </p>
                <p className="mt-2 text-sm text-warm-brown">
                    Please wait while we load the product.
                </p>
            </div>
        )
    }

    if (error && !product) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <ShoppingBag className="h-10 w-10 text-rose-gold" />
                <h2 className="mt-5 font-display text-3xl font-semibold text-dark-brown">
                    Product unavailable
                </h2>
                <p className="mt-2 max-w-md text-sm text-warm-brown">{error}</p>
                <button
                    type="button"
                    onClick={() => navigate('/customer/shop')}
                    className="mt-6 inline-flex items-center gap-2 rounded-full bg-rose-gold px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-rose-gold-deep"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Shop
                </button>
            </div>
        )
    }

    if (!product) return null

    return (
        <div className="min-h-screen bg-ivory">
            <section className="border-b border-rose-gold/15 bg-gradient-to-r from-blush-soft via-ivory to-cream">
                <Container className="py-7 sm:py-9">
                    <button
                        type="button"
                        onClick={() => navigate('/customer/shop')}
                        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-rose-gold-deep transition hover:text-dark-brown"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Shop
                    </button>

                    <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
                        {BRAND.name}
                    </p>
                    <h1 className="mt-2 font-display text-3xl font-semibold text-dark-brown sm:text-4xl">
                        Discover Something Beautiful
                    </h1>
                </Container>
            </section>

            <Container className="py-10 sm:py-14">
                {error && (
                    <div
                        role="alert"
                        className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                        {error}
                    </div>
                )}

                <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-14">
                    <div className="space-y-4">
                        <div className="relative overflow-hidden rounded-[2rem] border border-rose-gold/20 bg-gradient-to-br from-blush-soft to-cream p-3 shadow-sm">
                            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-[1.5rem] bg-white/40">
                                {selectedImage ? (
                                    <img
                                        src={selectedImage.url}
                                        alt={selectedImage.alt}
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <div className="flex flex-col items-center gap-3 p-6 text-center">
                                        <Sparkles className="h-12 w-12 text-rose-gold/60" />
                                        <p className="text-sm text-warm-brown">
                                            Product image not available
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="absolute left-7 top-7 flex items-center gap-2 rounded-full border border-white/70 bg-white/90 px-4 py-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-rose-gold-deep shadow-sm">
                                <Sparkles className="h-3.5 w-3.5" />
                                GLOWELLE Beauty
                            </div>
                        </div>

                        {imageUrls.length > 1 && (
                            <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
                                {imageUrls.map((image) => (
                                    <button
                                        key={image.id}
                                        type="button"
                                        onClick={() => setSelectedImageId(image.id)}
                                        aria-label={`View ${image.alt}`}
                                        aria-pressed={selectedImageId === image.id}
                                        className={`relative aspect-square overflow-hidden rounded-2xl border-2 bg-blush-soft transition ${selectedImageId === image.id
                                                ? 'border-rose-gold shadow-md'
                                                : 'border-transparent hover:border-rose-gold/40'
                                            }`}
                                    >
                                        <img
                                            src={image.url}
                                            alt={image.alt}
                                            loading="lazy"
                                            className="h-full w-full object-cover"
                                        />
                                        {selectedImageId === image.id && (
                                            <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-gold text-white">
                                                <Check className="h-3 w-3" />
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="rounded-[2rem] border border-rose-gold/15 bg-white p-6 shadow-sm sm:p-9">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
                            Your beauty selection
                        </p>

                        <h2 className="mt-4 font-display text-4xl font-semibold leading-tight text-dark-brown sm:text-5xl">
                            {product.name}
                        </h2>

                        {product.short_description && (
                            <p className="mt-5 text-sm leading-7 text-warm-brown">
                                {product.short_description}
                            </p>
                        )}

                        <div className="mt-7 border-y border-rose-gold/15 py-5">
                            {selectedVariant ? (
                                <div>
                                    <p className="text-3xl font-semibold text-rose-gold-deep">
                                        {peso(Number(selectedVariant.price))}
                                    </p>

                                    {selectedVariant.compare_at_price !== null &&
                                        Number(selectedVariant.compare_at_price) >
                                        Number(selectedVariant.price) && (
                                            <p className="mt-1 text-sm text-warm-brown/60 line-through">
                                                {peso(Number(selectedVariant.compare_at_price))}
                                            </p>
                                        )}

                                    <p className="mt-2 text-[10px] uppercase tracking-[0.15em] text-warm-brown">
                                        Price in Philippine Peso
                                    </p>
                                </div>
                            ) : (
                                <p className="text-sm text-warm-brown">
                                    No active variants are available.
                                </p>
                            )}
                        </div>

                        <div className="mt-7">
                            <label
                                htmlFor="product-variant"
                                className="mb-3 block text-xs font-semibold uppercase tracking-[0.15em] text-dark-brown"
                            >
                                Select Shade / Variant
                            </label>

                            {variants.length === 0 ? (
                                <p className="rounded-xl bg-blush-soft/60 p-4 text-sm text-warm-brown">
                                    No active variants are available for this product.
                                </p>
                            ) : (
                                <select
                                    id="product-variant"
                                    value={selectedVariantId}
                                    onChange={(event) => {
                                        setSelectedVariantId(event.target.value)
                                        setQuantity(1)
                                        setError('')
                                    }}
                                    className="w-full rounded-xl border border-rose-gold/25 bg-ivory px-4 py-3.5 text-sm text-dark-brown outline-none transition focus:border-rose-gold focus:ring-2 focus:ring-rose-gold/10"
                                >
                                    {variants.map((variant) => (
                                        <option key={variant.id} value={variant.id}>
                                            {variant.variant_name} — {peso(Number(variant.price))}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>

                        <div className="mt-6 rounded-2xl bg-blush-soft/50 p-4">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-dark-brown">
                                    Availability
                                </span>

                                <span
                                    className={`text-xs font-semibold ${selectedInventory && availableStock > 0
                                            ? 'text-green-700'
                                            : 'text-rose-gold-deep'
                                        }`}
                                >
                                    {selectedInventory
                                        ? availableStock > 0
                                            ? `${availableStock} available`
                                            : 'Out of stock'
                                        : 'Stock information unavailable'}
                                </span>
                            </div>
                            <p className="mt-2 text-[11px] leading-relaxed text-warm-brown">
                                Available quantity reflects stock on hand after reserved
                                quantities are deducted.
                            </p>
                        </div>

                        <div className="mt-7">
                            <label className="mb-3 block text-xs font-semibold uppercase tracking-[0.15em] text-dark-brown">
                                Quantity
                            </label>

                            <div className="flex w-fit items-center overflow-hidden rounded-full border border-rose-gold/25 bg-white">
                                <button
                                    type="button"
                                    aria-label="Decrease quantity"
                                    onClick={() =>
                                        setQuantity((current) => Math.max(1, current - 1))
                                    }
                                    disabled={quantity <= 1}
                                    className="flex h-12 w-12 items-center justify-center text-dark-brown transition hover:bg-blush-soft disabled:opacity-40"
                                >
                                    <Minus className="h-4 w-4" />
                                </button>

                                <span className="min-w-12 text-center text-sm font-semibold text-dark-brown">
                                    {quantity}
                                </span>

                                <button
                                    type="button"
                                    aria-label="Increase quantity"
                                    onClick={() =>
                                        setQuantity((current) =>
                                            Math.min(Math.max(1, availableStock), current + 1),
                                        )
                                    }
                                    disabled={!selectedInventory || quantity >= availableStock}
                                    className="flex h-12 w-12 items-center justify-center text-dark-brown transition hover:bg-blush-soft disabled:opacity-40"
                                >
                                    <Plus className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={addToCart}
                            disabled={
                                !selectedVariant ||
                                !selectedInventory ||
                                availableStock < 1
                            }
                            className="mt-8 flex w-full items-center justify-center gap-3 rounded-full bg-rose-gold px-6 py-4 text-xs font-semibold uppercase tracking-[0.17em] text-white shadow-lg shadow-rose-gold/15 transition-all hover:-translate-y-0.5 hover:bg-rose-gold-deep disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                        >
                            <ShoppingBag className="h-4 w-4" />
                            Add to Cart
                        </button>

                        <div className="mt-5 flex items-center justify-center gap-2 text-center text-[10px] font-medium uppercase tracking-[0.13em] text-warm-brown">
                            <Check className="h-3.5 w-3.5 text-rose-gold" />
                            Your beauty selection, your way
                        </div>
                    </div>
                </div>

                {(product.description ||
                    product.ingredients ||
                    product.how_to_use) && (
                        <section className="mt-12 rounded-[2rem] border border-rose-gold/15 bg-white p-6 shadow-sm sm:mt-16 sm:p-10">
                            <div className="text-center">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-rose-gold-deep">
                                    Product information
                                </p>
                                <h2 className="mt-3 font-display text-3xl font-semibold text-dark-brown sm:text-4xl">
                                    Get to Know Your Product
                                </h2>
                            </div>

                            <div className="mx-auto mt-10 grid max-w-5xl gap-8 md:grid-cols-2">
                                {product.description && (
                                    <div>
                                        <h3 className="font-display text-2xl font-semibold text-dark-brown">
                                            Product Description
                                        </h3>
                                        <p className="mt-3 whitespace-pre-line text-sm leading-7 text-warm-brown">
                                            {product.description}
                                        </p>
                                    </div>
                                )}

                                {product.ingredients && (
                                    <div>
                                        <h3 className="font-display text-2xl font-semibold text-dark-brown">
                                            Ingredients
                                        </h3>
                                        <p className="mt-3 whitespace-pre-line text-sm leading-7 text-warm-brown">
                                            {product.ingredients}
                                        </p>
                                    </div>
                                )}

                                {product.how_to_use && (
                                    <div>
                                        <h3 className="font-display text-2xl font-semibold text-dark-brown">
                                            How to Use
                                        </h3>
                                        <p className="mt-3 whitespace-pre-line text-sm leading-7 text-warm-brown">
                                            {product.how_to_use}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </section>
                    )}
            </Container>
        </div>
    )
}
