
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
    ArrowLeft,
    Minus,
    Plus,
    ShoppingBag,
    Sparkles,
    Trash2,
} from 'lucide-react'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type CartItem = {
    id: string
    variant_id: string
    quantity: number
    variant_name: string
    sku: string
    price: number
    product_name: string
    image_url: string | null
    available_stock: number
}

type NavigationState = {
    variantId?: string
    quantity?: number
}

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

export function CartPage() {
    const navigate = useNavigate()
    const location = useLocation()
    const { user, handleSessionError } = useAuth()
    const navigationState = location.state as NavigationState | null

    const [items, setItems] = useState<CartItem[]>([])
    const [loading, setLoading] = useState(true)
    const [message, setMessage] = useState('')
    const [error, setError] = useState('')
    const [updatingItemId, setUpdatingItemId] = useState<string | null>(null)

    const loadCart = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            if (!user) {
                navigate('/customer/login', { replace: true })
                return
            }

            const supabase = getSupabaseClient()

            const { data: customer, error: customerError } = await supabase
                .from('customers')
                .select('id')
                .eq('profile_id', user.id)
                .maybeSingle()

            if (customerError) throw customerError

            if (!customer) {
                throw new Error('Your customer account could not be found.')
            }

            const { data: cart, error: cartError } = await supabase
                .from('shopping_carts')
                .select('id')
                .eq('customer_id', customer.id)
                .eq('status', 'active')
                .maybeSingle()

            if (cartError) throw cartError

            let cartId = cart?.id as string | undefined

            if (!cartId) {
                const { data: newCart, error: createCartError } = await supabase
                    .from('shopping_carts')
                    .insert({
                        customer_id: customer.id,
                        status: 'active',
                    })
                    .select('id')
                    .single()

                if (createCartError) throw createCartError
                cartId = newCart.id
            }

            if (navigationState?.variantId) {
                const requestedQuantity = Math.max(
                    1,
                    Math.floor(Number(navigationState.quantity) || 1),
                )

                const { data: existingItem, error: existingError } = await supabase
                    .from('cart_items')
                    .select('id, quantity')
                    .eq('cart_id', cartId)
                    .eq('variant_id', navigationState.variantId)
                    .maybeSingle()

                if (existingError) throw existingError

                if (existingItem) {
                    const { error: updateError } = await supabase
                        .from('cart_items')
                        .update({
                            quantity: existingItem.quantity + requestedQuantity,
                        })
                        .eq('id', existingItem.id)

                    if (updateError) throw updateError
                } else {
                    const { error: insertError } = await supabase
                        .from('cart_items')
                        .insert({
                            cart_id: cartId,
                            variant_id: navigationState.variantId,
                            quantity: requestedQuantity,
                        })

                    if (insertError) throw insertError
                }

                setMessage('Product added to your cart.')
                navigate('/customer/cart', { replace: true, state: null })
            }

            const { data: cartRows, error: itemsError } = await supabase
                .from('cart_items')
                .select('id, variant_id, quantity')
                .eq('cart_id', cartId)
                .order('added_at', { ascending: false })

            if (itemsError) throw itemsError

            const rows = cartRows ?? []
            const variantIds = rows.map((item) => item.variant_id)

            if (variantIds.length === 0) {
                setItems([])
                return
            }

            const [variantsResult, inventoryResult, imagesResult] =
                await Promise.all([
                    supabase
                        .from('product_variants')
                        .select('id, product_id, sku, variant_name, price')
                        .in('id', variantIds),

                    supabase
                        .from('inventory_items')
                        .select('variant_id, quantity_on_hand, quantity_reserved')
                        .in('variant_id', variantIds),

                    supabase
                        .from('product_images')
                        .select(
                            'product_id, storage_bucket, storage_path, is_primary, sort_order',
                        )
                        .order('sort_order'),
                ])

            if (variantsResult.error) throw variantsResult.error
            if (inventoryResult.error) throw inventoryResult.error
            if (imagesResult.error) throw imagesResult.error

            const variants = variantsResult.data ?? []
            const productIds = [
                ...new Set(variants.map((variant) => variant.product_id)),
            ]

            const { data: products, error: productsError } = await supabase
                .from('products')
                .select('id, name')
                .in('id', productIds)

            if (productsError) throw productsError

            const variantMap = new Map(
                variants.map((variant) => [variant.id, variant]),
            )

            const productMap = new Map(
                (products ?? []).map((product) => [product.id, product]),
            )

            const inventoryMap = new Map(
                (inventoryResult.data ?? []).map((stock) => [
                    stock.variant_id,
                    stock,
                ]),
            )

            const imageMap = new Map<string, string>()

            for (const image of imagesResult.data ?? []) {
                if (!imageMap.has(image.product_id) || image.is_primary) {
                    const { data } = supabase.storage
                        .from(image.storage_bucket)
                        .getPublicUrl(image.storage_path)

                    imageMap.set(image.product_id, data.publicUrl)
                }
            }

            const formattedItems: CartItem[] = rows.flatMap((row) => {
                const variant = variantMap.get(row.variant_id)
                if (!variant) return []

                const product = productMap.get(variant.product_id)
                const stock = inventoryMap.get(row.variant_id)

                return [
                    {
                        id: row.id,
                        variant_id: row.variant_id,
                        quantity: row.quantity,
                        variant_name: variant.variant_name,
                        sku: variant.sku,
                        price: Number(variant.price),
                        product_name: product?.name ?? 'Product',
                        image_url: imageMap.get(variant.product_id) ?? null,
                        available_stock: stock
                            ? Math.max(
                                0,
                                stock.quantity_on_hand - stock.quantity_reserved,
                            )
                            : 0,
                    },
                ]
            })

            setItems(formattedItems)
        } catch (err) {
            if (await handleSessionError(err)) return
            setError(
                err instanceof Error ? err.message : 'Unable to load your cart.',
            )
        } finally {
            setLoading(false)
        }
    }, [handleSessionError, navigate, navigationState?.quantity, navigationState?.variantId, user])

    useEffect(() => {
        void loadCart()
    }, [loadCart])

    async function updateQuantity(item: CartItem, newQuantity: number) {
        if (newQuantity < 1 || newQuantity > item.available_stock) return

        setUpdatingItemId(item.id)
        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { error: updateError } = await supabase
                .from('cart_items')
                .update({ quantity: newQuantity })
                .eq('id', item.id)

            if (updateError) throw updateError

            setItems((current) =>
                current.map((row) =>
                    row.id === item.id ? { ...row, quantity: newQuantity } : row,
                ),
            )
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to update quantity.',
            )
        } finally {
            setUpdatingItemId(null)
        }
    }

    async function removeItem(itemId: string) {
        setUpdatingItemId(itemId)
        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { error: deleteError } = await supabase
                .from('cart_items')
                .delete()
                .eq('id', itemId)

            if (deleteError) throw deleteError

            setItems((current) =>
                current.filter((item) => item.id !== itemId),
            )

            setMessage('Item removed from your cart.')
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to remove item.',
            )
        } finally {
            setUpdatingItemId(null)
        }
    }

    const subtotal = items.reduce(
        (total, item) => total + item.price * item.quantity,
        0,
    )

    const hasStockIssue = items.some(
        (item) =>
            item.quantity > item.available_stock || item.available_stock < 1,
    )

    if (loading) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <ShoppingBag className="h-9 w-9 animate-pulse text-rose-gold" />
                <p className="mt-4 font-display text-2xl text-dark-brown">
                    Preparing your cart...
                </p>
                <p className="mt-2 text-sm text-warm-brown">
                    Please wait while we load your selections.
                </p>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-ivory">
            <section className="border-b border-rose-gold/15 bg-gradient-to-r from-blush-soft via-ivory to-cream">
                <Container className="py-10 sm:py-14">
                    <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
                        <Sparkles className="h-3.5 w-3.5" />
                        {BRAND.name}
                    </p>

                    <h1 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                        My Shopping Cart
                    </h1>

                    <p className="mt-3 max-w-xl text-sm leading-6 text-warm-brown">
                        Your favorite beauty and care essentials, gathered in one place.
                    </p>
                </Container>
            </section>

            <Container className="py-9 sm:py-12">
                <button
                    type="button"
                    onClick={() => navigate('/customer/shop')}
                    className="mb-7 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-rose-gold-deep transition hover:text-dark-brown"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Continue Shopping
                </button>

                {message && (
                    <div
                        role="status"
                        className="mb-5 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
                    >
                        {message}
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                        {error}
                    </div>
                )}

                {items.length === 0 ? (
                    <div className="rounded-[2rem] border border-rose-gold/20 bg-white px-6 py-16 text-center shadow-sm sm:py-20">
                        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-blush-soft">
                            <ShoppingBag className="h-9 w-9 text-rose-gold" />
                        </div>

                        <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.24em] text-rose-gold-deep">
                            A little beauty awaits
                        </p>

                        <h2 className="mt-3 font-display text-3xl font-semibold text-dark-brown">
                            Your cart is empty
                        </h2>

                        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-warm-brown">
                            Browse our collection and discover beauty and care essentials
                            to add to your shopping bag.
                        </p>

                        <button
                            type="button"
                            onClick={() => navigate('/customer/shop')}
                            className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-rose-gold px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.15em] text-white shadow-md transition hover:bg-rose-gold-deep"
                        >
                            <ShoppingBag className="h-4 w-4" />
                            Explore the Collection
                        </button>
                    </div>
                ) : (
                    <div className="grid items-start gap-7 lg:grid-cols-[1fr_350px]">
                        <section>
                            <div className="mb-5 flex items-end justify-between gap-3">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                                        Your selections
                                    </p>
                                    <h2 className="mt-1 font-display text-2xl font-semibold text-dark-brown">
                                        Shopping Bag
                                    </h2>
                                </div>

                                <span className="rounded-full bg-blush-soft px-4 py-2 text-xs font-semibold text-rose-gold-deep">
                                    {items.length} item{items.length === 1 ? '' : 's'}
                                </span>
                            </div>

                            <div className="space-y-4">
                                {items.map((item) => (
                                    <article
                                        key={item.id}
                                        className="flex flex-col gap-5 rounded-[1.75rem] border border-rose-gold/15 bg-white p-4 shadow-sm transition hover:shadow-md sm:flex-row sm:p-5"
                                    >
                                        <div className="flex h-32 w-full shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-blush-soft to-cream sm:h-36 sm:w-36">
                                            {item.image_url ? (
                                                <img
                                                    src={item.image_url}
                                                    alt={item.product_name}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <div className="flex flex-col items-center gap-2 text-rose-gold/70">
                                                    <ShoppingBag className="h-7 w-7" />
                                                    <span className="text-[10px]">No image</span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-5">
                                            <div>
                                                <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-rose-gold-deep">
                                                    GLOWELLE BEAUTY
                                                </p>

                                                <h3 className="mt-2 font-display text-2xl font-semibold text-dark-brown">
                                                    {item.product_name}
                                                </h3>

                                                <p className="mt-1 text-sm text-warm-brown">
                                                    Variant: {item.variant_name}
                                                </p>

                                                <p className="mt-1 text-[10px] text-warm-brown/70">
                                                    SKU: {item.sku}
                                                </p>

                                                <p className="mt-3 text-lg font-semibold text-rose-gold-deep">
                                                    {peso(item.price)}
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-rose-gold/10 pt-4">
                                                <div>
                                                    <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-warm-brown">
                                                        Quantity
                                                    </p>

                                                    <div className="flex items-center overflow-hidden rounded-full border border-rose-gold/25 bg-ivory">
                                                        <button
                                                            type="button"
                                                            aria-label="Decrease quantity"
                                                            onClick={() =>
                                                                void updateQuantity(item, item.quantity - 1)
                                                            }
                                                            disabled={
                                                                item.quantity <= 1 ||
                                                                updatingItemId === item.id
                                                            }
                                                            className="flex h-9 w-9 items-center justify-center text-dark-brown transition hover:bg-blush-soft disabled:opacity-40"
                                                        >
                                                            <Minus className="h-3.5 w-3.5" />
                                                        </button>

                                                        <span className="min-w-9 text-center text-xs font-semibold text-dark-brown">
                                                            {item.quantity}
                                                        </span>

                                                        <button
                                                            type="button"
                                                            aria-label="Increase quantity"
                                                            onClick={() =>
                                                                void updateQuantity(item, item.quantity + 1)
                                                            }
                                                            disabled={
                                                                item.quantity >= item.available_stock ||
                                                                updatingItemId === item.id
                                                            }
                                                            className="flex h-9 w-9 items-center justify-center text-dark-brown transition hover:bg-blush-soft disabled:opacity-40"
                                                        >
                                                            <Plus className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="text-right">
                                                    <p className="text-[9px] font-semibold uppercase tracking-[0.13em] text-warm-brown">
                                                        Item Total
                                                    </p>
                                                    <p className="mt-1 font-semibold text-dark-brown">
                                                        {peso(item.price * item.quantity)}
                                                    </p>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => void removeItem(item.id)}
                                                    disabled={updatingItemId === item.id}
                                                    className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-rose-gold-deep transition hover:bg-blush-soft disabled:opacity-50"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    Remove
                                                </button>
                                            </div>

                                            <div className="text-xs text-warm-brown">
                                                {item.available_stock > 0
                                                    ? `${item.available_stock} available`
                                                    : 'Out of stock'}
                                            </div>

                                            {item.quantity > item.available_stock && (
                                                <p className="text-xs font-medium text-red-600">
                                                    Quantity exceeds available stock. Please adjust it.
                                                </p>
                                            )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        </section>

                        <aside className="sticky top-24 h-fit rounded-[1.75rem] border border-rose-gold/20 bg-white p-6 shadow-sm sm:p-7">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                                Almost yours
                            </p>

                            <h2 className="mt-2 font-display text-3xl font-semibold text-dark-brown">
                                Order Summary
                            </h2>

                            <div className="mt-7 flex items-center justify-between text-sm text-warm-brown">
                                <span>Items ({items.length})</span>
                                <span>{peso(subtotal)}</span>
                            </div>

                            <div className="mt-4 flex items-center justify-between text-sm text-warm-brown">
                                <span>Shipping</span>
                                <span className="text-xs">Calculated at checkout</span>
                            </div>

                            <div className="mt-5 border-t border-rose-gold/15 pt-5">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-sm font-semibold text-dark-brown">
                                        Subtotal
                                    </span>
                                    <span className="text-xl font-semibold text-rose-gold-deep">
                                        {peso(subtotal)}
                                    </span>
                                </div>

                                <p className="mt-3 text-[11px] leading-5 text-warm-brown">
                                    Shipping and configured tax will be calculated during
                                    checkout.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => navigate('/customer/checkout')}
                                disabled={hasStockIssue}
                                className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-rose-gold px-5 py-4 text-xs font-semibold uppercase tracking-[0.15em] text-white shadow-md transition hover:bg-rose-gold-deep disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Proceed to Checkout
                                <ShoppingBag className="h-4 w-4" />
                            </button>

                            {hasStockIssue && (
                                <p className="mt-3 text-center text-xs text-red-600">
                                    Please resolve the stock issues before checkout.
                                </p>
                            )}

                            <button
                                type="button"
                                onClick={() => navigate('/customer/shop')}
                                className="mt-3 w-full rounded-full border border-rose-gold/30 px-5 py-3 text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep transition hover:bg-blush-soft"
                            >
                                Continue Shopping
                            </button>

                            <div className="mt-6 flex items-center justify-center gap-2 border-t border-rose-gold/10 pt-5 text-[10px] uppercase tracking-[0.12em] text-warm-brown">
                                <Sparkles className="h-3.5 w-3.5 text-rose-gold" />
                                {BRAND.tagline}
                            </div>
                        </aside>
                    </div>
                )}
            </Container>
        </div>
    )
}
