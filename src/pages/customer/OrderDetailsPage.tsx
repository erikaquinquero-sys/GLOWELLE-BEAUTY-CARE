
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
    ArrowLeft,
    CheckCircle2,
    Clock,
    CreditCard,
    MapPin,
    Package,
    Receipt,
    RefreshCw,
    Sparkles,
} from 'lucide-react'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'
import { getSupabaseClient } from '../../lib/supabase'

type Order = {
    id: string
    order_number: string
    status: string
    payment_status: string
    currency: string
    subtotal_amount: number
    discount_amount: number
    tax_amount: number
    shipping_amount: number
    total_amount: number
    notes: string | null
    placed_at: string
    shipping_address_snapshot: Record<string, unknown> | null
    billing_address_snapshot: Record<string, unknown> | null
}

type OrderItem = {
    id: string
    product_name_snapshot: string
    variant_name_snapshot: string
    sku_snapshot: string
    quantity: number
    unit_price: number
    discount_amount: number
    line_total: number | null
}

type Payment = {
    id: string
    payment_method: string
    amount: number
    status: string
    provider_reference: string | null
    paid_at: string | null
    created_at: string
}

type Receipt = {
    id: string
    receipt_number: string
    total_amount: number
    issued_at: string
}

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

function formatDate(value: string) {
    return new Date(value).toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

function readable(value: string) {
    return value.replaceAll('_', ' ')
}

function statusStyle(status: string) {
    const value = status.toLowerCase()

    if (['completed', 'delivered', 'paid', 'succeeded'].includes(value)) {
        return 'border-green-200 bg-green-50 text-green-700'
    }

    if (['cancelled', 'failed', 'refunded', 'rejected'].includes(value)) {
        return 'border-red-200 bg-red-50 text-red-700'
    }

    return 'border-amber-200 bg-amber-50 text-amber-800'
}

function AddressCard({
    title,
    address,
}: {
    title: string
    address: Record<string, unknown> | null
}) {
    if (!address) return null

    const fields = [
        address.recipient_name,
        address.phone,
        address.street_line_1,
        address.street_line_2,
        address.district,
        address.city,
        address.province_state,
        address.postal_code,
        address.country,
    ].filter(
        (value): value is string =>
            typeof value === 'string' && value.trim().length > 0,
    )

    return (
        <section className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blush-soft">
                    <MapPin className="h-5 w-5 text-rose-gold-deep" />
                </div>

                <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                        Delivery Information
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-dark-brown">
                        {title}
                    </h2>
                </div>
            </div>

            {fields.length > 0 ? (
                <div className="mt-5 space-y-1.5 text-sm leading-6 text-warm-brown">
                    {fields.map((field, index) => (
                        <p key={index}>{field}</p>
                    ))}
                </div>
            ) : (
                <p className="mt-4 text-sm text-warm-brown">
                    No address information available.
                </p>
            )}
        </section>
    )
}

export function OrderDetailsPage() {
    const navigate = useNavigate()
    const { orderId } = useParams<{ orderId: string }>()

    const [order, setOrder] = useState<Order | null>(null)
    const [items, setItems] = useState<OrderItem[]>([])
    const [payments, setPayments] = useState<Payment[]>([])
    const [receipts, setReceipts] = useState<Receipt[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState('')

    const loadOrder = useCallback(async () => {
        if (!orderId) {
            setError('Order not found.')
            setLoading(false)
            return
        }

        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data: authData, error: authError } =
                await supabase.auth.getUser()

            if (authError) throw authError

            if (!authData.user) {
                navigate('/login')
                return
            }

            const { data: customer, error: customerError } = await supabase
                .from('customers')
                .select('id')
                .eq('profile_id', authData.user.id)
                .maybeSingle()

            if (customerError) throw customerError
            if (!customer) throw new Error('Customer profile not found.')

            const { data: orderData, error: orderError } = await supabase
                .from('sales_orders')
                .select(`
          id,
          order_number,
          status,
          payment_status,
          currency,
          subtotal_amount,
          discount_amount,
          tax_amount,
          shipping_amount,
          total_amount,
          notes,
          placed_at,
          shipping_address_snapshot,
          billing_address_snapshot
        `)
                .eq('id', orderId)
                .eq('customer_id', customer.id)
                .eq('channel', 'online')
                .maybeSingle()

            if (orderError) throw orderError
            if (!orderData) {
                throw new Error('Order not found or access denied.')
            }

            const [itemsResult, paymentsResult, receiptsResult] =
                await Promise.all([
                    supabase
                        .from('sales_order_items')
                        .select(`
              id,
              product_name_snapshot,
              variant_name_snapshot,
              sku_snapshot,
              quantity,
              unit_price,
              discount_amount,
              line_total
            `)
                        .eq('order_id', orderId),

                    supabase
                        .from('payments')
                        .select(`
              id,
              payment_method,
              amount,
              status,
              provider_reference,
              paid_at,
              created_at
            `)
                        .eq('order_id', orderId)
                        .order('created_at', { ascending: false }),

                    supabase
                        .from('receipts')
                        .select('id, receipt_number, total_amount, issued_at')
                        .eq('order_id', orderId)
                        .order('issued_at', { ascending: false }),
                ])

            if (itemsResult.error) throw itemsResult.error
            if (paymentsResult.error) throw paymentsResult.error
            if (receiptsResult.error) throw receiptsResult.error

            setOrder(orderData as Order)
            setItems((itemsResult.data ?? []) as OrderItem[])
            setPayments((paymentsResult.data ?? []) as Payment[])
            setReceipts((receiptsResult.data ?? []) as Receipt[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load order details.',
            )
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [navigate, orderId])

    useEffect(() => {
        void loadOrder()
    }, [loadOrder])

    if (loading) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <Package className="h-9 w-9 animate-pulse text-rose-gold" />
                <p className="mt-4 font-display text-2xl text-dark-brown">
                    Preparing your order details...
                </p>
                <p className="mt-2 text-sm text-warm-brown">
                    Please wait while we retrieve your purchase information.
                </p>
            </div>
        )
    }

    if (error || !order) {
        return (
            <div className="flex min-h-[60vh] items-center justify-center bg-ivory px-5 py-16">
                <div className="w-full max-w-lg rounded-[2rem] border border-rose-gold/15 bg-white p-8 text-center shadow-sm">
                    <Package className="mx-auto h-10 w-10 text-rose-gold" />

                    <h1 className="mt-5 font-display text-3xl font-semibold text-dark-brown">
                        Order Unavailable
                    </h1>

                    <p className="mt-3 text-sm leading-6 text-red-600">
                        {error || 'Order not found.'}
                    </p>

                    <button
                        type="button"
                        onClick={() => navigate('/customer/orders')}
                        className="mt-7 inline-flex items-center gap-2 rounded-full bg-rose-gold px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-rose-gold-deep"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to My Orders
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-ivory">
            <section className="border-b border-rose-gold/15 bg-gradient-to-r from-blush-soft via-ivory to-cream">
                <Container className="py-9 sm:py-12">
                    <button
                        type="button"
                        onClick={() => navigate('/customer/orders')}
                        className="mb-7 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep transition hover:text-dark-brown"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to My Orders
                    </button>

                    <div className="flex flex-wrap items-end justify-between gap-5">
                        <div>
                            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-rose-gold-deep">
                                <Sparkles className="h-3.5 w-3.5" />
                                {BRAND.name}
                            </p>

                            <h1 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                                Order Details
                            </h1>

                            <p className="mt-3 text-sm text-warm-brown">
                                Order Number: {order.order_number}
                            </p>

                            <p className="mt-1 text-xs text-warm-brown">
                                Placed on {formatDate(order.placed_at)}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setRefreshing(true)
                                void loadOrder()
                            }}
                            disabled={refreshing}
                            className="inline-flex items-center gap-2 rounded-full border border-rose-gold/30 bg-white px-5 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-rose-gold-deep transition hover:bg-blush-soft disabled:opacity-50"
                        >
                            <RefreshCw
                                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                            />
                            {refreshing ? 'Refreshing...' : 'Refresh'}
                        </button>
                    </div>
                </Container>
            </section>

            <Container className="py-9 sm:py-12">
                <section className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-5 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blush-soft">
                                <Package className="h-5 w-5 text-rose-gold-deep" />
                            </div>

                            <div>
                                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                                    Order Status
                                </p>
                                <span
                                    className={`mt-2 inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${statusStyle(order.status)}`}
                                >
                                    {readable(order.status)}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-5 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blush-soft">
                                <CreditCard className="h-5 w-5 text-rose-gold-deep" />
                            </div>

                            <div>
                                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                                    Payment Status
                                </p>
                                <span
                                    className={`mt-2 inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${statusStyle(order.payment_status)}`}
                                >
                                    {readable(order.payment_status)}
                                </span>
                            </div>
                        </div>
                    </div>
                </section>

                <div className="mt-9 grid items-start gap-7 lg:grid-cols-[1fr_350px]">
                    <div className="min-w-0 space-y-6">
                        <section className="overflow-hidden rounded-[1.5rem] border border-rose-gold/15 bg-white shadow-sm">
                            <div className="border-b border-rose-gold/10 bg-gradient-to-r from-blush-soft to-ivory px-6 py-5">
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                    Your Purchase
                                </p>

                                <h2 className="mt-1 font-display text-2xl font-semibold text-dark-brown">
                                    Ordered Products
                                </h2>
                            </div>

                            <div className="divide-y divide-rose-gold/10">
                                {items.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6"
                                    >
                                        <div className="min-w-0">
                                            <h3 className="font-semibold text-dark-brown">
                                                {item.product_name_snapshot}
                                            </h3>

                                            <p className="mt-1 text-sm text-warm-brown">
                                                Variant: {item.variant_name_snapshot}
                                            </p>

                                            <p className="mt-1 text-xs text-warm-brown/70">
                                                SKU: {item.sku_snapshot}
                                            </p>

                                            <p className="mt-3 text-sm text-warm-brown">
                                                {peso(Number(item.unit_price))} × {item.quantity}
                                            </p>
                                        </div>

                                        <p className="shrink-0 font-semibold text-rose-gold-deep">
                                            {peso(
                                                Number(
                                                    item.line_total ??
                                                    Number(item.unit_price) * item.quantity -
                                                    Number(item.discount_amount),
                                                ),
                                            )}
                                        </p>
                                    </div>
                                ))}

                                {items.length === 0 && (
                                    <p className="p-6 text-sm text-warm-brown">
                                        No order items found.
                                    </p>
                                )}
                            </div>
                        </section>

                        <AddressCard
                            title="Shipping Address"
                            address={order.shipping_address_snapshot}
                        />

                        <AddressCard
                            title="Billing Address"
                            address={order.billing_address_snapshot}
                        />

                        <section className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-6 shadow-sm">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blush-soft">
                                    <CreditCard className="h-5 w-5 text-rose-gold-deep" />
                                </div>

                                <div>
                                    <p className="text-[9px] font-semibold uppercase tracking-[0.17em] text-rose-gold-deep">
                                        Transaction Information
                                    </p>

                                    <h2 className="font-display text-xl font-semibold text-dark-brown">
                                        Payment Records
                                    </h2>
                                </div>
                            </div>

                            {payments.length === 0 ? (
                                <div className="mt-5 rounded-xl bg-blush-soft/40 p-5 text-center">
                                    <Clock className="mx-auto h-6 w-6 text-rose-gold" />
                                    <p className="mt-2 text-sm text-warm-brown">
                                        No payment has been recorded yet.
                                    </p>
                                </div>
                            ) : (
                                <div className="mt-5 space-y-3">
                                    {payments.map((payment) => (
                                        <div
                                            key={payment.id}
                                            className="rounded-xl border border-rose-gold/10 bg-ivory/70 p-4"
                                        >
                                            <div className="flex flex-wrap justify-between gap-2">
                                                <p className="font-semibold capitalize text-dark-brown">
                                                    {readable(payment.payment_method)}
                                                </p>

                                                <p className="font-semibold text-rose-gold-deep">
                                                    {peso(Number(payment.amount))}
                                                </p>
                                            </div>

                                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                                <span
                                                    className={`rounded-full border px-3 py-1 text-[10px] font-semibold capitalize ${statusStyle(payment.status)}`}
                                                >
                                                    {readable(payment.status)}
                                                </span>
                                            </div>

                                            {payment.provider_reference && (
                                                <p className="mt-3 break-all text-xs text-warm-brown">
                                                    Reference: {payment.provider_reference}
                                                </p>
                                            )}

                                            {payment.paid_at && (
                                                <p className="mt-2 text-xs text-warm-brown">
                                                    Paid: {formatDate(payment.paid_at)}
                                                </p>
                                            )}

                                            {!payment.paid_at && (
                                                <p className="mt-2 text-xs text-warm-brown">
                                                    Recorded: {formatDate(payment.created_at)}
                                                </p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        <section className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-6 shadow-sm">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blush-soft">
                                    <Receipt className="h-5 w-5 text-rose-gold-deep" />
                                </div>

                                <div>
                                    <p className="text-[9px] font-semibold uppercase tracking-[0.17em] text-rose-gold-deep">
                                        Purchase Documents
                                    </p>

                                    <h2 className="font-display text-xl font-semibold text-dark-brown">
                                        Receipts
                                    </h2>
                                </div>
                            </div>

                            {receipts.length === 0 ? (
                                <p className="mt-5 rounded-xl bg-blush-soft/40 p-5 text-sm text-warm-brown">
                                    No receipt has been issued yet.
                                </p>
                            ) : (
                                <div className="mt-5 space-y-3">
                                    {receipts.map((receipt) => (
                                        <div
                                            key={receipt.id}
                                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-gold/10 bg-ivory/70 p-4"
                                        >
                                            <div>
                                                <p className="font-semibold text-dark-brown">
                                                    {receipt.receipt_number}
                                                </p>

                                                <p className="mt-1 text-xs text-warm-brown">
                                                    {formatDate(receipt.issued_at)}
                                                </p>
                                            </div>

                                            <p className="font-semibold text-rose-gold-deep">
                                                {peso(Number(receipt.total_amount))}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        {order.notes && (
                            <section className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-6 shadow-sm">
                                <p className="text-[9px] font-semibold uppercase tracking-[0.17em] text-rose-gold-deep">
                                    Additional Information
                                </p>

                                <h2 className="mt-1 font-display text-xl font-semibold text-dark-brown">
                                    Order Notes
                                </h2>

                                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-warm-brown">
                                    {order.notes}
                                </p>
                            </section>
                        )}
                    </div>

                    <aside className="h-fit rounded-[1.5rem] border border-rose-gold/20 bg-white p-6 shadow-sm lg:sticky lg:top-24">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blush-soft">
                                <Receipt className="h-5 w-5 text-rose-gold-deep" />
                            </div>

                            <div>
                                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-rose-gold-deep">
                                    Purchase Breakdown
                                </p>

                                <h2 className="font-display text-2xl font-semibold text-dark-brown">
                                    Order Summary
                                </h2>
                            </div>
                        </div>

                        <div className="mt-6 space-y-4 text-sm">
                            <div className="flex justify-between gap-3 text-warm-brown">
                                <span>Subtotal</span>
                                <span className="font-medium text-dark-brown">
                                    {peso(Number(order.subtotal_amount))}
                                </span>
                            </div>

                            <div className="flex justify-between gap-3 text-warm-brown">
                                <span>Discount</span>
                                <span className="font-medium text-dark-brown">
                                    -{peso(Number(order.discount_amount))}
                                </span>
                            </div>

                            <div className="flex justify-between gap-3 text-warm-brown">
                                <span>Tax</span>
                                <span className="font-medium text-dark-brown">
                                    {peso(Number(order.tax_amount))}
                                </span>
                            </div>

                            <div className="flex justify-between gap-3 text-warm-brown">
                                <span>Shipping</span>
                                <span className="font-medium text-dark-brown">
                                    {peso(Number(order.shipping_amount))}
                                </span>
                            </div>

                            <div className="border-t border-rose-gold/15 pt-5">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="font-semibold text-dark-brown">
                                        Total Amount
                                    </span>

                                    <span className="font-display text-2xl font-semibold text-rose-gold-deep">
                                        {peso(Number(order.total_amount))}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="mt-6 rounded-xl bg-blush-soft/60 p-4">
                            <div className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-rose-gold-deep" />

                                <p className="text-xs leading-5 text-warm-brown">
                                    Your order information is retrieved from your GLOWELLE
                                    account.
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => navigate('/customer/orders')}
                            className="mt-5 w-full rounded-full border border-rose-gold/30 px-5 py-3 text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep transition hover:bg-blush-soft"
                        >
                            Back to My Orders
                        </button>
                    </aside>
                </div>
            </Container>
        </div>
    )
}
