
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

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
    notes: string | null
    placed_at: string
}

type OrderItem = {
    id: string
    order_id: string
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
    order_id: string
    payment_method: string
    amount: number
    currency: string
    status: string
    provider_reference: string | null
    paid_at: string | null
    created_at: string
}

type Receipt = {
    id: string
    receipt_number: string
    order_id: string
    total_amount: number
    currency: string
    issued_at: string
    storage_path: string | null
}

function formatMoney(amount: number, currency = 'PHP') {
    try {
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency,
        }).format(Number(amount) || 0)
    } catch {
        return `${currency} ${(Number(amount) || 0).toLocaleString('en-PH')}`
    }
}

function formatDate(value: string) {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) return 'Date unavailable'

    return date.toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

function Status({ value }: { value: string }) {
    const normalized = value.toLowerCase()

    let color = 'bg-stone-100 text-stone-600'

    if (
        normalized.includes('paid') ||
        normalized.includes('completed') ||
        normalized.includes('delivered') ||
        normalized.includes('issued')
    ) {
        color = 'bg-emerald-50 text-emerald-700'
    } else if (
        normalized.includes('pending') ||
        normalized.includes('processing')
    ) {
        color = 'bg-amber-50 text-amber-700'
    } else if (
        normalized.includes('cancelled') ||
        normalized.includes('failed') ||
        normalized.includes('refunded')
    ) {
        color = 'bg-rose-100 text-rose-700'
    } else if (
        normalized.includes('confirmed') ||
        normalized.includes('ready')
    ) {
        color = 'bg-sky-50 text-sky-700'
    }

    return (
        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${color}`}>
            {value.replaceAll('_', ' ').toLowerCase()}
        </span>
    )
}

function SummaryCard({
    label,
    value,
    description,
    tone,
}: {
    label: string
    value: number
    description: string
    tone: 'rose' | 'cream' | 'gold'
}) {
    const styles = {
        rose: 'from-white to-[#fff1f3] border-rose-100',
        cream: 'from-white to-[#fff9f0] border-amber-100',
        gold: 'from-white to-[#f8eee8] border-[#ead8ce]',
    }

    return (
        <div className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-6 shadow-sm ${styles[tone]}`}>
            <div className="absolute -right-5 -top-6 h-24 w-24 rounded-full bg-white/60" />
            <div className="relative">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                    {label}
                </p>
                <p className="mt-3 font-serif text-4xl font-semibold text-[#563d39]">
                    {value.toLocaleString('en-PH')}
                </p>
                <p className="mt-2 text-sm text-[#927e78]">
                    {description}
                </p>
            </div>
        </div>
    )
}

function SectionHeading({
    eyebrow,
    title,
    description,
}: {
    eyebrow: string
    title: string
    description?: string
}) {
    return (
        <div>
            <p className="beauty-eyebrow">{eyebrow}</p>
            <h3 className="beauty-heading mt-2 text-2xl text-[#493a38]">
                {title}
            </h3>
            {description && (
                <p className="mt-2 text-sm text-[#927e78]">
                    {description}
                </p>
            )}
        </div>
    )
}

export function OrdersPage() {
    const [orders, setOrders] = useState<Order[]>([])
    const [items, setItems] = useState<OrderItem[]>([])
    const [payments, setPayments] = useState<Payment[]>([])
    const [receipts, setReceipts] = useState<Receipt[]>([])
    const [selectedOrder, setSelectedOrder] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const loadOrders = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data: orderData, error: orderError } = await supabase
                .from('sales_orders')
                .select('*')
                .order('placed_at', { ascending: false })

            if (orderError) throw orderError

            const loadedOrders = (orderData ?? []) as Order[]
            setOrders(loadedOrders)

            const orderIds = loadedOrders.map((order) => order.id)

            if (orderIds.length === 0) {
                setItems([])
                setPayments([])
                setReceipts([])
                setSelectedOrder(null)
                return
            }

            const [itemResult, paymentResult, receiptResult] = await Promise.all([
                supabase
                    .from('sales_order_items')
                    .select('*')
                    .in('order_id', orderIds),

                supabase
                    .from('payments')
                    .select('*')
                    .in('order_id', orderIds)
                    .order('created_at', { ascending: false }),

                supabase
                    .from('receipts')
                    .select('*')
                    .in('order_id', orderIds)
                    .order('issued_at', { ascending: false }),
            ])

            if (itemResult.error) throw itemResult.error
            if (paymentResult.error) throw paymentResult.error
            if (receiptResult.error) throw receiptResult.error

            setItems((itemResult.data ?? []) as OrderItem[])
            setPayments((paymentResult.data ?? []) as Payment[])
            setReceipts((receiptResult.data ?? []) as Receipt[])

            setSelectedOrder((current) =>
                current && orderIds.includes(current) ? current : orderIds[0],
            )
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load order information.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadOrders()
    }, [loadOrders])

    const filteredOrders = orders.filter((order) => {
        const matchesSearch = order.order_number
            .toLowerCase()
            .includes(search.toLowerCase())

        const matchesStatus =
            statusFilter === 'all' ||
            order.status.toLowerCase() === statusFilter

        return matchesSearch && matchesStatus
    })

    const activeOrder = orders.find((order) => order.id === selectedOrder)

    const selectedItems = items.filter(
        (item) => item.order_id === selectedOrder,
    )

    const selectedPayments = payments.filter(
        (payment) => payment.order_id === selectedOrder,
    )

    const selectedReceipts = receipts.filter(
        (receipt) => receipt.order_id === selectedOrder,
    )

    const pendingOrders = orders.filter(
        (order) => order.status.toLowerCase().includes('pending'),
    ).length

    const completedOrders = orders.filter(
        (order) => order.status.toLowerCase().includes('completed'),
    ).length

    const paidPayments = payments.filter(
        (payment) => payment.status.toLowerCase() === 'paid',
    ).length

    const inputClass =
        'w-full rounded-xl border border-[#eadbd7] bg-[#fffdfb] px-4 py-3 text-sm text-[#493a38] outline-none transition placeholder:text-[#b6a5a0] focus:border-[#c58c91] focus:ring-2 focus:ring-[#f3e2e2]'

    return (
        <div className="beauty-page space-y-7">

            {/* Header */}
            <section className="relative overflow-hidden rounded-[2rem] border border-[#eadbd7] bg-gradient-to-br from-[#fff8f6] via-[#fffaf7] to-[#f3e4dc] p-7 shadow-beauty sm:p-9">
                <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-rose-200/25 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-16 right-1/4 h-48 w-48 rounded-full bg-amber-100/40 blur-3xl" />

                <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                    <div>
                        <p className="beauty-eyebrow">
                            GLOWELLE BEAUTY & CARE
                        </p>

                        <h1 className="beauty-heading mt-3 text-4xl text-[#563d39]">
                            Order Management
                        </h1>

                        <p className="mt-3 max-w-xl text-sm leading-6 text-[#806d68]">
                            Manage customer purchases, review order details,
                            monitor payments, and view issued receipts.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void loadOrders()}
                        disabled={loading}
                        className="beauty-button-outline self-start disabled:cursor-not-allowed disabled:opacity-50 sm:self-center"
                    >
                        {loading ? 'Refreshing...' : 'Refresh Orders'}
                    </button>
                </div>
            </section>

            {/* Summary */}
            <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                    label="Total Orders"
                    value={orders.length}
                    description="All recorded customer orders"
                    tone="rose"
                />

                <SummaryCard
                    label="Pending Orders"
                    value={pendingOrders}
                    description="Orders awaiting processing"
                    tone="cream"
                />

                <SummaryCard
                    label="Completed Orders"
                    value={completedOrders}
                    description="Successfully completed orders"
                    tone="gold"
                />

                <SummaryCard
                    label="Paid Payments"
                    value={paidPayments}
                    description="Payment records marked as paid"
                    tone="rose"
                />
            </section>

            {/* Error */}
            {error && (
                <div
                    role="alert"
                    className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
                >
                    <p className="font-semibold">Unable to load orders</p>
                    <p className="mt-1 break-words">{error}</p>
                </div>
            )}

            {/* Main Content */}
            <div className="grid items-start gap-6 xl:grid-cols-[0.9fr_1.35fr]">

                {/* Order List */}
                <section className="beauty-card overflow-hidden">
                    <div className="border-b border-[#f0e5e1] p-6">
                        <SectionHeading
                            eyebrow="CUSTOMER PURCHASES"
                            title="All Orders"
                            description={`${filteredOrders.length} order(s) displayed`}
                        />

                        <div className="mt-5 space-y-3">
                            <input
                                id="orders-search"
                                name="orderSearch"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search order number..."
                                className={inputClass}
                            />

                            <select
                                id="orders-status-filter"
                                name="orderStatusFilter"
                                value={statusFilter}
                                onChange={(event) =>
                                    setStatusFilter(event.target.value)
                                }
                                className={inputClass}
                            >
                                <option value="all">All Order Statuses</option>
                                <option value="pending">Pending</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="processing">Processing</option>
                                <option value="ready_for_pickup">Ready for Pickup</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </select>
                        </div>
                    </div>

                    {loading ? (
                        <div className="p-10 text-center text-sm text-[#927e78]">
                            Loading orders...
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="p-10 text-center">
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f8eae8] text-3xl text-[#bd898c]">
                                ♡
                            </div>

                            <h3 className="mt-4 font-serif text-lg font-semibold text-[#493a38]">
                                No Orders Found
                            </h3>

                            <p className="mt-2 text-sm text-[#927e78]">
                                Try another search or status filter.
                            </p>
                        </div>
                    ) : (
                        <div className="max-h-[760px] divide-y divide-[#f3eae6] overflow-y-auto">
                            {filteredOrders.map((order) => (
                                <button
                                    type="button"
                                    key={order.id}
                                    onClick={() => setSelectedOrder(order.id)}
                                    className={`w-full border-l-[3px] p-5 text-left transition ${selectedOrder === order.id
                                            ? 'border-[#c58c91] bg-[#fff5f4]'
                                            : 'border-transparent hover:bg-[#fffaf8]'
                                        }`}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-bold text-[#493a38]">
                                                {order.order_number}
                                            </p>

                                            <p className="mt-1 text-xs capitalize text-[#927e78]">
                                                {order.channel.replaceAll('_', ' ')}
                                            </p>

                                            <p className="mt-2 text-xs text-[#aa9993]">
                                                {formatDate(order.placed_at)}
                                            </p>
                                        </div>

                                        <div className="shrink-0 text-right">
                                            <p className="text-sm font-bold text-[#493a38]">
                                                {formatMoney(
                                                    order.total_amount,
                                                    order.currency,
                                                )}
                                            </p>

                                            <div className="mt-2">
                                                <Status value={order.status} />
                                            </div>
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                {/* Order Details */}
                <section className="min-w-0 space-y-5">
                    {!activeOrder ? (
                        <div className="beauty-card p-10 text-center">
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f8eae8] text-3xl text-[#bd898c]">
                                ♡
                            </div>

                            <h2 className="mt-4 font-serif text-xl font-semibold text-[#493a38]">
                                Order Details
                            </h2>

                            <p className="mt-2 text-sm text-[#927e78]">
                                Select an order from the list to view its details.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Order Information */}
                            <section className="beauty-card overflow-hidden">
                                <div className="border-b border-[#f0e5e1] bg-gradient-to-r from-[#fff5f4] to-[#fffdfb] p-6">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <p className="beauty-eyebrow">
                                                ORDER DETAILS
                                            </p>

                                            <h2 className="mt-2 font-serif text-2xl font-semibold text-[#493a38]">
                                                {activeOrder.order_number}
                                            </h2>

                                            <p className="mt-2 text-sm text-[#927e78]">
                                                Placed {formatDate(activeOrder.placed_at)}
                                            </p>
                                        </div>

                                        <Status value={activeOrder.status} />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-5 p-6">
                                    <div>
                                        <p className="text-xs font-semibold uppercase tracking-wider text-[#aa9993]">
                                            Order Channel
                                        </p>

                                        <p className="mt-2 text-sm font-semibold capitalize text-[#493a38]">
                                            {activeOrder.channel.replaceAll('_', ' ')}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="text-xs font-semibold uppercase tracking-wider text-[#aa9993]">
                                            Payment Status
                                        </p>

                                        <div className="mt-2">
                                            <Status value={activeOrder.payment_status} />
                                        </div>
                                    </div>
                                </div>

                                {activeOrder.notes && (
                                    <div className="mx-6 mb-6 rounded-xl border border-[#eadbd7] bg-[#fffaf8] p-4">
                                        <p className="text-xs font-semibold uppercase tracking-wider text-[#bd898c]">
                                            Order Notes
                                        </p>

                                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#66514c]">
                                            {activeOrder.notes}
                                        </p>
                                    </div>
                                )}
                            </section>

                            {/* Products */}
                            <section className="beauty-card p-6">
                                <SectionHeading
                                    eyebrow="PURCHASE SUMMARY"
                                    title="Ordered Products"
                                    description={`${selectedItems.length} product item(s)`}
                                />

                                {selectedItems.length === 0 ? (
                                    <p className="mt-5 rounded-xl bg-[#fffaf8] p-4 text-sm text-[#927e78]">
                                        No product items found for this order.
                                    </p>
                                ) : (
                                    <div className="mt-5 space-y-4">
                                        {selectedItems.map((item) => (
                                            <div
                                                key={item.id}
                                                className="flex justify-between gap-4 border-b border-[#f3eae6] pb-4 last:border-0 last:pb-0"
                                            >
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-[#493a38]">
                                                        {item.product_name_snapshot}
                                                    </p>

                                                    <p className="mt-1 text-xs text-[#927e78]">
                                                        {item.variant_name_snapshot}
                                                    </p>

                                                    <p className="mt-2 text-xs text-[#aa9993]">
                                                        SKU: {item.sku_snapshot} · Quantity: {item.quantity}
                                                    </p>
                                                </div>

                                                <p className="shrink-0 text-sm font-bold text-[#493a38]">
                                                    {formatMoney(
                                                        item.line_total ?? item.unit_price * item.quantity,
                                                        activeOrder.currency,
                                                    )}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Totals */}
                                <div className="mt-6 space-y-3 rounded-xl bg-gradient-to-br from-[#fff9f7] to-[#fffdfb] p-5">
                                    <div className="flex justify-between gap-3 text-sm text-[#927e78]">
                                        <span>Subtotal</span>
                                        <span className="font-medium text-[#493a38]">
                                            {formatMoney(activeOrder.subtotal_amount, activeOrder.currency)}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-3 text-sm text-[#927e78]">
                                        <span>Discount</span>
                                        <span className="font-medium text-[#493a38]">
                                            {formatMoney(activeOrder.discount_amount, activeOrder.currency)}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-3 text-sm text-[#927e78]">
                                        <span>Tax</span>
                                        <span className="font-medium text-[#493a38]">
                                            {formatMoney(activeOrder.tax_amount, activeOrder.currency)}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-3 text-sm text-[#927e78]">
                                        <span>Shipping</span>
                                        <span className="font-medium text-[#493a38]">
                                            {formatMoney(activeOrder.shipping_amount, activeOrder.currency)}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-3 border-t border-[#eadbd7] pt-4">
                                        <span className="font-serif text-lg font-semibold text-[#493a38]">
                                            Total
                                        </span>

                                        <span className="text-lg font-bold text-[#b87580]">
                                            {formatMoney(activeOrder.total_amount, activeOrder.currency)}
                                        </span>
                                    </div>
                                </div>
                            </section>

                            {/* Payments */}
                            <section className="beauty-card p-6">
                                <SectionHeading
                                    eyebrow="TRANSACTION RECORDS"
                                    title="Payments"
                                    description="Payment records associated with this order."
                                />

                                {selectedPayments.length === 0 ? (
                                    <p className="mt-5 rounded-xl bg-[#fffaf8] p-4 text-sm text-[#927e78]">
                                        No payment records for this order.
                                    </p>
                                ) : (
                                    <div className="mt-5 space-y-4">
                                        {selectedPayments.map((payment) => (
                                            <div
                                                key={payment.id}
                                                className="flex flex-wrap justify-between gap-4 border-b border-[#f3eae6] pb-4 last:border-0 last:pb-0"
                                            >
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold capitalize text-[#493a38]">
                                                        {payment.payment_method.replaceAll('_', ' ')}
                                                    </p>

                                                    <p className="mt-1 break-all text-xs text-[#927e78]">
                                                        {payment.provider_reference || 'No provider reference'}
                                                    </p>

                                                    <p className="mt-2 text-xs text-[#aa9993]">
                                                        {formatDate(payment.created_at)}
                                                    </p>

                                                    <div className="mt-2">
                                                        <Status value={payment.status} />
                                                    </div>
                                                </div>

                                                <p className="text-sm font-bold text-[#493a38]">
                                                    {formatMoney(payment.amount, payment.currency)}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>

                            {/* Receipts */}
                            <section className="beauty-card p-6">
                                <SectionHeading
                                    eyebrow="ORDER DOCUMENTATION"
                                    title="Receipts"
                                    description="Receipts issued for this order."
                                />

                                {selectedReceipts.length === 0 ? (
                                    <p className="mt-5 rounded-xl bg-[#fffaf8] p-4 text-sm text-[#927e78]">
                                        No receipt has been issued for this order.
                                    </p>
                                ) : (
                                    <div className="mt-5 space-y-4">
                                        {selectedReceipts.map((receipt) => (
                                            <div
                                                key={receipt.id}
                                                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#eadbd7] bg-[#fffaf8] p-4"
                                            >
                                                <div>
                                                    <p className="text-sm font-semibold text-[#493a38]">
                                                        {receipt.receipt_number}
                                                    </p>

                                                    <p className="mt-1 text-xs text-[#927e78]">
                                                        Issued {formatDate(receipt.issued_at)}
                                                    </p>
                                                </div>

                                                <p className="text-sm font-bold text-[#b87580]">
                                                    {formatMoney(receipt.total_amount, receipt.currency)}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                </section>
            </div>
        </div>
    )
}
