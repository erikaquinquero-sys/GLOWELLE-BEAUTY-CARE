
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type PaymentMethod =
    | 'cash'
    | 'card'
    | 'gcash'
    | 'maya'
    | 'bank_transfer'
    | 'online_gateway'

type Order = {
    id: string
    order_number: string
    channel: 'online' | 'pos'
    status: string
    payment_status: string
    total_amount: number
    currency: string
    placed_at: string
    customer_id: string | null
}

const paymentMethods: { value: PaymentMethod; label: string }[] = [
    { value: 'cash', label: 'Cash' },
    { value: 'card', label: 'Card' },
    { value: 'gcash', label: 'GCash' },
    { value: 'maya', label: 'Maya' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
    { value: 'online_gateway', label: 'Online Gateway' },
]

function formatMoney(value: number, currency = 'PHP') {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency,
    }).format(Number(value) || 0)
}

function formatStatus(value: string) {
    return value.replaceAll('_', ' ')
}

function getAvailableNextStatuses(order: Order): string[] {
    if (order.channel !== 'online' || order.payment_status !== 'paid') {
        return []
    }

    switch (order.status) {
        case 'paid':
            return ['processing']
        case 'processing':
            return ['shipped', 'completed']
        case 'shipped':
            return ['completed']
        default:
            return []
    }
}

function statusColor(status: string) {
    switch (status) {
        case 'completed':
        case 'paid':
            return 'bg-green-100 text-green-700'
        case 'pending_payment':
        case 'unpaid':
            return 'bg-amber-100 text-amber-700'
        case 'processing':
            return 'bg-blue-100 text-blue-700'
        case 'shipped':
            return 'bg-purple-100 text-purple-700'
        case 'cancelled':
        case 'refunded':
            return 'bg-red-100 text-red-700'
        default:
            return 'bg-stone-100 text-stone-600'
    }
}

export function StaffOrdersPage() {
    const navigate = useNavigate()
    const { handleSessionError } = useAuth()

    const [orders, setOrders] = useState<Order[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [updatingId, setUpdatingId] = useState<string | null>(null)

    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')
    const [channelFilter, setChannelFilter] = useState('all')

    const [paymentOrderId, setPaymentOrderId] = useState<string | null>(null)
    const [paymentMethod, setPaymentMethod] =
        useState<PaymentMethod>('cash')
    const [providerReference, setProviderReference] = useState('')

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
            if (await handleSessionError(err)) return

            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load orders.',
            )
        } finally {
            setLoading(false)
        }
    }, [handleSessionError])

    useEffect(() => {
        void loadOrders()
    }, [loadOrders])

    function openPayment(order: Order) {
        setPaymentOrderId(order.id)
        setPaymentMethod('cash')
        setProviderReference('')
        setError('')
        setMessage('')
    }

    async function confirmPayment(order: Order) {
        if (paymentOrderId !== order.id) return

        if (
            paymentMethod !== 'cash' &&
            !providerReference.trim()
        ) {
            setError(
                'Enter the verified transaction reference for this payment method.',
            )
            return
        }

        const confirmed = window.confirm(
            `Confirm that ${order.order_number} has been paid in the amount of ${formatMoney(Number(order.total_amount), order.currency)}? This will record payment, deduct reserved inventory, and generate a receipt.`,
        )

        if (!confirmed) return

        setUpdatingId(order.id)
        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: rpcError } = await supabase.rpc(
                'confirm_online_order_payment',
                {
                    p_order_id: order.id,
                    p_payment_method: paymentMethod,
                    p_provider_reference:
                        providerReference.trim() || null,
                },
            )

            if (rpcError) throw rpcError

            const result = data as {
                order_number?: string
                receipt_number?: string
            }

            setMessage(
                `Payment confirmed for ${result.order_number ?? order.order_number}. Receipt: ${result.receipt_number ?? 'created'}.`,
            )

            setPaymentOrderId(null)
            setProviderReference('')

            await loadOrders()
        } catch (err) {
            if (await handleSessionError(err)) return

            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to confirm payment.',
            )
        } finally {
            setUpdatingId(null)
        }
    }

    async function updateStatus(order: Order, newStatus: string) {
        if (newStatus === order.status) return

        const allowedStatuses = getAvailableNextStatuses(order)

        if (!allowedStatuses.includes(newStatus)) {
            setError('This order cannot be moved to that status.')
            return
        }

        const confirmed = window.confirm(
            `Update ${order.order_number} from ${formatStatus(order.status)} to ${formatStatus(newStatus)}?`,
        )

        if (!confirmed) return

        setUpdatingId(order.id)
        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: updateError } = await supabase.rpc(
                'update_online_order_status',
                {
                    p_order_id: order.id,
                    p_new_status: newStatus,
                },
            )

            if (updateError) throw updateError

            const result = data as {
                order_number?: string
                status?: string
            }

            setMessage(
                `${result.order_number ?? order.order_number} successfully updated to ${formatStatus(result.status ?? newStatus)}.`,
            )

            await loadOrders()
        } catch (err) {
            if (await handleSessionError(err)) return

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
            .includes(search.trim().toLowerCase())

        const matchesStatus =
            statusFilter === 'all' || order.status === statusFilter

        const matchesChannel =
            channelFilter === 'all' || order.channel === channelFilter

        return matchesSearch && matchesStatus && matchesChannel
    })

    const onlineCount = orders.filter(
        (order) => order.channel === 'online',
    ).length

    const posCount = orders.filter(
        (order) => order.channel === 'pos',
    ).length

    const completedCount = orders.filter(
        (order) => order.status === 'completed',
    ).length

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
                            Manage customer payments and order fulfillment individually.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void loadOrders()}
                        disabled={loading || updatingId !== null}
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

                <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-rose-100 bg-white p-5">
                        <p className="text-sm text-stone-500">Total Orders</p>
                        <p className="mt-2 text-2xl font-semibold text-stone-800">
                            {orders.length}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-rose-100 bg-white p-5">
                        <p className="text-sm text-stone-500">Online Orders</p>
                        <p className="mt-2 text-2xl font-semibold text-blue-600">
                            {onlineCount}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-rose-100 bg-white p-5">
                        <p className="text-sm text-stone-500">POS Sales</p>
                        <p className="mt-2 text-2xl font-semibold text-emerald-600">
                            {posCount}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-rose-100 bg-white p-5">
                        <p className="text-sm text-stone-500">Completed Orders</p>
                        <p className="mt-2 text-2xl font-semibold text-green-600">
                            {completedCount}
                        </p>
                    </div>
                </div>

                <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <input
                        id="staff-order-search"
                        name="orderSearch"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search order number..."
                        className="min-w-0 rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none focus:border-rose-400"
                    />

                    <select
                        id="staff-order-channel-filter"
                        name="channelFilter"
                        value={channelFilter}
                        onChange={(event) => setChannelFilter(event.target.value)}
                        className="rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none focus:border-rose-400"
                    >
                        <option value="all">All Channels</option>
                        <option value="online">Online Orders</option>
                        <option value="pos">POS Sales</option>
                    </select>

                    <select
                        id="staff-order-status-filter"
                        name="statusFilter"
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value)}
                        className="rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none focus:border-rose-400"
                    >
                        <option value="all">All Statuses</option>
                        <option value="pending_payment">Pending Payment</option>
                        <option value="paid">Paid</option>
                        <option value="processing">Processing</option>
                        <option value="shipped">Shipped</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="refunded">Refunded</option>
                    </select>
                </div>

                <div className="mt-6 overflow-x-auto rounded-2xl border border-rose-100 bg-white">
                    <table className="w-full min-w-[1100px] text-left text-sm">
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
                                const availableStatuses =
                                    getAvailableNextStatuses(order)

                                const isUpdating = updatingId === order.id
                                const canConfirmPayment =
                                    order.channel === 'online' &&
                                    order.status === 'pending_payment' &&
                                    order.payment_status === 'unpaid'

                                const showPaymentForm =
                                    paymentOrderId === order.id

                                return (
                                    <tr key={order.id}>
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

                                        <td className="px-5 py-4 text-stone-600">
                                            {new Date(order.placed_at).toLocaleDateString('en-PH')}
                                        </td>

                                        <td className="px-5 py-4 font-medium text-stone-800">
                                            {formatMoney(
                                                Number(order.total_amount),
                                                order.currency,
                                            )}
                                        </td>

                                        <td className="px-5 py-4">
                                            <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusColor(order.payment_status)}`}>
                                                {formatStatus(order.payment_status)}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4">
                                            <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusColor(order.status)}`}>
                                                {formatStatus(order.status)}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4">
                                            {canConfirmPayment ? (
                                                <div className="min-w-[260px] space-y-3">
                                                    {!showPaymentForm ? (
                                                        <button
                                                            type="button"
                                                            disabled={isUpdating}
                                                            onClick={() => openPayment(order)}
                                                            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                        >
                                                            Confirm Payment
                                                        </button>
                                                    ) : (
                                                        <div className="space-y-2 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                                                            <label className="block text-xs font-semibold text-stone-700">
                                                                Payment Method
                                                                <select
                                                                    value={paymentMethod}
                                                                    onChange={(event) => {
                                                                        setPaymentMethod(event.target.value as PaymentMethod)
                                                                        setProviderReference('')
                                                                    }}
                                                                    className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
                                                                >
                                                                    {paymentMethods.map((method) => (
                                                                        <option key={method.value} value={method.value}>
                                                                            {method.label}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </label>

                                                            {paymentMethod !== 'cash' && (
                                                                <label className="block text-xs font-semibold text-stone-700">
                                                                    Transaction Reference
                                                                    <input
                                                                        value={providerReference}
                                                                        onChange={(event) => setProviderReference(event.target.value)}
                                                                        placeholder="Verified reference number"
                                                                        className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
                                                                    />
                                                                </label>
                                                            )}

                                                            <p className="text-xs text-amber-700">
                                                                Confirm only after verifying that payment was received.
                                                            </p>

                                                            <div className="flex flex-wrap gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={isUpdating}
                                                                    onClick={() => void confirmPayment(order)}
                                                                    className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                                >
                                                                    {isUpdating ? 'Saving...' : 'Confirm Paid'}
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    disabled={isUpdating}
                                                                    onClick={() => {
                                                                        setPaymentOrderId(null)
                                                                        setProviderReference('')
                                                                    }}
                                                                    className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-600"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            ) : availableStatuses.length > 0 ? (
                                                <div className="flex min-w-[150px] flex-col gap-2">
                                                    {availableStatuses.map((status) => (
                                                        <button
                                                            key={status}
                                                            type="button"
                                                            disabled={isUpdating}
                                                            onClick={() => void updateStatus(order, status)}
                                                            className={`rounded-lg px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${status === 'completed'
                                                                    ? 'bg-green-600 text-white hover:bg-green-700'
                                                                    : 'border border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                                                                }`}
                                                        >
                                                            {isUpdating
                                                                ? 'Saving...'
                                                                : status === 'completed'
                                                                    ? 'Mark as Completed'
                                                                    : `Mark as ${formatStatus(status)}`}
                                                        </button>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-stone-400">
                                                    No action available
                                                </span>
                                            )}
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

                <p className="mt-4 text-xs text-stone-500">
                    Payment confirmation records the transaction, deducts reserved stock, and generates a receipt. Fulfillment actions are available only for paid online orders. POS sales retain their existing completed status.
                </p>
            </div>
        </div>
    )
}
