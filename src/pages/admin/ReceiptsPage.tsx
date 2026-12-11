
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type Receipt = {
    id: string
    receipt_number: string
    order_id: string | null
    pos_transaction_id: string | null
    customer_id: string | null
    issued_by: string | null
    currency: string
    total_amount: number
    receipt_snapshot: Record<string, unknown>
    storage_bucket: string
    storage_path: string | null
    issued_at: string
}

type Order = {
    id: string
    order_number: string
    customer_id: string | null
    channel: string
    status: string
}

type PosTransaction = {
    id: string
    transaction_number: string
    order_id: string
}

type Customer = {
    id: string
    full_name: string
    email: string | null
}

function money(amount: number, currency: string) {
    try {
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: currency || 'PHP',
        }).format(amount)
    } catch {
        return `${currency || 'PHP'} ${amount.toFixed(2)}`
    }
}

function dateTime(value: string) {
    return new Date(value).toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

export function ReceiptsPage() {
    const [receipts, setReceipts] = useState<Receipt[]>([])
    const [orders, setOrders] = useState<Order[]>([])
    const [transactions, setTransactions] = useState<PosTransaction[]>([])
    const [customers, setCustomers] = useState<Customer[]>([])
    const [loading, setLoading] = useState(true)
    const [openingFile, setOpeningFile] = useState(false)
    const [search, setSearch] = useState('')
    const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const loadData = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [
                receiptResult,
                orderResult,
                transactionResult,
                customerResult,
            ] = await Promise.all([
                supabase
                    .from('receipts')
                    .select(`
                        id,
                        receipt_number,
                        order_id,
                        pos_transaction_id,
                        customer_id,
                        issued_by,
                        currency,
                        total_amount,
                        receipt_snapshot,
                        storage_bucket,
                        storage_path,
                        issued_at
                    `)
                    .order('issued_at', { ascending: false }),

                supabase
                    .from('sales_orders')
                    .select('id, order_number, customer_id, channel, status'),

                supabase
                    .from('pos_transactions')
                    .select('id, transaction_number, order_id'),

                supabase
                    .from('customers')
                    .select('id, full_name, email'),
            ])

            if (receiptResult.error) throw receiptResult.error
            if (orderResult.error) throw orderResult.error
            if (transactionResult.error) throw transactionResult.error
            if (customerResult.error) throw customerResult.error

            setReceipts((receiptResult.data ?? []) as Receipt[])
            setOrders((orderResult.data ?? []) as Order[])
            setTransactions((transactionResult.data ?? []) as PosTransaction[])
            setCustomers((customerResult.data ?? []) as Customer[])
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load receipts.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadData()
    }, [loadData])

    const filteredReceipts = receipts.filter((receipt) => {
        const order = orders.find((item) => item.id === receipt.order_id)
        const transaction = transactions.find(
            (item) => item.id === receipt.pos_transaction_id,
        )
        const customer = customers.find(
            (item) => item.id === receipt.customer_id,
        )

        const query = search.toLowerCase()

        return (
            receipt.receipt_number.toLowerCase().includes(query) ||
            (order?.order_number ?? '').toLowerCase().includes(query) ||
            (transaction?.transaction_number ?? '').toLowerCase().includes(query) ||
            (customer?.full_name ?? '').toLowerCase().includes(query)
        )
    })

    const totalReceipts = receipts.length

    const totalValuePHP = receipts
        .filter((receipt) => receipt.currency === 'PHP')
        .reduce((sum, receipt) => sum + Number(receipt.total_amount), 0)

    async function openReceiptFile(receipt: Receipt) {
        if (!receipt.storage_path) {
            setError('No stored receipt document is available for this record.')
            return
        }

        setError('')
        setSuccess('')
        setOpeningFile(true)

        try {
            const supabase = getSupabaseClient()

            const { data, error: fileError } = await supabase.storage
                .from(receipt.storage_bucket)
                .createSignedUrl(receipt.storage_path, 60)

            if (fileError) throw fileError

            if (!data?.signedUrl) {
                throw new Error('Unable to create a secure receipt link.')
            }

            window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
            setSuccess(`Receipt document ${receipt.receipt_number} opened.`)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to open receipt file.',
            )
        } finally {
            setOpeningFile(false)
        }
    }

    function getReceiptRelatedInfo(receipt: Receipt) {
        const order = orders.find((item) => item.id === receipt.order_id)
        const transaction = transactions.find(
            (item) => item.id === receipt.pos_transaction_id,
        )
        const customer = customers.find(
            (item) => item.id === receipt.customer_id,
        )

        return { order, transaction, customer }
    }

    return (
        <div className="beauty-page space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="beauty-eyebrow">Administration</p>
                    <h1 className="beauty-heading mt-1 text-3xl">
                        Receipts Management
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        View issued receipts and review customer transaction records.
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
                    <div className="flex items-start justify-between gap-3">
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

            {success && (
                <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                    <div className="flex items-start justify-between gap-3">
                        <p>{success}</p>
                        <button
                            type="button"
                            onClick={() => setSuccess('')}
                            className="font-semibold underline"
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Total Issued Receipts
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-stone-800">
                        {totalReceipts}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        All recorded receipt documents
                    </p>
                </div>

                <div className="beauty-card p-5">
                    <p className="text-sm font-medium text-stone-500">
                        Total Receipt Value (PHP)
                    </p>
                    <p className="mt-3 text-2xl font-semibold text-stone-800">
                        {money(totalValuePHP, 'PHP')}
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                        Combined value of PHP receipts only
                    </p>
                </div>
            </div>

            {selectedReceipt && (
                <section className="beauty-card space-y-5 p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="beauty-eyebrow">Receipt Details</p>
                            <h2 className="mt-1 text-xl font-semibold text-stone-800">
                                {selectedReceipt.receipt_number}
                            </h2>
                            <p className="mt-1 text-sm text-stone-500">
                                Issued {dateTime(selectedReceipt.issued_at)}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => setSelectedReceipt(null)}
                            className="rounded-xl px-3 py-2 text-sm font-medium text-stone-500 transition hover:bg-stone-100"
                        >
                            Close
                        </button>
                    </div>

                    <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-4 sm:p-6">
                        {(() => {
                            const snapshot = selectedReceipt.receipt_snapshot
                            const items = Array.isArray(snapshot.items)
                                ? snapshot.items as Record<string, unknown>[]
                                : []

                            const { order, transaction, customer } =
                                getReceiptRelatedInfo(selectedReceipt)

                            return (
                                <div className="space-y-5">
                                    <div className="border-b border-rose-200 pb-4 text-center">
                                        <h3 className="text-xl font-bold tracking-wide text-stone-800">
                                            {String(snapshot.business_name ?? 'GLOWELLE BEAUTY & CARE')}
                                        </h3>
                                        <p className="mt-1 text-xs text-stone-500">
                                            Official Transaction Receipt
                                        </p>
                                    </div>

                                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                                        <div>
                                            <p className="text-xs text-stone-400">Receipt Number</p>
                                            <p className="mt-1 font-semibold text-stone-800">
                                                {selectedReceipt.receipt_number}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-stone-400">Order / Transaction</p>
                                            <p className="mt-1 font-semibold text-stone-800">
                                                {order?.order_number ??
                                                    transaction?.transaction_number ??
                                                    '—'}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-stone-400">Customer</p>
                                            <p className="mt-1 font-semibold text-stone-800">
                                                {customer?.full_name ?? 'Walk-in / Guest'}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-stone-400">Issued Date</p>
                                            <p className="mt-1 font-semibold text-stone-800">
                                                {dateTime(selectedReceipt.issued_at)}
                                            </p>
                                        </div>
                                    </div>

                                    {items.length > 0 ? (
                                        <div className="overflow-x-auto">
                                            <table className="w-full min-w-[450px] text-left text-sm">
                                                <thead>
                                                    <tr className="border-b border-rose-200 text-xs uppercase tracking-wide text-stone-500">
                                                        <th className="py-3 pr-3">Item</th>
                                                        <th className="px-3 py-3">Qty</th>
                                                        <th className="px-3 py-3 text-right">Unit Price</th>
                                                        <th className="py-3 pl-3 text-right">Total</th>
                                                    </tr>
                                                </thead>

                                                <tbody>
                                                    {items.map((item, index) => (
                                                        <tr
                                                            key={index}
                                                            className="border-b border-rose-100"
                                                        >
                                                            <td className="py-3 pr-3 font-medium text-stone-700">
                                                                {String(item.product_name ?? 'Product')}
                                                                <p className="mt-1 text-xs font-normal text-stone-400">
                                                                    {String(item.variant_name ?? '')}
                                                                </p>
                                                            </td>

                                                            <td className="px-3 py-3 text-stone-600">
                                                                {String(item.quantity ?? 0)}
                                                            </td>

                                                            <td className="px-3 py-3 text-right text-stone-600">
                                                                {money(
                                                                    Number(item.unit_price ?? 0),
                                                                    selectedReceipt.currency,
                                                                )}
                                                            </td>

                                                            <td className="py-3 pl-3 text-right font-medium text-stone-800">
                                                                {money(
                                                                    Number(item.line_total ?? 0),
                                                                    selectedReceipt.currency,
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <p className="rounded-xl bg-white/70 p-4 text-center text-sm text-stone-500">
                                            No item breakdown is available in this receipt snapshot.
                                        </p>
                                    )}

                                    <div className="ml-auto max-w-xs space-y-3 border-t border-rose-200 pt-4 text-sm">
                                        {[
                                            ['Subtotal', snapshot.subtotal_amount],
                                            ['Discount', snapshot.discount_amount],
                                            ['Tax', snapshot.tax_amount],
                                            ['Shipping', snapshot.shipping_amount],
                                        ].map(([label, value]) => (
                                            <div
                                                key={String(label)}
                                                className="flex justify-between gap-4"
                                            >
                                                <span className="text-stone-500">
                                                    {String(label)}
                                                </span>
                                                <span className="font-medium text-stone-700">
                                                    {money(
                                                        Number(value ?? 0),
                                                        selectedReceipt.currency,
                                                    )}
                                                </span>
                                            </div>
                                        ))}

                                        <div className="flex justify-between gap-4 border-t border-rose-200 pt-3 text-base font-bold text-stone-800">
                                            <span>Total</span>
                                            <span>
                                                {money(
                                                    Number(
                                                        snapshot.total_amount ??
                                                        selectedReceipt.total_amount,
                                                    ),
                                                    selectedReceipt.currency,
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )
                        })()}
                    </div>

                    {selectedReceipt.storage_path ? (
                        <button
                            type="button"
                            onClick={() => void openReceiptFile(selectedReceipt)}
                            disabled={openingFile}
                            className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {openingFile
                                ? 'Opening Receipt...'
                                : 'Open Stored Receipt Document'}
                        </button>
                    ) : (
                        <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-500">
                            No stored receipt document is attached to this record. The receipt details above are available from the saved receipt snapshot.
                        </p>
                    )}
                </section>
            )}

            <section className="beauty-card overflow-hidden">
                <div className="space-y-4 border-b border-stone-100 p-5 sm:p-6">
                    <div>
                        <p className="beauty-eyebrow">Receipt Records</p>
                        <h2 className="mt-1 text-xl font-semibold text-stone-800">
                            Issued Receipt Records
                        </h2>
                        <p className="mt-1 text-sm text-stone-500">
                            Search and view receipts issued for online orders and POS transactions.
                        </p>
                    </div>

                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search receipt, order, transaction, or customer..."
                        className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
                    />
                </div>

                {loading ? (
                    <p className="p-6 text-sm text-stone-500">
                        Loading receipts...
                    </p>
                ) : filteredReceipts.length === 0 ? (
                    <div className="p-10 text-center">
                        <p className="font-medium text-stone-700">
                            No receipt records found.
                        </p>
                        <p className="mt-1 text-sm text-stone-400">
                            Try another search or check back after a receipt is issued.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[900px] text-left text-sm">
                            <thead className="bg-rose-50/70 text-xs uppercase tracking-wide text-stone-500">
                                <tr>
                                    <th className="px-5 py-4">Receipt Number</th>
                                    <th className="px-5 py-4">Order / Transaction</th>
                                    <th className="px-5 py-4">Customer</th>
                                    <th className="px-5 py-4">Amount</th>
                                    <th className="px-5 py-4">Issued Date</th>
                                    <th className="px-5 py-4">Document</th>
                                    <th className="px-5 py-4">Action</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {filteredReceipts.map((receipt) => {
                                    const { order, transaction, customer } =
                                        getReceiptRelatedInfo(receipt)

                                    return (
                                        <tr
                                            key={receipt.id}
                                            className="transition hover:bg-rose-50/30"
                                        >
                                            <td className="px-5 py-4 font-semibold text-stone-800">
                                                {receipt.receipt_number}
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-medium text-stone-700">
                                                    {order?.order_number ??
                                                        transaction?.transaction_number ??
                                                        '—'}
                                                </p>
                                                <p className="mt-1 text-xs text-stone-400">
                                                    {transaction ? 'POS' : order?.channel ?? 'Transaction'}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-medium text-stone-700">
                                                    {customer?.full_name ?? 'Walk-in / Guest'}
                                                </p>
                                                <p className="mt-1 text-xs text-stone-400">
                                                    {customer?.email ?? ''}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4 font-semibold text-stone-800">
                                                {money(
                                                    Number(receipt.total_amount),
                                                    receipt.currency,
                                                )}
                                            </td>

                                            <td className="px-5 py-4 text-stone-500">
                                                {dateTime(receipt.issued_at)}
                                            </td>

                                            <td className="px-5 py-4">
                                                {receipt.storage_path ? (
                                                    <span className="inline-flex rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                                                        Available
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-500">
                                                        Snapshot only
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-5 py-4">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedReceipt(receipt)
                                                        setError('')
                                                        setSuccess('')
                                                    }}
                                                    className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
                                                >
                                                    View Receipt
                                                </button>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                <div className="border-t border-stone-100 px-5 py-3 text-xs text-stone-400">
                    Showing {filteredReceipts.length} of {receipts.length} receipt records
                </div>
            </section>
        </div>
    )
}
