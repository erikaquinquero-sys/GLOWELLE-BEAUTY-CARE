
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type SalesOrder = {
    id: string
    order_number: string
    channel: string
    status: string
    payment_status: string
    currency: string
    subtotal_amount: number
    discount_amount: number
    tax_amount: number
    shipping_amount: number
    total_amount: number
    placed_at: string
}

type Payment = {
    id: string
    order_id: string
    payment_method: string
    amount: number
    status: string
    paid_at: string | null
}

type InventoryItem = {
    id: string
    variant_id: string
    quantity_on_hand: number
    quantity_reserved: number
    reorder_level: number
    average_cost: number
}

type DateRange = 'all' | 'today' | 'week' | 'month' | 'year'

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

function formatDate(value: string) {
    return new Date(value).toLocaleDateString('en-PH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    })
}

function isWithinRange(value: string, range: DateRange) {
    if (range === 'all') return true

    const date = new Date(value)
    const now = new Date()
    const start = new Date(now)

    if (range === 'today') {
        start.setHours(0, 0, 0, 0)
    } else if (range === 'week') {
        start.setDate(now.getDate() - 6)
        start.setHours(0, 0, 0, 0)
    } else if (range === 'month') {
        start.setDate(1)
        start.setHours(0, 0, 0, 0)
    } else {
        start.setMonth(0, 1)
        start.setHours(0, 0, 0, 0)
    }

    return date >= start && date <= now
}

export function ReportsPage() {
    const [orders, setOrders] = useState<SalesOrder[]>([])
    const [payments, setPayments] = useState<Payment[]>([])
    const [inventory, setInventory] = useState<InventoryItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [range, setRange] = useState<DateRange>('month')

    const loadReports = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [ordersResult, paymentsResult, inventoryResult] =
                await Promise.all([
                    supabase
                        .from('sales_orders')
                        .select(`
                            id,
                            order_number,
                            channel,
                            status,
                            payment_status,
                            currency,
                            subtotal_amount,
                            discount_amount,
                            tax_amount,
                            shipping_amount,
                            total_amount,
                            placed_at
                        `)
                        .order('placed_at', { ascending: false }),

                    supabase
                        .from('payments')
                        .select('id, order_id, payment_method, amount, status, paid_at')
                        .order('created_at', { ascending: false }),

                    supabase
                        .from('inventory_items')
                        .select(`
                            id,
                            variant_id,
                            quantity_on_hand,
                            quantity_reserved,
                            reorder_level,
                            average_cost
                        `),
                ])

            if (ordersResult.error) throw ordersResult.error
            if (paymentsResult.error) throw paymentsResult.error
            if (inventoryResult.error) throw inventoryResult.error

            setOrders((ordersResult.data ?? []) as SalesOrder[])
            setPayments((paymentsResult.data ?? []) as Payment[])
            setInventory((inventoryResult.data ?? []) as InventoryItem[])
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load reports.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadReports()
    }, [loadReports])

    const report = useMemo(() => {
        const filteredOrders = orders.filter((order) =>
            isWithinRange(order.placed_at, range),
        )

        const paidOrders = filteredOrders.filter(
            (order) => order.payment_status === 'paid',
        )

        const unpaidOrders = filteredOrders.filter(
            (order) => order.payment_status === 'unpaid',
        )

        const cancelledOrders = filteredOrders.filter(
            (order) => order.status === 'cancelled',
        )

        const paidOrderIds = new Set(paidOrders.map((order) => order.id))

        const filteredPayments = payments.filter(
            (payment) =>
                paidOrderIds.has(payment.order_id) &&
                payment.status === 'captured',
        )

        const totalSales = paidOrders.reduce(
            (sum, order) => sum + Number(order.total_amount),
            0,
        )

        const onlineOrders = filteredOrders.filter(
            (order) => order.channel === 'online',
        ).length

        const posOrders = filteredOrders.filter(
            (order) => order.channel === 'pos',
        ).length

        const paymentMethods = filteredPayments.reduce<Record<string, number>>(
            (result, payment) => {
                const method = payment.payment_method
                result[method] = (result[method] ?? 0) + Number(payment.amount)
                return result
            },
            {},
        )

        const lowStockItems = inventory.filter(
            (item) =>
                item.quantity_on_hand - item.quantity_reserved <= item.reorder_level,
        )

        const availableUnits = inventory.reduce(
            (sum, item) =>
                sum + item.quantity_on_hand - item.quantity_reserved,
            0,
        )

        const inventoryCostValue = inventory.reduce(
            (sum, item) =>
                sum + item.quantity_on_hand * Number(item.average_cost),
            0,
        )

        return {
            filteredOrders,
            paidOrders,
            unpaidOrders,
            cancelledOrders,
            totalSales,
            onlineOrders,
            posOrders,
            paymentMethods,
            lowStockItems,
            availableUnits,
            inventoryCostValue,
        }
    }, [orders, payments, inventory, range])

    const recentOrders = report.filteredOrders.slice(0, 10)

    const paymentMethodNames: Record<string, string> = {
        cash: 'Cash',
        gcash: 'GCash',
        maya: 'Maya',
        card: 'Card',
    }

    function downloadCsv() {
        const headers = [
            'Order Number',
            'Channel',
            'Order Status',
            'Payment Status',
            'Currency',
            'Subtotal',
            'Discount',
            'Tax',
            'Shipping',
            'Total',
            'Date',
        ]

        const rows = report.filteredOrders.map((order) => [
            order.order_number,
            order.channel,
            order.status,
            order.payment_status,
            order.currency,
            order.subtotal_amount,
            order.discount_amount,
            order.tax_amount,
            order.shipping_amount,
            order.total_amount,
            order.placed_at,
        ])

        const csv = [headers, ...rows]
            .map((row) =>
                row
                    .map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`)
                    .join(','),
            )
            .join('\n')

        const blob = new Blob([csv], {
            type: 'text/csv;charset=utf-8;',
        })

        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')

        link.href = url
        link.download = `glowelle-sales-report-${new Date().toISOString().slice(0, 10)}.csv`

        document.body.appendChild(link)
        link.click()
        link.remove()
        URL.revokeObjectURL(url)
    }

    const onlinePercentage = report.filteredOrders.length
        ? (report.onlineOrders / report.filteredOrders.length) * 100
        : 0

    const posPercentage = report.filteredOrders.length
        ? (report.posOrders / report.filteredOrders.length) * 100
        : 0

    return (
        <div className="beauty-page space-y-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                    <p className="beauty-eyebrow">Administration</p>
                    <h1 className="beauty-heading mt-1 text-3xl">
                        Reports & Analytics
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        Monitor sales, orders, payments, and inventory performance.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={downloadCsv}
                        disabled={loading || report.filteredOrders.length === 0}
                        className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Export Orders CSV
                    </button>

                    <button
                        type="button"
                        onClick={() => void loadReports()}
                        disabled={loading}
                        className="beauty-button-outline disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {loading ? 'Refreshing...' : 'Refresh'}
                    </button>
                </div>
            </div>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <div className="flex items-center justify-between gap-3">
                        <p>{error}</p>
                        <button
                            type="button"
                            onClick={() => setError('')}
                            className="font-semibold underline"
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            )}

            <div className="beauty-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="font-semibold text-stone-800">
                        Reporting Period
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Select the period for your sales and order reports.
                    </p>
                </div>

                <select
                    value={range}
                    onChange={(event) => setRange(event.target.value as DateRange)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100 sm:w-56"
                >
                    <option value="today">Today</option>
                    <option value="week">Last 7 Days</option>
                    <option value="month">This Month</option>
                    <option value="year">This Year</option>
                    <option value="all">All Records</option>
                </select>
            </div>

            {loading ? (
                <div className="beauty-card p-8 text-center text-sm text-stone-500">
                    Loading reports...
                </div>
            ) : (
                <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="beauty-card p-5">
                            <p className="text-sm font-medium text-stone-500">
                                Paid Sales
                            </p>
                            <p className="mt-3 text-2xl font-semibold text-stone-800">
                                {peso(report.totalSales)}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                Total value of paid orders
                            </p>
                        </div>

                        <div className="beauty-card p-5">
                            <p className="text-sm font-medium text-stone-500">
                                Paid Orders
                            </p>
                            <p className="mt-3 text-3xl font-semibold text-stone-800">
                                {report.paidOrders.length}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                Successfully paid orders
                            </p>
                        </div>

                        <div className="beauty-card p-5">
                            <p className="text-sm font-medium text-stone-500">
                                Unpaid Orders
                            </p>
                            <p className="mt-3 text-3xl font-semibold text-stone-800">
                                {report.unpaidOrders.length}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                Orders awaiting payment
                            </p>
                        </div>

                        <div className="beauty-card p-5">
                            <p className="text-sm font-medium text-stone-500">
                                Cancelled Orders
                            </p>
                            <p className="mt-3 text-3xl font-semibold text-stone-800">
                                {report.cancelledOrders.length}
                            </p>
                            <p className="mt-2 text-xs text-stone-400">
                                Cancelled orders in this period
                            </p>
                        </div>
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                        <section className="beauty-card p-5 sm:p-6">
                            <div>
                                <p className="beauty-eyebrow">Sales Breakdown</p>
                                <h2 className="mt-1 text-lg font-semibold text-stone-800">
                                    Order Channels
                                </h2>
                                <p className="mt-1 text-sm text-stone-400">
                                    Online and POS order distribution.
                                </p>
                            </div>

                            <div className="mt-7 space-y-6">
                                <div>
                                    <div className="flex justify-between text-sm">
                                        <span className="font-medium text-stone-600">
                                            Online Orders
                                        </span>
                                        <strong className="text-stone-800">
                                            {report.onlineOrders}
                                        </strong>
                                    </div>

                                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-rose-50">
                                        <div
                                            className="h-full rounded-full bg-rose-400 transition-all"
                                            style={{ width: `${onlinePercentage}%` }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between text-sm">
                                        <span className="font-medium text-stone-600">
                                            POS Orders
                                        </span>
                                        <strong className="text-stone-800">
                                            {report.posOrders}
                                        </strong>
                                    </div>

                                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-rose-50">
                                        <div
                                            className="h-full rounded-full bg-stone-400 transition-all"
                                            style={{ width: `${posPercentage}%` }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <p className="mt-6 text-xs text-stone-400">
                                Based on orders placed during the selected reporting period.
                            </p>
                        </section>

                        <section className="beauty-card p-5 sm:p-6">
                            <div>
                                <p className="beauty-eyebrow">Payment Breakdown</p>
                                <h2 className="mt-1 text-lg font-semibold text-stone-800">
                                    Captured Payments by Method
                                </h2>
                                <p className="mt-1 text-sm text-stone-400">
                                    Payment amounts grouped by payment method.
                                </p>
                            </div>

                            {Object.keys(report.paymentMethods).length === 0 ? (
                                <div className="mt-6 rounded-xl bg-rose-50/60 p-5 text-center text-sm text-stone-500">
                                    No captured payments in this period.
                                </div>
                            ) : (
                                <div className="mt-5 space-y-4">
                                    {Object.entries(report.paymentMethods).map(
                                        ([method, amount]) => (
                                            <div
                                                key={method}
                                                className="flex items-center justify-between gap-4 border-b border-stone-100 pb-3 text-sm"
                                            >
                                                <span className="font-medium text-stone-600">
                                                    {paymentMethodNames[method] ?? method}
                                                </span>
                                                <strong className="text-stone-800">
                                                    {peso(amount)}
                                                </strong>
                                            </div>
                                        ),
                                    )}
                                </div>
                            )}

                            <p className="mt-5 text-xs text-stone-400">
                                Captured payments linked to paid orders in the selected period.
                            </p>
                        </section>
                    </div>

                    <section className="beauty-card p-5 sm:p-6">
                        <div>
                            <p className="beauty-eyebrow">Stock Summary</p>
                            <h2 className="mt-1 text-lg font-semibold text-stone-800">
                                Inventory Overview
                            </h2>
                            <p className="mt-1 text-sm text-stone-400">
                                Current inventory levels and estimated stock cost.
                            </p>
                        </div>

                        <div className="mt-5 grid gap-4 sm:grid-cols-3">
                            <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-4">
                                <p className="text-sm text-stone-500">
                                    Available Units
                                </p>
                                <p className="mt-2 text-2xl font-semibold text-stone-800">
                                    {report.availableUnits.toLocaleString()}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-4">
                                <p className="text-sm text-stone-500">
                                    Low Stock Variants
                                </p>
                                <p className="mt-2 text-2xl font-semibold text-stone-800">
                                    {report.lowStockItems.length}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-4">
                                <p className="text-sm text-stone-500">
                                    Inventory Cost Value
                                </p>
                                <p className="mt-2 text-2xl font-semibold text-stone-800">
                                    {peso(report.inventoryCostValue)}
                                </p>
                            </div>
                        </div>

                        <p className="mt-5 text-xs text-stone-400">
                            Inventory figures use current stock records, not historical stock levels.
                            Cost value is based on recorded average costs.
                        </p>
                    </section>

                    <section className="beauty-card overflow-hidden">
                        <div className="border-b border-stone-100 p-5 sm:p-6">
                            <p className="beauty-eyebrow">Order Activity</p>
                            <h2 className="mt-1 text-lg font-semibold text-stone-800">
                                Recent Orders
                            </h2>
                            <p className="mt-1 text-sm text-stone-400">
                                Latest 10 orders within the selected reporting period.
                            </p>
                        </div>

                        {recentOrders.length === 0 ? (
                            <p className="p-8 text-center text-sm text-stone-500">
                                No orders found for this period.
                            </p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[800px] text-left text-sm">
                                    <thead className="bg-rose-50/70 text-xs uppercase tracking-wide text-stone-500">
                                        <tr>
                                            <th className="px-5 py-4">Order Number</th>
                                            <th className="px-5 py-4">Channel</th>
                                            <th className="px-5 py-4">Order Status</th>
                                            <th className="px-5 py-4">Payment Status</th>
                                            <th className="px-5 py-4">Total</th>
                                            <th className="px-5 py-4">Date</th>
                                        </tr>
                                    </thead>

                                    <tbody className="divide-y divide-stone-100">
                                        {recentOrders.map((order) => (
                                            <tr
                                                key={order.id}
                                                className="transition hover:bg-rose-50/30"
                                            >
                                                <td className="px-5 py-4 font-semibold text-stone-800">
                                                    {order.order_number}
                                                </td>

                                                <td className="px-5 py-4">
                                                    <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-medium capitalize text-rose-700">
                                                        {order.channel}
                                                    </span>
                                                </td>

                                                <td className="px-5 py-4 capitalize text-stone-600">
                                                    {order.status.replaceAll('_', ' ')}
                                                </td>

                                                <td className="px-5 py-4 capitalize text-stone-600">
                                                    {order.payment_status.replaceAll('_', ' ')}
                                                </td>

                                                <td className="px-5 py-4 font-medium text-stone-800">
                                                    {peso(Number(order.total_amount))}
                                                </td>

                                                <td className="px-5 py-4 text-stone-500">
                                                    {formatDate(order.placed_at)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </>
            )}
        </div>
    )
}
