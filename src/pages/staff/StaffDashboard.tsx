
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    ArrowRight,
    AlertTriangle,
    CalendarDays,
    CheckCircle2,
    ClipboardList,
    Clock3,
    Package,
    RefreshCw,
    ShoppingCart,
    UserRound,
    Wallet,
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type SalesOrder = {
    id: string
    order_number: string
    channel: 'online' | 'pos'
    status: string
    payment_status: string
    total_amount: number
    currency: string
    placed_at: string
}

type InventoryItem = {
    id: string
    variant_id: string
    quantity_on_hand: number
    quantity_reserved: number
    reorder_level: number
    product_variants: {
        sku: string
        variant_name: string
        products: {
            name: string
        } | null
    } | null
}

const quickActions = [
    {
        title: 'Manage Orders',
        description: 'View and process customer orders.',
        path: '/staff/orders',
        icon: ClipboardList,
    },
    {
        title: 'Point of Sale',
        description: 'Process in-store customer transactions.',
        path: '/staff/pos',
        icon: ShoppingCart,
    },
    {
        title: 'Inventory',
        description: 'Check available stock and stock levels.',
        path: '/staff/inventory',
        icon: Package,
    },
    {
        title: 'My Account',
        description: 'View your staff account information.',
        path: '/staff/account',
        icon: UserRound,
    },
]

function formatMoney(value: number, currency = 'PHP') {
    try {
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency,
        }).format(Number(value) || 0)
    } catch {
        return `${currency} ${(Number(value) || 0).toFixed(2)}`
    }
}

function formatStatus(value: string) {
    return value.replaceAll('_', ' ')
}

function formatDate(value: string) {
    return new Date(value).toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

function getTodayRange() {
    const now = new Date()

    const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
    )

    const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
    )

    return {
        start: start.toISOString(),
        end: end.toISOString(),
    }
}

function getSalesDisplay(orders: SalesOrder[]) {
    const totals = new Map<string, number>()

    orders
        .filter((order) => order.payment_status === 'paid')
        .forEach((order) => {
            const currency = order.currency || 'PHP'
            const amount = Number(order.total_amount) || 0

            totals.set(
                currency,
                (totals.get(currency) ?? 0) + amount,
            )
        })

    if (totals.size === 0) {
        return formatMoney(0, 'PHP')
    }

    return Array.from(totals.entries())
        .map(([currency, amount]) => formatMoney(amount, currency))
        .join(' / ')
}

export function StaffDashboard() {
    const navigate = useNavigate()
    const { profile, signOut, handleSessionError } = useAuth()

    const [todayOrders, setTodayOrders] = useState<SalesOrder[]>([])
    const [recentOrders, setRecentOrders] = useState<SalesOrder[]>([])
    const [inventory, setInventory] = useState<InventoryItem[]>([])

    const [pendingPaymentCount, setPendingPaymentCount] = useState(0)
    const [awaitingProcessingCount, setAwaitingProcessingCount] = useState(0)

    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState('')
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

    const loadDashboard = useCallback(async (showLoader = true) => {
        if (showLoader) {
            setLoading(true)
        } else {
            setRefreshing(true)
        }

        setError('')

        try {
            const supabase = getSupabaseClient()
            const { start, end } = getTodayRange()

            const [
                todayResult,
                recentResult,
                inventoryResult,
                pendingResult,
                processingResult,
            ] = await Promise.all([
                supabase
                    .from('sales_orders')
                    .select(`
                        id,
                        order_number,
                        channel,
                        status,
                        payment_status,
                        total_amount,
                        currency,
                        placed_at
                    `)
                    .gte('placed_at', start)
                    .lt('placed_at', end)
                    .order('placed_at', { ascending: false }),

                supabase
                    .from('sales_orders')
                    .select(`
                        id,
                        order_number,
                        channel,
                        status,
                        payment_status,
                        total_amount,
                        currency,
                        placed_at
                    `)
                    .order('placed_at', { ascending: false })
                    .limit(6),

                supabase
                    .from('inventory_items')
                    .select(`
                        id,
                        variant_id,
                        quantity_on_hand,
                        quantity_reserved,
                        reorder_level,
                        product_variants (
                            sku,
                            variant_name,
                            products (
                                name
                            )
                        )
                    `)
                    .order('updated_at', { ascending: false }),

                supabase
                    .from('sales_orders')
                    .select('id', { count: 'exact', head: true })
                    .eq('status', 'pending_payment')
                    .eq('payment_status', 'unpaid'),

                supabase
                    .from('sales_orders')
                    .select('id', { count: 'exact', head: true })
                    .eq('status', 'paid')
                    .eq('payment_status', 'paid'),
            ])

            if (todayResult.error) throw todayResult.error
            if (recentResult.error) throw recentResult.error
            if (inventoryResult.error) throw inventoryResult.error
            if (pendingResult.error) throw pendingResult.error
            if (processingResult.error) throw processingResult.error

            setTodayOrders((todayResult.data ?? []) as SalesOrder[])
            setRecentOrders((recentResult.data ?? []) as SalesOrder[])
            setInventory(
                (inventoryResult.data ?? []) as unknown as InventoryItem[],
            )

            setPendingPaymentCount(pendingResult.count ?? 0)
            setAwaitingProcessingCount(processingResult.count ?? 0)
            setLastUpdated(new Date())
        } catch (err) {
            if (await handleSessionError(err)) return

            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load dashboard information.',
            )
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [handleSessionError])

    useEffect(() => {
        void loadDashboard()
    }, [loadDashboard])

    async function handleSignOut() {
        try {
            await signOut()
            navigate('/staff/login', { replace: true })
        } catch (err) {
            console.error('Sign out failed:', err)
            setError('Unable to sign out. Please try again.')
        }
    }

    const paidTodayOrders = todayOrders.filter(
        (order) => order.payment_status === 'paid',
    )

    const onlineTodayCount = todayOrders.filter(
        (order) => order.channel === 'online',
    ).length

    const posTodayCount = todayOrders.filter(
        (order) => order.channel === 'pos',
    ).length

    const lowStockItems = inventory.filter(
        (item) =>
            item.quantity_on_hand - item.quantity_reserved <=
            item.reorder_level,
    )

    const salesDisplay = getSalesDisplay(todayOrders)

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#fff8f5]">
                <div className="text-center">
                    <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#efdcd6] border-t-[#a97878]" />
                    <p className="mt-4 text-sm text-stone-500">
                        Loading your staff dashboard...
                    </p>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#fff8f5]">
            <header className="border-b border-[#f0ded8] bg-white px-5 py-5 sm:px-8">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-wide text-[#9b6868]">
                            GLOWELLE
                        </h1>
                        <p className="text-xs tracking-widest text-[#a98b80]">
                            STAFF PORTAL
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={handleSignOut}
                        className="rounded-lg border border-[#a97878] px-4 py-2 text-sm font-semibold text-[#a97878] transition hover:bg-[#fff1ed]"
                    >
                        Sign Out
                    </button>
                </div>
            </header>

            <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
                <section className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-bold tracking-[0.25em] text-[#a97878]">
                            STAFF MEMBER
                        </p>

                        <h2 className="mt-2 text-3xl font-semibold text-[#513d38]">
                            Welcome, {profile?.full_name || 'Staff Member'}!
                        </h2>

                        <p className="mt-2 text-sm text-[#8b7770]">
                            Here is your GLOWELLE business overview for today.
                        </p>

                        {lastUpdated && (
                            <p className="mt-2 text-xs text-stone-400">
                                Last updated: {lastUpdated.toLocaleTimeString('en-PH')}
                            </p>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => void loadDashboard(false)}
                        disabled={refreshing}
                        className="flex items-center gap-2 rounded-xl border border-[#e8d2ca] bg-white px-4 py-3 text-sm font-semibold text-[#a97878] transition hover:bg-[#fff1ed] disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={refreshing ? 'animate-spin' : ''}
                        />
                        {refreshing ? 'Refreshing...' : 'Refresh Dashboard'}
                    </button>
                </section>

                {error && (
                    <div
                        role="alert"
                        className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                        <AlertTriangle size={19} className="mt-0.5 shrink-0" />
                        <div>
                            <p className="font-semibold">
                                Dashboard data could not be loaded.
                            </p>
                            <p className="mt-1">{error}</p>
                        </div>
                    </div>
                )}

                <section className="mt-8 overflow-hidden rounded-[26px] border border-[#e7c9c1] bg-gradient-to-r from-[#f2d8d2] via-[#f8e9e3] to-[#f4e7d9] px-6 py-8 shadow-sm sm:px-9">
                    <p className="text-xs font-bold tracking-[0.25em] text-[#a46d62]">
                        ✧ YOUR BEAUTY BUSINESS ✧
                    </p>

                    <h3 className="mt-3 font-display text-3xl font-semibold leading-tight text-[#543b34] sm:text-4xl">
                        Your Glow, Your Beauty, Your Confidence.
                    </h3>

                    <p className="mt-3 max-w-2xl text-sm leading-7 text-[#80635a]">
                        Manage your daily store operations, assist customers,
                        process transactions, and keep track of your inventory
                        from one workspace.
                    </p>
                </section>

                <section className="mt-9">
                    <div className="mb-5 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-bold tracking-[0.2em] text-[#b18479]">
                                BUSINESS OVERVIEW
                            </p>
                            <h3 className="mt-1 text-xl font-semibold text-[#49332d]">
                                Today's Performance
                            </h3>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-stone-500">
                            <CalendarDays size={15} />
                            {new Date().toLocaleDateString('en-PH', {
                                dateStyle: 'medium',
                            })}
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-2xl border border-[#ead8d1] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">
                                    Today's Paid Sales
                                </span>
                                <span className="rounded-xl bg-[#fff1ed] p-3 text-[#a97878]">
                                    <Wallet size={21} />
                                </span>
                            </div>
                            <p className="mt-4 break-words text-2xl font-bold text-[#513d38]">
                                {salesDisplay}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                {paidTodayOrders.length} paid orders today
                            </p>
                        </div>

                        <div className="rounded-2xl border border-[#ead8d1] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">
                                    Today's Orders
                                </span>
                                <span className="rounded-xl bg-blue-50 p-3 text-blue-600">
                                    <ClipboardList size={21} />
                                </span>
                            </div>
                            <p className="mt-4 text-3xl font-bold text-[#513d38]">
                                {todayOrders.length}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                {onlineTodayCount} online · {posTodayCount} POS
                            </p>
                        </div>

                        <div className="rounded-2xl border border-[#ead8d1] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">
                                    Pending Payments
                                </span>
                                <span className="rounded-xl bg-amber-50 p-3 text-amber-600">
                                    <Clock3 size={21} />
                                </span>
                            </div>
                            <p className="mt-4 text-3xl font-bold text-amber-600">
                                {pendingPaymentCount}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                Orders awaiting payment
                            </p>
                        </div>

                        <div className="rounded-2xl border border-[#ead8d1] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-stone-500">
                                    Awaiting Processing
                                </span>
                                <span className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                                    <CheckCircle2 size={21} />
                                </span>
                            </div>
                            <p className="mt-4 text-3xl font-bold text-emerald-600">
                                {awaitingProcessingCount}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                Paid orders not yet processed
                            </p>
                        </div>
                    </div>
                </section>

                <section className="mt-9 grid gap-6 lg:grid-cols-2">
                    <div className="rounded-2xl border border-[#ead8d1] bg-white p-5 shadow-sm sm:p-6">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="text-xs font-bold tracking-[0.2em] text-[#b18479]">
                                    STOCK MONITORING
                                </p>
                                <h3 className="mt-1 text-xl font-semibold text-[#49332d]">
                                    Low Stock Alerts
                                </h3>
                            </div>

                            <span className="rounded-xl bg-amber-50 p-3 text-amber-600">
                                <Package size={22} />
                            </span>
                        </div>

                        <div className="mt-5 flex items-end gap-2">
                            <span className="text-3xl font-bold text-amber-600">
                                {lowStockItems.length}
                            </span>
                            <span className="pb-1 text-sm text-stone-500">
                                variants need attention
                            </span>
                        </div>

                        {lowStockItems.length > 0 ? (
                            <div className="mt-5 space-y-3">
                                {lowStockItems.slice(0, 5).map((item) => {
                                    const available =
                                        item.quantity_on_hand -
                                        item.quantity_reserved

                                    return (
                                        <div
                                            key={item.id}
                                            className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3 last:border-0"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-stone-700">
                                                    {item.product_variants?.products?.name ?? 'Product'}
                                                </p>
                                                <p className="mt-1 truncate text-xs text-stone-400">
                                                    {item.product_variants?.variant_name ?? 'Variant'}
                                                    {' · '}
                                                    {item.product_variants?.sku ?? 'No SKU'}
                                                </p>
                                            </div>

                                            <span className="shrink-0 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                                                {available} available
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        ) : (
                            <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">
                                All inventory variants are above their reorder levels.
                            </p>
                        )}

                        {lowStockItems.length > 5 && (
                            <p className="mt-3 text-xs text-stone-400">
                                And {lowStockItems.length - 5} more low-stock variants.
                            </p>
                        )}

                        <button
                            type="button"
                            onClick={() => navigate('/staff/inventory')}
                            className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#a97878] hover:text-[#805454]"
                        >
                            View Inventory <ArrowRight size={16} />
                        </button>
                    </div>

                    <div className="rounded-2xl border border-[#ead8d1] bg-white p-5 shadow-sm sm:p-6">
                        <div>
                            <p className="text-xs font-bold tracking-[0.2em] text-[#b18479]">
                                QUICK ACCESS
                            </p>
                            <h3 className="mt-1 text-xl font-semibold text-[#49332d]">
                                Staff Workspace
                            </h3>
                            <p className="mt-1 text-sm text-stone-500">
                                Open your assigned business operations.
                            </p>
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                            {quickActions.map((action) => {
                                const Icon = action.icon

                                return (
                                    <button
                                        key={action.path}
                                        type="button"
                                        onClick={() => navigate(action.path)}
                                        className="group rounded-xl border border-[#f0ded8] bg-[#fffaf8] p-4 text-left transition hover:-translate-y-0.5 hover:border-[#c99b91] hover:bg-[#fff1ed]"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="rounded-lg bg-white p-2 text-[#a97878] shadow-sm">
                                                <Icon size={20} />
                                            </span>
                                            <ArrowRight
                                                size={17}
                                                className="text-[#b18479] transition group-hover:translate-x-1"
                                            />
                                        </div>

                                        <p className="mt-3 font-semibold text-[#513d38]">
                                            {action.title}
                                        </p>
                                        <p className="mt-1 text-xs leading-5 text-stone-500">
                                            {action.description}
                                        </p>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                </section>

                <section className="mt-9 overflow-hidden rounded-2xl border border-[#ead8d1] bg-white shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 p-5 sm:px-6">
                        <div>
                            <p className="text-xs font-bold tracking-[0.2em] text-[#b18479]">
                                LATEST ACTIVITY
                            </p>
                            <h3 className="mt-1 text-xl font-semibold text-[#49332d]">
                                Recent Transactions
                            </h3>
                        </div>

                        <button
                            type="button"
                            onClick={() => navigate('/staff/orders')}
                            className="flex items-center gap-2 text-sm font-semibold text-[#a97878] hover:text-[#805454]"
                        >
                            View All Orders <ArrowRight size={16} />
                        </button>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-sm">
                            <thead className="bg-[#fff5f3] text-stone-600">
                                <tr>
                                    <th className="px-5 py-4">Order Number</th>
                                    <th className="px-5 py-4">Channel</th>
                                    <th className="px-5 py-4">Date</th>
                                    <th className="px-5 py-4">Total</th>
                                    <th className="px-5 py-4">Payment</th>
                                    <th className="px-5 py-4">Status</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {recentOrders.map((order) => (
                                    <tr key={order.id} className="hover:bg-[#fffaf8]">
                                        <td className="px-5 py-4 font-semibold text-stone-800">
                                            {order.order_number}
                                        </td>

                                        <td className="px-5 py-4">
                                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${order.channel === 'online'
                                                    ? 'bg-blue-50 text-blue-700'
                                                    : 'bg-emerald-50 text-emerald-700'
                                                }`}>
                                                {order.channel.toUpperCase()}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4 text-stone-500">
                                            {formatDate(order.placed_at)}
                                        </td>

                                        <td className="px-5 py-4 font-medium text-stone-800">
                                            {formatMoney(
                                                Number(order.total_amount),
                                                order.currency,
                                            )}
                                        </td>

                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {formatStatus(order.payment_status)}
                                        </td>

                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {formatStatus(order.status)}
                                        </td>
                                    </tr>
                                ))}

                                {recentOrders.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-12 text-center text-stone-500"
                                        >
                                            No transactions have been recorded yet.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                <footer className="mt-10 border-t border-[#ead8d1] py-7 text-center">
                    <p className="font-display text-xl italic text-[#a77a70]">
                        Your Glow, Your Beauty, Your Confidence.
                    </p>
                    <p className="mt-2 text-[10px] tracking-[0.2em] text-[#ad9289]">
                        GLOWELLE BEAUTY & CARE
                    </p>
                </footer>
            </main>
        </div>
    )
}
