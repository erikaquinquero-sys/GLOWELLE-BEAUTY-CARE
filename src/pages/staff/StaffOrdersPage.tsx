
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSupabaseClient } from '../../lib/supabase'

type Order = {
    id: string
    order_number: string
    channel: string
    status: string
    payment_status: string
    total_amount: number
    currency: string
    placed_at: string
    customer_id: string | null
}

const statuses = [
    'confirmed',
    'processing',
    'ready_for_pickup',
    'completed',
    'cancelled',
] as const

function formatMoney(value: number, currency = 'PHP') {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency,
    }).format(Number(value) || 0)
}

function formatStatus(value: string) {
    return value.replaceAll('_', ' ')
}

export function StaffOrdersPage() {
    const navigate = useNavigate()
    const [orders, setOrders] = useState<Order[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [updatingId, setUpdatingId] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')

    const loadOrders = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('sales_orders')
                .select(`
                    id,
                    order_number,
                    channel,
                    status,
                    payment_status,
                    total_amount,
                    currency,
                    placed_at,
                    customer_id
                `)
                .order('placed_at', { ascending: false })

            if (queryError) throw queryError

            setOrders((data ?? []) as Order[])
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load orders.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadOrders()
    }, [loadOrders])

    async function updateStatus(order: Order, newStatus: string) {
        if (newStatus === order.status) return

        const confirmed = window.confirm(
            `Update order ${order.order_number} to ${formatStatus(newStatus)}?`,
        )

        if (!confirmed) return

        setUpdatingId(order.id)
        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { error: updateError } = await supabase.rpc(
                'update_online_order_status',
                {
                    p_order_id: order.id,
                    p_new_status: newStatus,
                },
            )

            if (updateError) throw updateError

            setMessage(`Order ${order.order_number} status updated.`)
            await loadOrders()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update order status.',
            )
        } finally {
            setUpdatingId(null)
        }
    }

    const filteredOrders = orders.filter((order) => {
        const matchesSearch = order.order_number
            .toLowerCase()
            .includes(search.toLowerCase())

        const matchesStatus =
            statusFilter === 'all' || order.status === statusFilter

        return matchesSearch && matchesStatus
    })

    if (loading) {
        return (
            <div className="min-h-screen bg-[#fffaf8] p-10 text-center text-stone-500">
                Loading orders...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#fffaf8] px-5 py-10">
            <div className="mx-auto max-w-7xl">
                <button
                    type="button"
                    onClick={() => navigate('/staff')}
                    className="mb-6 text-sm font-semibold text-rose-600"
                >
                    ← Back to Staff Dashboard
                </button>

                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-semibold text-stone-800">
                            Order Management
                        </h1>
                        <p className="mt-2 text-sm text-stone-500">
                            View customer orders and manage permitted order statuses.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void loadOrders()}
                        disabled={loading}
                        className="rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                        Refresh Orders
                    </button>
                </div>

                {error && (
                    <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                        {error}
                    </p>
                )}

                {message && (
                    <p role="status" className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-700">
                        {message}
                    </p>
                )}

                <div className="mt-7 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-rose-100 bg-white p-5">
                        <p className="text-sm text-stone-500">Total Orders</p>
                        <p className="mt-2 text-2xl font-semibold text-stone-800">
                            {orders.length}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-rose-100 bg-white p-5">
                        <p className="text-sm text-stone-500">Pending Payment Orders</p>
                        <p className="mt-2 text-2xl font-semibold text-amber-600">
                            {orders.filter((order) => order.status === 'pending_payment').length}
                        </p>
                    </div>
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                    <input
                        id="staff-order-search"
                        name="orderSearch"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search order number..."
                        className="min-w-[220px] flex-1 rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none focus:border-rose-400"
                    />

                    <select
                        id="staff-order-status-filter"
                        name="statusFilter"
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value)}
                        className="rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none focus:border-rose-400"
                    >
                        <option value="all">All statuses</option>
                        <option value="pending_payment">Pending Payment</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="processing">Processing</option>
                        <option value="ready_for_pickup">Ready for Pickup</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                    </select>
                </div>

                <div className="mt-6 overflow-x-auto rounded-2xl border border-rose-100 bg-white">
                    <table className="w-full min-w-[900px] text-left text-sm">
                        <thead className="bg-[#fff5f3] text-stone-600">
                            <tr>
                                <th className="px-5 py-4">Order Number</th>
                                <th className="px-5 py-4">Channel</th>
                                <th className="px-5 py-4">Date</th>
                                <th className="px-5 py-4">Total</th>
                                <th className="px-5 py-4">Payment</th>
                                <th className="px-5 py-4">Order Status</th>
                                <th className="px-5 py-4">Action</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-stone-100">
                            {filteredOrders.map((order) => {
                                const canUpdate =
                                    order.channel === 'online' &&
                                    statuses.includes(
                                        order.status as (typeof statuses)[number],
                                    )

                                return (
                                    <tr key={order.id}>
                                        <td className="px-5 py-4 font-semibold text-stone-800">
                                            {order.order_number}
                                        </td>
                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {formatStatus(order.channel)}
                                        </td>
                                        <td className="px-5 py-4 text-stone-600">
                                            {new Date(order.placed_at).toLocaleDateString('en-PH')}
                                        </td>
                                        <td className="px-5 py-4 font-medium text-stone-800">
                                            {formatMoney(Number(order.total_amount), order.currency)}
                                        </td>
                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {formatStatus(order.payment_status)}
                                        </td>
                                        <td className="px-5 py-4 capitalize text-stone-600">
                                            {formatStatus(order.status)}
                                        </td>
                                        <td className="px-5 py-4">
                                            <select
                                                aria-label={`Update status for ${order.order_number}`}
                                                value={order.status}
                                                disabled={!canUpdate || updatingId === order.id}
                                                onChange={(event) =>
                                                    void updateStatus(order, event.target.value)
                                                }
                                                className="rounded-lg border border-stone-200 px-3 py-2 text-xs disabled:bg-stone-100"
                                            >
                                                <option value={order.status}>
                                                    {formatStatus(order.status)}
                                                </option>
                                                {statuses
                                                    .filter((status) => status !== order.status)
                                                    .map((status) => (
                                                        <option key={status} value={status}>
                                                            {formatStatus(status)}
                                                        </option>
                                                    ))}
                                            </select>
                                        </td>
                                    </tr>
                                )
                            })}

                            {filteredOrders.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="px-5 py-12 text-center text-stone-500">
                                        No orders found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}
