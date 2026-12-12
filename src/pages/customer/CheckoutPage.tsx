
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    ArrowLeft,
    CheckCircle2,
    CreditCard,
    MapPin,
    PackageCheck,
    Sparkles,
} from 'lucide-react'
import { Container } from '../../components/ui/Container'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type Address = {
    id: string
    label: string
    recipient_name: string
    phone: string
    street_line_1: string
    street_line_2: string | null
    district: string | null
    city: string
    province_state: string
    postal_code: string
    country: string
    is_default_shipping: boolean
    is_default_billing: boolean
}

type CartSummary = {
    itemCount: number
    subtotal: number
}

type PaymentMethod = 'cash' | 'gcash' | 'maya'

type CheckoutResult = {
    order_id: string
    order_number: string
    currency: string
    subtotal_amount: number
    tax_amount: number
    shipping_amount: number
    total_amount: number
}

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

function addressText(address: Address) {
    return [
        address.street_line_1,
        address.street_line_2,
        address.district,
        address.city,
        address.province_state,
        address.postal_code,
        address.country,
    ]
        .filter(Boolean)
        .join(', ')
}

export function CheckoutPage() {
    const navigate = useNavigate()
    const { user, handleSessionError } = useAuth()

    const [addresses, setAddresses] = useState<Address[]>([])
    const [shippingAddressId, setShippingAddressId] = useState('')
    const [billingAddressId, setBillingAddressId] = useState('')
    const [useShippingForBilling, setUseShippingForBilling] = useState(true)
    const [paymentMethod, setPaymentMethod] =
        useState<PaymentMethod>('cash')
    const [notes, setNotes] = useState('')
    const [cartSummary, setCartSummary] = useState<CartSummary>({
        itemCount: 0,
        subtotal: 0,
    })
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [order, setOrder] = useState<CheckoutResult | null>(null)

    const loadCheckout = useCallback(async () => {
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

            const { data: addressRows, error: addressError } = await supabase
                .from('customer_addresses')
                .select(`
          id,
          label,
          recipient_name,
          phone,
          street_line_1,
          street_line_2,
          district,
          city,
          province_state,
          postal_code,
          country,
          is_default_shipping,
          is_default_billing
        `)
                .eq('customer_id', customer.id)
                .order('created_at', { ascending: false })

            if (addressError) throw addressError

            const addressList = (addressRows ?? []) as Address[]
            setAddresses(addressList)

            const defaultShipping = addressList.find(
                (address) => address.is_default_shipping,
            )

            const defaultBilling = addressList.find(
                (address) => address.is_default_billing,
            )

            setShippingAddressId(
                defaultShipping?.id ?? addressList[0]?.id ?? '',
            )

            setBillingAddressId(
                defaultBilling?.id ?? addressList[0]?.id ?? '',
            )

            const { data: cart, error: cartError } = await supabase
                .from('shopping_carts')
                .select('id')
                .eq('customer_id', customer.id)
                .eq('status', 'active')
                .maybeSingle()

            if (cartError) throw cartError

            if (!cart) {
                setCartSummary({ itemCount: 0, subtotal: 0 })
                return
            }

            const { data: cartItems, error: cartItemsError } = await supabase
                .from('cart_items')
                .select('variant_id, quantity')
                .eq('cart_id', cart.id)

            if (cartItemsError) throw cartItemsError

            const rows = cartItems ?? []
            const variantIds = rows.map((item) => item.variant_id)

            if (variantIds.length === 0) {
                setCartSummary({ itemCount: 0, subtotal: 0 })
                return
            }

            const { data: variants, error: variantsError } = await supabase
                .from('product_variants')
                .select('id, price')
                .in('id', variantIds)

            if (variantsError) throw variantsError

            const variantMap = new Map(
                (variants ?? []).map((variant) => [
                    variant.id,
                    Number(variant.price),
                ]),
            )

            const subtotal = rows.reduce(
                (total, item) =>
                    total +
                    (variantMap.get(item.variant_id) ?? 0) * item.quantity,
                0,
            )

            setCartSummary({
                itemCount: rows.reduce(
                    (total, item) => total + item.quantity,
                    0,
                ),
                subtotal,
            })
        } catch (err) {
            if (await handleSessionError(err)) return
            setError(
                err instanceof Error ? err.message : 'Unable to load checkout.',
            )
        } finally {
            setLoading(false)
        }
    }, [handleSessionError, navigate, user])

    useEffect(() => {
        void loadCheckout()
    }, [loadCheckout])

    async function placeOrder() {
        if (submitting) return

        setError('')

        if (!shippingAddressId) {
            setError('Please add and select a shipping address.')
            return
        }

        if (!useShippingForBilling && !billingAddressId) {
            setError('Please select a billing address.')
            return
        }

        if (cartSummary.itemCount < 1) {
            setError('Your shopping cart is empty.')
            return
        }

        setSubmitting(true)

        try {
            const supabase = getSupabaseClient()

            const paymentLabels: Record<PaymentMethod, string> = {
                cash: 'Cash on Delivery',
                gcash: 'GCash',
                maya: 'Maya',
            }

            const orderNotes = [
                `Payment method selected: ${paymentLabels[paymentMethod]}`,
                notes.trim() ? `Customer notes: ${notes.trim()}` : '',
            ]
                .filter(Boolean)
                .join('\n')

            const { data, error: checkoutError } = await supabase.rpc(
                'checkout_cart',
                {
                    p_shipping_address_id: shippingAddressId,
                    p_billing_address_id: useShippingForBilling
                        ? null
                        : billingAddressId,
                    p_notes: orderNotes,
                },
            )

            if (checkoutError) throw checkoutError

            const result = data as CheckoutResult

            if (!result?.order_id || !result?.order_number) {
                throw new Error(
                    'The order was created, but its confirmation details were not returned.',
                )
            }

            setOrder(result)
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to place your order.',
            )
        } finally {
            setSubmitting(false)
        }
    }

    if (loading) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <PackageCheck className="h-9 w-9 animate-pulse text-rose-gold" />
                <p className="mt-4 font-display text-2xl text-dark-brown">
                    Preparing your checkout...
                </p>
                <p className="mt-2 text-sm text-warm-brown">
                    Loading your addresses and order details.
                </p>
            </div>
        )
    }

    if (order) {
        return (
            <div className="min-h-screen bg-ivory px-5 py-14">
                <Container className="max-w-2xl">
                    <div className="rounded-[2rem] border border-rose-gold/20 bg-white p-7 text-center shadow-sm sm:p-10">
                        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-50">
                            <CheckCircle2 className="h-11 w-11 text-green-700" />
                        </div>

                        <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
                            Thank you for choosing GLOWELLE
                        </p>

                        <h1 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                            Order Placed!
                        </h1>

                        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-warm-brown">
                            Your beauty and care selections have been recorded successfully.
                            Thank you for shopping with GLOWELLE BEAUTY & CARE.
                        </p>

                        <div className="mt-8 rounded-2xl border border-rose-gold/15 bg-gradient-to-br from-blush-soft to-ivory p-6 text-left">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                Order Number
                            </p>

                            <p className="mt-2 break-all font-display text-2xl font-semibold text-dark-brown">
                                {order.order_number}
                            </p>

                            <div className="mt-5 flex items-center justify-between border-t border-rose-gold/15 pt-4 text-sm">
                                <span className="text-warm-brown">Payment Status</span>
                                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                                    Unpaid
                                </span>
                            </div>

                            <div className="mt-4 flex items-center justify-between gap-3 text-sm">
                                <span className="text-warm-brown">Order Total</span>
                                <span className="text-lg font-semibold text-dark-brown">
                                    {peso(Number(order.total_amount))}
                                </span>
                            </div>
                        </div>

                        <div className="mt-6 rounded-xl bg-amber-50 p-4 text-left text-sm leading-6 text-amber-900">
                            Your order has been created, but payment is still pending.
                            Follow the store's payment instructions for your selected
                            payment method. GCash and Maya payments are not automatically
                            processed by this checkout.
                        </div>

                        <button
                            type="button"
                            onClick={() => navigate('/customer/orders')}
                            className="mt-7 w-full rounded-full bg-rose-gold px-6 py-4 text-xs font-semibold uppercase tracking-[0.15em] text-white shadow-md transition hover:bg-rose-gold-deep"
                        >
                            View My Orders
                        </button>

                        <button
                            type="button"
                            onClick={() => navigate('/customer/shop')}
                            className="mt-3 w-full rounded-full border border-rose-gold/30 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep transition hover:bg-blush-soft"
                        >
                            Continue Shopping
                        </button>
                    </div>
                </Container>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-ivory">
            <section className="border-b border-rose-gold/15 bg-gradient-to-r from-blush-soft via-ivory to-cream">
                <Container className="py-10 sm:py-14">
                    <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-rose-gold-deep">
                        <Sparkles className="h-3.5 w-3.5" />
                        GLOWELLE BEAUTY & CARE
                    </p>

                    <h1 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                        Checkout
                    </h1>

                    <p className="mt-3 max-w-xl text-sm leading-6 text-warm-brown">
                        Almost yours. Confirm your delivery details and payment preference
                        to complete your order.
                    </p>
                </Container>
            </section>

            <Container className="py-9 sm:py-12">
                <button
                    type="button"
                    onClick={() => navigate('/customer/cart')}
                    className="mb-7 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-rose-gold-deep transition hover:text-dark-brown"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Cart
                </button>

                {error && (
                    <div
                        role="alert"
                        className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                        {error}
                    </div>
                )}

                {addresses.length === 0 ? (
                    <div className="rounded-[2rem] border border-rose-gold/20 bg-white p-10 text-center shadow-sm">
                        <MapPin className="mx-auto h-10 w-10 text-rose-gold" />

                        <h2 className="mt-4 font-display text-3xl font-semibold text-dark-brown">
                            No delivery address found
                        </h2>

                        <p className="mt-2 text-sm text-warm-brown">
                            Add a delivery address before placing your order.
                        </p>

                        <button
                            type="button"
                            onClick={() => navigate('/customer/addresses')}
                            className="mt-6 rounded-full bg-rose-gold px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-rose-gold-deep"
                        >
                            Add Address
                        </button>
                    </div>
                ) : cartSummary.itemCount === 0 ? (
                    <div className="rounded-[2rem] border border-rose-gold/20 bg-white p-10 text-center shadow-sm">
                        <PackageCheck className="mx-auto h-10 w-10 text-rose-gold" />

                        <h2 className="mt-4 font-display text-3xl font-semibold text-dark-brown">
                            Your shopping cart is empty
                        </h2>

                        <p className="mt-2 text-sm text-warm-brown">
                            Add some beauty and care favorites before checking out.
                        </p>

                        <button
                            type="button"
                            onClick={() => navigate('/customer/shop')}
                            className="mt-6 rounded-full bg-rose-gold px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-rose-gold-deep"
                        >
                            Explore Products
                        </button>
                    </div>
                ) : (
                    <div className="grid items-start gap-7 lg:grid-cols-[1fr_350px]">
                        <div className="space-y-6">
                            <section className="rounded-[1.75rem] border border-rose-gold/15 bg-white p-5 shadow-sm sm:p-7">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blush-soft">
                                        <MapPin className="h-5 w-5 text-rose-gold-deep" />
                                    </div>

                                    <div>
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                            Delivery details
                                        </p>
                                        <h2 className="font-display text-2xl font-semibold text-dark-brown">
                                            Shipping Address
                                        </h2>
                                    </div>
                                </div>

                                <div className="mt-6 space-y-3">
                                    {addresses.map((address) => (
                                        <label
                                            key={address.id}
                                            className={`block cursor-pointer rounded-2xl border p-4 transition ${shippingAddressId === address.id
                                                    ? 'border-rose-gold bg-blush-soft/60'
                                                    : 'border-rose-gold/15 hover:border-rose-gold/40'
                                                }`}
                                        >
                                            <div className="flex items-start gap-3">
                                                <input
                                                    type="radio"
                                                    name="shippingAddress"
                                                    value={address.id}
                                                    checked={shippingAddressId === address.id}
                                                    onChange={() => setShippingAddressId(address.id)}
                                                    className="mt-1 accent-rose-700"
                                                />

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="font-semibold text-dark-brown">
                                                            {address.label}
                                                        </p>

                                                        {address.is_default_shipping && (
                                                            <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-rose-gold-deep">
                                                                Default
                                                            </span>
                                                        )}
                                                    </div>

                                                    <p className="mt-2 text-sm text-dark-brown">
                                                        {address.recipient_name} · {address.phone}
                                                    </p>

                                                    <p className="mt-1 text-sm leading-6 text-warm-brown">
                                                        {addressText(address)}
                                                    </p>
                                                </div>
                                            </div>
                                        </label>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => navigate('/customer/addresses')}
                                    className="mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-rose-gold-deep transition hover:text-dark-brown"
                                >
                                    + Manage Addresses
                                </button>
                            </section>

                            <section className="rounded-[1.75rem] border border-rose-gold/15 bg-white p-5 shadow-sm sm:p-7">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blush-soft">
                                        <MapPin className="h-5 w-5 text-rose-gold-deep" />
                                    </div>

                                    <div>
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                            Billing details
                                        </p>
                                        <h2 className="font-display text-2xl font-semibold text-dark-brown">
                                            Billing Address
                                        </h2>
                                    </div>
                                </div>

                                <label className="mt-6 flex cursor-pointer items-center gap-3 rounded-xl bg-ivory p-4 text-sm text-dark-brown">
                                    <input
                                        type="checkbox"
                                        checked={useShippingForBilling}
                                        onChange={(event) =>
                                            setUseShippingForBilling(event.target.checked)
                                        }
                                        className="h-4 w-4 accent-rose-700"
                                    />
                                    Use shipping address as billing address
                                </label>

                                {!useShippingForBilling && (
                                    <div className="mt-4 space-y-3">
                                        {addresses.map((address) => (
                                            <label
                                                key={address.id}
                                                className={`block cursor-pointer rounded-2xl border p-4 transition ${billingAddressId === address.id
                                                        ? 'border-rose-gold bg-blush-soft/60'
                                                        : 'border-rose-gold/15 hover:border-rose-gold/40'
                                                    }`}
                                            >
                                                <div className="flex items-start gap-3">
                                                    <input
                                                        type="radio"
                                                        name="billingAddress"
                                                        value={address.id}
                                                        checked={billingAddressId === address.id}
                                                        onChange={() => setBillingAddressId(address.id)}
                                                        className="mt-1 accent-rose-700"
                                                    />

                                                    <div>
                                                        <p className="font-semibold text-dark-brown">
                                                            {address.label}
                                                        </p>

                                                        <p className="mt-1 text-sm text-dark-brown">
                                                            {address.recipient_name} · {address.phone}
                                                        </p>

                                                        <p className="mt-1 text-sm leading-6 text-warm-brown">
                                                            {addressText(address)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </section>

                            <section className="rounded-[1.75rem] border border-rose-gold/15 bg-white p-5 shadow-sm sm:p-7">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blush-soft">
                                        <CreditCard className="h-5 w-5 text-rose-gold-deep" />
                                    </div>

                                    <div>
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                            How would you like to pay?
                                        </p>
                                        <h2 className="font-display text-2xl font-semibold text-dark-brown">
                                            Payment Method
                                        </h2>
                                    </div>
                                </div>

                                <div className="mt-6 space-y-3">
                                    {([
                                        [
                                            'cash',
                                            'Cash on Delivery',
                                            'Pay when your order is delivered.',
                                            'COD',
                                        ],
                                        [
                                            'gcash',
                                            'GCash',
                                            'Choose GCash as your preferred payment method.',
                                            'G',
                                        ],
                                        [
                                            'maya',
                                            'Maya',
                                            'Choose Maya as your preferred payment method.',
                                            'M',
                                        ],
                                    ] as const).map(([value, title, description, symbol]) => (
                                        <label
                                            key={value}
                                            className={`flex cursor-pointer items-center gap-4 rounded-2xl border p-4 transition ${paymentMethod === value
                                                    ? 'border-rose-gold bg-blush-soft/60'
                                                    : 'border-rose-gold/15 hover:border-rose-gold/40'
                                                }`}
                                        >
                                            <input
                                                type="radio"
                                                name="paymentMethod"
                                                value={value}
                                                checked={paymentMethod === value}
                                                onChange={() => setPaymentMethod(value)}
                                                className="h-4 w-4 accent-rose-700"
                                            />

                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white font-semibold text-rose-gold-deep shadow-sm">
                                                {symbol}
                                            </div>

                                            <div>
                                                <p className="font-semibold text-dark-brown">
                                                    {title}
                                                </p>
                                                <p className="mt-1 text-xs leading-5 text-warm-brown">
                                                    {description}
                                                </p>
                                            </div>
                                        </label>
                                    ))}
                                </div>

                                {paymentMethod !== 'cash' && (
                                    <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                                        Your order will be created with an unpaid status. Payment
                                        instructions and verification will be handled separately
                                        by the store. Selecting GCash or Maya here does not
                                        automatically process a payment.
                                    </div>
                                )}
                            </section>

                            <section className="rounded-[1.75rem] border border-rose-gold/15 bg-white p-5 shadow-sm sm:p-7">
                                <label
                                    htmlFor="orderNotes"
                                    className="block font-display text-2xl font-semibold text-dark-brown"
                                >
                                    Order Notes
                                </label>

                                <p className="mt-1 text-xs text-warm-brown">
                                    Optional delivery instructions or other information.
                                </p>

                                <textarea
                                    id="orderNotes"
                                    value={notes}
                                    onChange={(event) => setNotes(event.target.value)}
                                    rows={4}
                                    placeholder="Write your instructions here..."
                                    className="mt-4 w-full resize-y rounded-2xl border border-rose-gold/20 bg-ivory px-4 py-3 text-sm text-dark-brown outline-none transition placeholder:text-warm-brown/50 focus:border-rose-gold focus:ring-2 focus:ring-rose-gold/10"
                                />
                            </section>
                        </div>

                        <aside className="h-fit rounded-[1.75rem] border border-rose-gold/20 bg-white p-6 shadow-sm lg:sticky lg:top-24 sm:p-7">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                                Almost yours
                            </p>

                            <h2 className="mt-2 font-display text-3xl font-semibold text-dark-brown">
                                Order Summary
                            </h2>

                            <div className="mt-7 flex justify-between text-sm text-warm-brown">
                                <span>Items</span>
                                <span>{cartSummary.itemCount}</span>
                            </div>

                            <div className="mt-4 flex justify-between text-sm text-warm-brown">
                                <span>Subtotal preview</span>
                                <span>{peso(cartSummary.subtotal)}</span>
                            </div>

                            <div className="mt-5 border-t border-rose-gold/15 pt-5">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-warm-brown">
                                    Final amount
                                </p>

                                <p className="mt-2 font-display text-3xl font-semibold text-rose-gold-deep">
                                    {peso(cartSummary.subtotal)}
                                </p>

                                <p className="mt-3 text-[11px] leading-5 text-warm-brown">
                                    This is a subtotal preview. Final tax, shipping, and total
                                    are calculated securely by the server when you place your
                                    order.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => void placeOrder()}
                                disabled={submitting}
                                className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-rose-gold px-5 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-md transition hover:bg-rose-gold-deep disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {submitting ? 'Placing Order...' : 'Place Order'}
                                <PackageCheck className="h-4 w-4" />
                            </button>

                            <button
                                type="button"
                                onClick={() => navigate('/customer/cart')}
                                className="mt-3 w-full rounded-full border border-rose-gold/30 px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep transition hover:bg-blush-soft"
                            >
                                Back to Cart
                            </button>

                            <div className="mt-6 flex items-center justify-center gap-2 border-t border-rose-gold/10 pt-5 text-[10px] uppercase tracking-[0.12em] text-warm-brown">
                                <Sparkles className="h-3.5 w-3.5 text-rose-gold" />
                                Your Glow, Your Beauty, Your Confidence.
                            </div>
                        </aside>
                    </div>
                )}
            </Container>
        </div>
    )
}
