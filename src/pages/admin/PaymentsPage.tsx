
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type Payment = {
    id: string
    order_id: string
    payment_method: string
    currency: string
    amount: number
    status: string
    provider_reference: string | null
    paid_at: string | null
    created_at: string
}

type Order = {
    id: string
    order_number: string
    channel: string
    customer_id: string | null
    status: string
    payment_status: string
    currency: string
    subtotal_amount: number
    discount_amount: number
    tax_amount: number
    shipping_amount: number
    total_amount: number
    placed_at: string
    customers: {
        full_name: string
        email: string | null
    } | null
}

type Receipt = {
    id: string
    receipt_number: string
    order_id: string
    total_amount: number
    issued_at: string
}

type PaymentMethod = 'cash' | 'gcash' | 'maya' | 'card'

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

function formatDate(value: string | null) {
    if (!value) return '—'

    return new Date(value).toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

function statusStyle(status: string) {
    const value = status.toLowerCase()

    if (value === 'paid' || value === 'captured' || value === 'completed') {
        return 'bg-green-50 text-green-700 border-green-200'
    }

    if (value === 'unpaid' || value === 'pending' || value === 'pending_payment') {
        return 'bg-amber-50 text-amber-700 border-amber-200'
    }

    if (value === 'voided' || value === 'cancelled' || value === 'failed') {
        return 'bg-red-50 text-red-700 border-red-200'
    }

    return 'bg-stone-100 text-stone-600 border-stone-200'
}

export function PaymentsPage() {
    const [payments, setPayments] = useState<Payment[]>([])
    const [orders, setOrders] = useState<Order[]>([])
    const [receipts, setReceipts] = useState<Receipt[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState('all')
    const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
    const [paymentMethod, setPaymentMethod] =
        useState<PaymentMethod>('gcash')
    const [providerReference, setProviderReference] = useState('')
    const [cancelReason, setCancelReason] = useState('')
    const [showCancelForm, setShowCancelForm] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const loadData = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [paymentResult, orderResult, receiptResult] =
                await Promise.all([
                    supabase
                        .from('payments')
                        .select(`
                            id,
                            order_id,
                            payment_method,
                            currency,
                            amount,
                            status,
                            provider_reference,
                            paid_at,
                            created_at
                        `)
                        .order('created_at', { ascending: false }),

                    supabase
                        .from('sales_orders')
                        .select(`
                            id,
                            order_number,
                            channel,
                            customer_id,
                            status,
                            payment_status,
                            currency,
                            subtotal_amount,
                            discount_amount,
                            tax_amount,
                            shipping_amount,
                            total_amount,
                            placed_at,
                            customers (
                                full_name,
                                email
                            )
                        `)
                        .order('placed_at', { ascending: false }),

                    supabase
                        .from('receipts')
                        .select('id, receipt_number, order_id, total_amount, issued_at')
                        .order('issued_at', { ascending: false }),
                ])

            if (paymentResult.error) throw paymentResult.error
            if (orderResult.error) throw orderResult.error
            if (receiptResult.error) throw receiptResult.error

            setPayments((paymentResult.data ?? []) as unknown as Payment[])
            setOrders((orderResult.data ?? []) as unknown as Order[])
            setReceipts((receiptResult.data ?? []) as Receipt[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load payment records.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadData()
    }, [loadData])

    const filteredOrders = orders.filter((order) => {
        const query = search.toLowerCase()

        const matchesSearch =
            order.order_number.toLowerCase().includes(query) ||
            (order.customers?.full_name ?? '').toLowerCase().includes(query) ||
            (order.customers?.email ?? '').toLowerCase().includes(query)

        const matchesFilter =
            filter === 'all' ||
            (filter === 'unpaid' && order.payment_status === 'unpaid') ||
            (filter === 'paid' && order.payment_status === 'paid') ||
            (filter === 'voided' && order.payment_status === 'voided')

        return matchesSearch && matchesFilter
    })

    const unpaidCount = orders.filter(
        (order) => order.payment_status === 'unpaid',
    ).length

    const paidCount = orders.filter(
        (order) => order.payment_status === 'paid',
    ).length

    const totalPayments = payments
        .filter((payment) => payment.status === 'captured')
        .reduce((sum, payment) => sum + Number(payment.amount), 0)

    async function confirmPayment(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setSuccess('')

        if (!selectedOrder) return

        if (paymentMethod !== 'cash' && !providerReference.trim()) {
            setError('A payment or transaction reference is required.')
            return
        }

        const confirmed = window.confirm(
            `Confirm payment of ${peso(Number(selectedOrder.total_amount))} for order ${selectedOrder.order_number}? This will deduct reserved inventory and generate a receipt.`,
        )

        if (!confirmed) return

        setSaving(true)

        try {
            const supabase = getSupabaseClient()

            const { data, error: rpcError } = await supabase.rpc(
                'confirm_online_order_payment',
                {
                    p_order_id: selectedOrder.id,
                    p_payment_method: paymentMethod,
                    p_provider_reference: providerReference.trim() || null,
                },
            )

            if (rpcError) throw rpcError

            const result = data as {
                order_number?: string
                receipt_number?: string
            }

            setSuccess(
                `Payment confirmed for ${result.order_number ?? selectedOrder.order_number}. Receipt: ${result.receipt_number ?? 'created'}.`,
            )

            setSelectedOrder(null)
            setProviderReference('')
            await loadData()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to confirm payment.',
            )
        } finally {
            setSaving(false)
        }
    }

    async function cancelOrder(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setSuccess('')

        if (!selectedOrder) return

        const confirmed = window.confirm(
            `Cancel unpaid order ${selectedOrder.order_number}? Its reserved stock will be released.`,
        )

        if (!confirmed) return

        setSaving(true)

        try {
            const supabase = getSupabaseClient()

            const { data, error: rpcError } = await supabase.rpc(
                'cancel_unpaid_online_order',
                {
                    p_order_id: selectedOrder.id,
                    p_reason: cancelReason.trim() || 'Cancelled by administrator',
                },
            )

            if (rpcError) throw rpcError

            const result = data as { order_number?: string }

            setSuccess(
                `Order ${result.order_number ?? selectedOrder.order_number} was cancelled and its reserved stock was released.`,
            )

            setSelectedOrder(null)
            setCancelReason('')
            setShowCancelForm(false)
            await loadData()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to cancel order.',
            )
        } finally {
            setSaving(false)
        }
    }

    function openPayment(order: Order) {
        setSelectedOrder(order)
        setPaymentMethod('gcash')
        setProviderReference('')
        setCancelReason('')
        setShowCancelForm(false)
        setError('')
        setSuccess('')
    }

    function openCancellation(order: Order) {
        setSelectedOrder(order)
        setCancelReason('')
        setShowCancelForm(true)
        setError('')
        setSuccess('')
    }

    return (
        <div className="beauty-page space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="beauty-eyebrow">Administration</p>
                    <h1 className="beauty-heading mt-1 text-3xl">
                        Payments Management
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        Monitor customer payments, verify transactions, and manage receipts.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadData()}
                    disabled={loading}
                    className="beauty-button-outline disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {loading ? 'Refreshing...' : 'Refresh Records'}
                </button>
            </div>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    {error}
                </div>
            )}

            {success && (
                <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                    {success}
                </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Paid Orders
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {paidCount}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Successfully paid orders
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Unpaid Orders
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {unpaidCount}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Awaiting payment confirmation
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Captured Payments
                    </p>
                    <p className="mt-3 text-2xl font-semibold text-stone-800">
                        {peso(totalPayments)}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Total recorded captured payments
                    </p>
                </div>
            </div>

            {selectedOrder && (
                <section className="beauty-card space-y-5 p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="beauty-eyebrow">
                                {showCancelForm ? 'Order Cancellation' : 'Payment Verification'}
                            </p>
                            <h2 className="mt-1 text-xl font-semibold text-stone-800">
                                {showCancelForm
                                    ? 'Cancel Unpaid Order'
                                    : 'Confirm Online Payment'}
                            </h2>
                            <p className="mt-1 text-sm text-stone-500">
                                Order {selectedOrder.order_number}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setSelectedOrder(null)
                                setShowCancelForm(false)
                                setError('')
                            }}
                            className="rounded-xl px-3 py-2 text-sm font-medium text-stone-500 transition hover:bg-stone-100"
                        >
                            Close
                        </button>
                    </div>

                    <div className="grid gap-3 rounded-2xl bg-rose-50/70 p-4 sm:grid-cols-2">
                        <p className="text-sm text-stone-600">
                            Customer:{' '}
                            <strong className="text-stone-800">
                                {selectedOrder.customers?.full_name ?? 'Guest'}
                            </strong>
                        </p>
                        <p className="text-sm text-stone-600">
                            Order Total:{' '}
                            <strong className="text-stone-800">
                                {peso(Number(selectedOrder.total_amount))}
                            </strong>
                        </p>
                        <p className="text-sm text-stone-600">
                            Payment Status:{' '}
                            <strong className="capitalize text-stone-800">
                                {selectedOrder.payment_status.replaceAll('_', ' ')}
                            </strong>
                        </p>
                        <p className="text-sm text-stone-600">
                            Order Status:{' '}
                            <strong className="capitalize text-stone-800">
                                {selectedOrder.status.replaceAll('_', ' ')}
                            </strong>
                        </p>
                    </div>

                    {showCancelForm ? (
                        <form onSubmit={cancelOrder} className="space-y-4">
                            <label className="block text-sm font-medium text-stone-700">
                                Cancellation Reason
                                <textarea
                                    rows={3}
                                    value={cancelReason}
                                    onChange={(event) =>
                                        setCancelReason(event.target.value)
                                    }
                                    placeholder="Enter reason for cancellation..."
                                    className="mt-2 w-full rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
                                />
                            </label>

                            <button
                                type="submit"
                                disabled={saving}
                                className="rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                            >
                                {saving ? 'Cancelling...' : 'Confirm Order Cancellation'}
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={confirmPayment} className="space-y-4">
                            <label className="block text-sm font-medium text-stone-700">
                                Verified Payment Method *
                                <select
                                    required
                                    value={paymentMethod}
                                    onChange={(event) => {
                                        setPaymentMethod(
                                            event.target.value as PaymentMethod,
                                        )
                                        setProviderReference('')
                                    }}
                                    className="mt-2 w-full rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
                                >
                                    <option value="cash">Cash</option>
                                    <option value="gcash">GCash</option>
                                    <option value="maya">Maya</option>
                                    <option value="card">Card</option>
                                </select>
                            </label>

                            {paymentMethod !== 'cash' && (
                                <label className="block text-sm font-medium text-stone-700">
                                    Provider / Transaction Reference *
                                    <input
                                        required
                                        value={providerReference}
                                        onChange={(event) =>
                                            setProviderReference(event.target.value)
                                        }
                                        placeholder="Enter verified transaction reference"
                                        className="mt-2 w-full rounded-xl border border-stone-200 bg-white px-4 py-3 outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
                                    />
                                </label>
                            )}

                            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                                Only confirm after independently verifying that the customer's payment was actually received. This action records the payment, deducts reserved inventory, and generates a receipt.
                            </div>

                            <div className="flex flex-wrap gap-3">
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {saving ? 'Confirming Payment...' : 'Confirm Payment'}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setShowCancelForm(true)}
                                    disabled={saving}
                                    className="rounded-xl border border-red-200 bg-white px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                >
                                    Cancel Unpaid Order
                                </button>
                            </div>
                        </form>
                    )}
                </section>
            )}

            <section className="beauty-card overflow-hidden">
                <div className="space-y-4 border-b border-stone-100 p-5 sm:p-6">
                    <div>
                        <p className="beauty-eyebrow">Payment Records</p>
                        <h2 className="mt-1 text-xl font-semibold text-stone-800">
                            Sales Order Payment Status
                        </h2>
                        <p className="mt-1 text-sm text-stone-500">
                            Search orders and review their payment status.
                        </p>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row">
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search order number or customer..."
                            className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
                        />

                        <select
                            value={filter}
                            onChange={(event) => setFilter(event.target.value)}
                            className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none focus:border-rose-300"
                        >
                            <option value="all">All Payments</option>
                            <option value="unpaid">Unpaid</option>
                            <option value="paid">Paid</option>
                            <option value="voided">Voided</option>
                        </select>
                    </div>
                </div>

                {loading ? (
                    <p className="p-6 text-sm text-stone-500">
                        Loading payment records...
                    </p>
                ) : filteredOrders.length === 0 ? (
                    <div className="p-10 text-center">
                        <p className="font-medium text-stone-700">
                            No matching sales orders found.
                        </p>
                        <p className="mt-1 text-sm text-stone-400">
                            Try changing your search or payment filter.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[950px] text-left text-sm">
                            <thead className="bg-rose-50/70 text-xs uppercase tracking-wide text-stone-500">
                                <tr>
                                    <th className="px-5 py-4">Order</th>
                                    <th className="px-5 py-4">Customer</th>
                                    <th className="px-5 py-4">Channel</th>
                                    <th className="px-5 py-4">Total</th>
                                    <th className="px-5 py-4">Payment</th>
                                    <th className="px-5 py-4">Order Status</th>
                                    <th className="px-5 py-4">Receipt</th>
                                    <th className="px-5 py-4">Action</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {filteredOrders.map((order) => {
                                    const receipt = receipts.find(
                                        (item) => item.order_id === order.id,
                                    )

                                    const canConfirm =
                                        order.channel === 'online' &&
                                        order.status === 'pending_payment' &&
                                        order.payment_status === 'unpaid'

                                    const canCancel =
                                        order.channel === 'online' &&
                                        order.status === 'pending_payment' &&
                                        order.payment_status === 'unpaid'

                                    return (
                                        <tr
                                            key={order.id}
                                            className="transition hover:bg-rose-50/30"
                                        >
                                            <td className="px-5 py-4 font-semibold text-stone-800">
                                                {order.order_number}
                                                <p className="mt-1 text-xs font-normal text-stone-400">
                                                    {formatDate(order.placed_at)}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-medium text-stone-700">
                                                    {order.customers?.full_name ?? 'Guest'}
                                                </p>
                                                <p className="mt-1 text-xs text-stone-400">
                                                    {order.customers?.email ?? ''}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4 capitalize text-stone-600">
                                                {order.channel}
                                            </td>

                                            <td className="px-5 py-4 font-semibold text-stone-800">
                                                {peso(Number(order.total_amount))}
                                            </td>

                                            <td className="px-5 py-4">
                                                <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${statusStyle(order.payment_status)}`}>
                                                    {order.payment_status.replaceAll('_', ' ')}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4">
                                                <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${statusStyle(order.status)}`}>
                                                    {order.status.replaceAll('_', ' ')}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4 font-medium text-stone-600">
                                                {receipt?.receipt_number ?? '—'}
                                            </td>

                                            <td className="px-5 py-4">
                                                {canConfirm ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => openPayment(order)}
                                                        className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
                                                    >
                                                        Review
                                                    </button>
                                                ) : canCancel ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => openCancellation(order)}
                                                        className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                                                    >
                                                        Cancel
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-stone-400">
                                                        No action
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                <div className="border-t border-stone-100 px-5 py-3 text-xs text-stone-400">
                    Showing {filteredOrders.length} of {orders.length} sales orders
                </div>
            </section>

            <section className="beauty-card overflow-hidden">
                <div className="border-b border-stone-100 p-5 sm:p-6">
                    <p className="beauty-eyebrow">Transaction History</p>
                    <h2 className="mt-1 text-xl font-semibold text-stone-800">
                        Recorded Payment Transactions
                    </h2>
                    <p className="mt-1 text-sm text-stone-500">
                        View payment methods, references, amounts, and transaction dates.
                    </p>
                </div>

                {loading ? (
                    <p className="p-6 text-sm text-stone-500">Loading...</p>
                ) : payments.length === 0 ? (
                    <div className="p-10 text-center">
                        <p className="font-medium text-stone-700">
                            No payment transactions recorded yet.
                        </p>
                        <p className="mt-1 text-sm text-stone-400">
                            Recorded payments will appear here.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[750px] text-left text-sm">
                            <thead className="bg-rose-50/70 text-xs uppercase tracking-wide text-stone-500">
                                <tr>
                                    <th className="px-5 py-4">Order</th>
                                    <th className="px-5 py-4">Method</th>
                                    <th className="px-5 py-4">Reference</th>
                                    <th className="px-5 py-4">Amount</th>
                                    <th className="px-5 py-4">Status</th>
                                    <th className="px-5 py-4">Paid At</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {payments.map((payment) => {
                                    const order = orders.find(
                                        (item) => item.id === payment.order_id,
                                    )

                                    return (
                                        <tr
                                            key={payment.id}
                                            className="transition hover:bg-rose-50/30"
                                        >
                                            <td className="px-5 py-4 font-semibold text-stone-800">
                                                {order?.order_number ?? payment.order_id.slice(0, 8)}
                                            </td>

                                            <td className="px-5 py-4 capitalize text-stone-600">
                                                {payment.payment_method}
                                            </td>

                                            <td className="px-5 py-4 text-stone-600">
                                                {payment.provider_reference || '—'}
                                            </td>

                                            <td className="px-5 py-4 font-semibold text-stone-800">
                                                {peso(Number(payment.amount))}
                                            </td>

                                            <td className="px-5 py-4">
                                                <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${statusStyle(payment.status)}`}>
                                                    {payment.status.replaceAll('_', ' ')}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4 text-stone-500">
                                                {formatDate(payment.paid_at)}
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                <div className="border-t border-stone-100 px-5 py-3 text-xs text-stone-400">
                    {payments.length} recorded payment transactions
                </div>
            </section>
        </div>
    )
}
