
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    ArrowRight,
    Check,
    CheckCircle2,
    Clock,
    Package,
    RefreshCw,
    ShoppingBag,
    Sparkles,
    Truck,
    XCircle,
} from 'lucide-react'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type Order = {
    id: string
    order_number: string
    status: string
    payment_status: string
    currency: string
    total_amount: number
    placed_at: string
}

const trackingSteps = [
    {
        key: 'placed',
        title: 'Order Placed',
        description: 'Your order has been received.',
        icon: ShoppingBag,
    },
    {
        key: 'paid',
        title: 'Payment Confirmed',
        description: 'Your payment has been confirmed.',
        icon: CheckCircle2,
    },
    {
        key: 'processing',
        title: 'Processing',
        description: 'Your order is being prepared.',
        icon: Package,
    },
    {
        key: 'shipped',
        title: 'Shipped',
        description: 'Your order has been shipped.',
        icon: Truck,
    },
    {
        key: 'completed',
        title: 'Completed',
        description: 'Your order has been completed.',
        icon: Check,
    },
]

function formatMoney(value: number, currency = 'PHP') {
    try {
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: currency || 'PHP',
        }).format(Number(value) || 0)
    } catch {
        return `PHP ${(Number(value) || 0).toFixed(2)}`
    }
}

function formatDate(value: string) {
    return new Date(value).toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

function statusStyle(status: string) {
    const value = status.toLowerCase()

    if (['completed', 'delivered', 'paid'].includes(value)) {
        return 'border-green-200 bg-green-50 text-green-700'
    }

    if (['cancelled', 'failed', 'refunded'].includes(value)) {
        return 'border-red-200 bg-red-50 text-red-700'
    }

    return 'border-amber-200 bg-amber-50 text-amber-800'
}

function formatStatus(status: string) {
    return status.replaceAll('_', ' ')
}

function getTrackingStep(order: Order) {
    const status = order.status.toLowerCase()
    const paymentStatus = order.payment_status.toLowerCase()

    if (['completed', 'delivered'].includes(status)) return 4
    if (status === 'shipped') return 3
    if (status === 'processing') return 2
    if (status === 'paid' || paymentStatus === 'paid') return 1

    return 0
}

function isTerminalOrder(order: Order) {
    return ['cancelled', 'refunded'].includes(order.status.toLowerCase())
}

export function MyOrdersPage() {
    const navigate = useNavigate()
    const { user, handleSessionError } = useAuth()

    const [orders, setOrders] = useState<Order[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState('')
    const [expandedOrders, setExpandedOrders] = useState<string[]>([])

    const loadOrders = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true)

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
                throw new Error('Customer profile not found.')
            }

            const { data, error: ordersError } = await supabase
                .from('sales_orders')
                .select(`
                    id,
                    order_number,
                    status,
                    payment_status,
                    currency,
                    total_amount,
                    placed_at
                `)
                .eq('customer_id', customer.id)
                .eq('channel', 'online')
                .order('placed_at', { ascending: false })

            if (ordersError) throw ordersError

            setOrders((data ?? []) as Order[])
        } catch (err) {
            if (await handleSessionError(err)) return

            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load your orders.',
            )
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [handleSessionError, navigate, user])

    useEffect(() => {
        void loadOrders()
    }, [loadOrders])

    function toggleTracking(orderId: string) {
        setExpandedOrders((current) =>
            current.includes(orderId)
                ? current.filter((id) => id !== orderId)
                : [...current, orderId],
        )
    }

    const pendingOrders = orders.filter((order) =>
        ['pending_payment', 'pending'].includes(order.status.toLowerCase()),
    ).length

    const completedOrders = orders.filter((order) =>
        ['completed', 'delivered'].includes(order.status.toLowerCase()),
    ).length

    if (loading) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <Package className="h-9 w-9 animate-pulse text-rose-gold" />
                <p className="mt-4 font-display text-2xl text-dark-brown">
                    Preparing your orders...
                </p>
                <p className="mt-2 text-sm text-warm-brown">
                    Loading your GLOWELLE purchase history.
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

                    <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
                        <div>
                            <h1 className="font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                                My Orders
                            </h1>

                            <p className="mt-3 max-w-xl text-sm leading-6 text-warm-brown">
                                View your purchases, check your payment status, and track
                                the progress of your GLOWELLE orders.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setRefreshing(true)
                                void loadOrders(false)
                            }}
                            disabled={refreshing}
                            className="inline-flex items-center gap-2 rounded-full border border-rose-gold/30 bg-white px-5 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-rose-gold-deep transition hover:bg-blush-soft disabled:opacity-50"
                        >
                            <RefreshCw
                                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                            />
                            {refreshing ? 'Refreshing...' : 'Refresh Orders'}
                        </button>
                    </div>
                </Container>
            </section>

            <Container className="py-9 sm:py-12">
                {error && (
                    <div
                        role="alert"
                        className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                        {error}
                    </div>
                )}

                <section className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                                Total Orders
                            </p>
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blush-soft">
                                <ShoppingBag className="h-5 w-5 text-rose-gold-deep" />
                            </div>
                        </div>

                        <p className="mt-4 font-display text-4xl font-semibold text-dark-brown">
                            {orders.length}
                        </p>

                        <p className="mt-1 text-xs text-warm-brown">
                            Your online purchases
                        </p>
                    </div>

                    <div className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                                Pending Orders
                            </p>
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50">
                                <Clock className="h-5 w-5 text-amber-700" />
                            </div>
                        </div>

                        <p className="mt-4 font-display text-4xl font-semibold text-amber-700">
                            {pendingOrders}
                        </p>

                        <p className="mt-1 text-xs text-warm-brown">
                            Awaiting payment or confirmation
                        </p>
                    </div>

                    <div className="rounded-[1.5rem] border border-rose-gold/15 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-warm-brown">
                                Completed Orders
                            </p>
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-50">
                                <CheckCircle2 className="h-5 w-5 text-green-700" />
                            </div>
                        </div>

                        <p className="mt-4 font-display text-4xl font-semibold text-green-700">
                            {completedOrders}
                        </p>

                        <p className="mt-1 text-xs text-warm-brown">
                            Successfully completed
                        </p>
                    </div>
                </section>

                <section className="mt-9">
                    <div className="mb-5">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                            Purchase history
                        </p>

                        <h2 className="mt-1 font-display text-3xl font-semibold text-dark-brown">
                            Your Purchases
                        </h2>
                    </div>

                    {orders.length === 0 ? (
                        <div className="rounded-[2rem] border border-rose-gold/20 bg-white px-6 py-16 text-center shadow-sm">
                            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-blush-soft">
                                <ShoppingBag className="h-9 w-9 text-rose-gold" />
                            </div>

                            <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                                Your beauty journey starts here
                            </p>

                            <h3 className="mt-3 font-display text-3xl font-semibold text-dark-brown">
                                No orders yet
                            </h3>

                            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-warm-brown">
                                Your purchases will appear here after you complete checkout.
                                Explore our collection and find your next favorites.
                            </p>

                            <button
                                type="button"
                                onClick={() => navigate('/customer/shop')}
                                className="mt-7 inline-flex items-center gap-2 rounded-full bg-rose-gold px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-white shadow-md transition hover:bg-rose-gold-deep"
                            >
                                Start Shopping
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {orders.map((order) => {
                                const isExpanded = expandedOrders.includes(order.id)
                                const terminal = isTerminalOrder(order)
                                const currentStep = getTrackingStep(order)

                                return (
                                    <article
                                        key={order.id}
                                        className="overflow-hidden rounded-[1.75rem] border border-rose-gold/15 bg-white shadow-sm"
                                    >
                                        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                                            <div className="flex min-w-0 items-start gap-4">
                                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blush-soft">
                                                    <Package className="h-6 w-6 text-rose-gold-deep" />
                                                </div>

                                                <div className="min-w-0">
                                                    <p className="text-[9px] font-semibold uppercase tracking-[0.17em] text-rose-gold-deep">
                                                        Order Number
                                                    </p>

                                                    <h3 className="mt-1 break-all font-display text-xl font-semibold text-dark-brown">
                                                        {order.order_number}
                                                    </h3>

                                                    <p className="mt-1 text-xs text-warm-brown">
                                                        {formatDate(order.placed_at)}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-5 sm:gap-8">
                                                <div>
                                                    <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-warm-brown">
                                                        Order Status
                                                    </p>

                                                    <span
                                                        className={`inline-flex rounded-full border px-3 py-1.5 text-[10px] font-semibold capitalize ${statusStyle(order.status)}`}
                                                    >
                                                        {formatStatus(order.status)}
                                                    </span>
                                                </div>

                                                <div>
                                                    <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-warm-brown">
                                                        Payment
                                                    </p>

                                                    <span
                                                        className={`inline-flex rounded-full border px-3 py-1.5 text-[10px] font-semibold capitalize ${statusStyle(order.payment_status)}`}
                                                    >
                                                        {formatStatus(order.payment_status)}
                                                    </span>
                                                </div>

                                                <div>
                                                    <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.15em] text-warm-brown">
                                                        Order Total
                                                    </p>

                                                    <p className="text-base font-semibold text-dark-brown">
                                                        {formatMoney(
                                                            Number(order.total_amount),
                                                            order.currency,
                                                        )}
                                                    </p>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => toggleTracking(order.id)}
                                                aria-expanded={isExpanded}
                                                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-rose-gold/30 px-5 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-rose-gold-deep transition hover:bg-blush-soft"
                                            >
                                                <Truck className="h-4 w-4" />
                                                {isExpanded ? 'Hide Tracking' : 'Track Order'}
                                                <ArrowRight
                                                    className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                                                />
                                            </button>
                                        </div>

                                        {isExpanded && (
                                            <div className="border-t border-rose-gold/15 bg-gradient-to-br from-blush-soft/50 via-white to-cream/50 px-5 py-6 sm:px-7">
                                                <div className="mb-6">
                                                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-gold-deep">
                                                        Order Tracking
                                                    </p>

                                                    <h4 className="mt-1 font-display text-2xl font-semibold text-dark-brown">
                                                        Your Order Progress
                                                    </h4>
                                                </div>

                                                {terminal ? (
                                                    <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5">
                                                        <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
                                                        <div>
                                                            <p className="font-semibold capitalize text-red-800">
                                                                Order {formatStatus(order.status)}
                                                            </p>
                                                            <p className="mt-1 text-sm leading-6 text-red-700">
                                                                This order is no longer progressing through the normal fulfillment steps.
                                                                Please contact GLOWELLE if you need assistance.
                                                            </p>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="mb-6 rounded-xl border border-rose-gold/15 bg-white/80 p-4">
                                                            <p className="text-sm font-semibold capitalize text-dark-brown">
                                                                Current status: {formatStatus(order.status)}
                                                            </p>
                                                            <p className="mt-1 text-xs leading-5 text-warm-brown">
                                                                Your order progress is updated using the latest order status recorded by GLOWELLE.
                                                            </p>
                                                        </div>

                                                        <div className="space-y-0">
                                                            {trackingSteps.map((step, index) => {
                                                                const Icon = step.icon
                                                                const isComplete = index <= currentStep
                                                                const isCurrent = index === currentStep

                                                                return (
                                                                    <div
                                                                        key={step.key}
                                                                        className="relative flex gap-4 pb-7 last:pb-0"
                                                                    >
                                                                        {index !== trackingSteps.length - 1 && (
                                                                            <div
                                                                                className={`absolute left-[17px] top-9 h-[calc(100%-20px)] w-0.5 ${index < currentStep
                                                                                        ? 'bg-rose-gold'
                                                                                        : 'bg-rose-gold/20'
                                                                                    }`}
                                                                            />
                                                                        )}

                                                                        <div
                                                                            className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${isComplete
                                                                                    ? 'border-rose-gold bg-rose-gold text-white'
                                                                                    : 'border-rose-gold/25 bg-white text-rose-gold/50'
                                                                                }`}
                                                                        >
                                                                            <Icon className="h-4 w-4" />
                                                                        </div>

                                                                        <div className="min-w-0 pt-0.5">
                                                                            <div className="flex flex-wrap items-center gap-2">
                                                                                <p
                                                                                    className={`text-sm font-semibold ${isComplete
                                                                                            ? 'text-dark-brown'
                                                                                            : 'text-warm-brown'
                                                                                        }`}
                                                                                >
                                                                                    {step.title}
                                                                                </p>

                                                                                {isCurrent && (
                                                                                    <span className="rounded-full bg-rose-gold/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-rose-gold-deep">
                                                                                        Current
                                                                                    </span>
                                                                                )}
                                                                            </div>

                                                                            <p className="mt-1 text-xs leading-5 text-warm-brown">
                                                                                {step.description}
                                                                            </p>
                                                                        </div>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </article>
                                )
                            })}
                        </div>
                    )}
                </section>
            </Container>
        </div>
    )
}
