
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type PurchaseOrder = {
    id: string
    po_number: string
    supplier_id: string
    status: string
    currency: string
    suppliers: { name: string } | null
}

type PurchaseOrderItem = {
    id: string
    purchase_order_id: string
    variant_id: string
    quantity_ordered: number
    quantity_received: number
    unit_cost: number
    product_variants: {
        sku: string
        variant_name: string
        products: { name: string } | null
    } | null
}

type Delivery = {
    id: string
    delivery_number: string
    purchase_order_id: string
    supplier_id: string
    status: string
    supplier_invoice_number: string | null
    received_at: string
    received_by: string | null
    notes: string | null
    purchase_orders: { po_number: string } | null
    suppliers: { name: string } | null
}

type DeliveryItemDraft = {
    purchase_order_item_id: string
    quantity_received: number
    unit_cost: string
    batch_number: string
    expiry_date: string
}

const emptyDeliveryItem: DeliveryItemDraft = {
    purchase_order_item_id: '',
    quantity_received: 1,
    unit_cost: '',
    batch_number: '',
    expiry_date: '',
}

function formatDate(value: string) {
    if (!value) return '—'

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) return '—'

    return date.toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    })
}

export function DeliveriesPage() {
    const [orders, setOrders] = useState<PurchaseOrder[]>([])
    const [deliveries, setDeliveries] = useState<Delivery[]>([])
    const [poItems, setPoItems] = useState<PurchaseOrderItem[]>([])

    const [selectedOrder, setSelectedOrder] = useState('')
    const [items, setItems] = useState<DeliveryItemDraft[]>([
        { ...emptyDeliveryItem },
    ])

    const [invoiceNumber, setInvoiceNumber] = useState('')
    const [notes, setNotes] = useState('')

    const [showForm, setShowForm] = useState(false)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const loadData = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [orderResult, deliveryResult] = await Promise.all([
                supabase
                    .from('purchase_orders')
                    .select(`
                        id,
                        po_number,
                        supplier_id,
                        status,
                        currency,
                        suppliers ( name )
                    `)
                    .in('status', ['submitted', 'partially_received'])
                    .order('created_at', { ascending: false }),

                supabase
                    .from('supplier_deliveries')
                    .select(`
                        id,
                        delivery_number,
                        purchase_order_id,
                        supplier_id,
                        status,
                        supplier_invoice_number,
                        received_at,
                        received_by,
                        notes,
                        purchase_orders ( po_number ),
                        suppliers ( name )
                    `)
                    .order('received_at', { ascending: false }),
            ])

            if (orderResult.error) throw orderResult.error
            if (deliveryResult.error) throw deliveryResult.error

            setOrders((orderResult.data ?? []) as unknown as PurchaseOrder[])
            setDeliveries((deliveryResult.data ?? []) as unknown as Delivery[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load delivery records.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadData()
    }, [loadData])

    const loadPurchaseOrderItems = useCallback(async (orderId: string) => {
        setPoItems([])

        if (!orderId) return

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('purchase_order_items')
                .select(`
                    id,
                    purchase_order_id,
                    variant_id,
                    quantity_ordered,
                    quantity_received,
                    unit_cost,
                    product_variants (
                        sku,
                        variant_name,
                        products ( name )
                    )
                `)
                .eq('purchase_order_id', orderId)
                .order('id')

            if (queryError) throw queryError

            const availableItems = (data ?? []).filter(
                (item) => item.quantity_received < item.quantity_ordered,
            ) as unknown as PurchaseOrderItem[]

            setPoItems(availableItems)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load purchase order items.',
            )
        }
    }, [])

    useEffect(() => {
        void loadPurchaseOrderItems(selectedOrder)
    }, [selectedOrder, loadPurchaseOrderItems])

    function updateItem(
        index: number,
        changes: Partial<DeliveryItemDraft>,
    ) {
        setItems((current) =>
            current.map((item, itemIndex) =>
                itemIndex === index ? { ...item, ...changes } : item,
            ),
        )
    }

    function resetForm() {
        setSelectedOrder('')
        setItems([{ ...emptyDeliveryItem }])
        setInvoiceNumber('')
        setNotes('')
        setPoItems([])
        setShowForm(false)
    }

    async function receiveDelivery(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setSuccess('')

        if (!selectedOrder) {
            setError('Please select a purchase order.')
            return
        }

        if (items.length === 0 || items.some(
            (item) =>
                !item.purchase_order_item_id ||
                !Number.isInteger(item.quantity_received) ||
                item.quantity_received <= 0 ||
                (
                    item.unit_cost !== '' &&
                    (
                        !Number.isFinite(Number(item.unit_cost)) ||
                        Number(item.unit_cost) < 0
                    )
                ),
        )) {
            setError('Enter valid delivery items, quantities, and costs.')
            return
        }

        if (
            new Set(items.map((item) => item.purchase_order_item_id)).size !==
            items.length
        ) {
            setError('Each purchase order item can only appear once.')
            return
        }

        for (const item of items) {
            const poItem = poItems.find(
                (candidate) => candidate.id === item.purchase_order_item_id,
            )

            if (!poItem) {
                setError(
                    'One selected item does not belong to this open purchase order.',
                )
                return
            }

            const remaining =
                poItem.quantity_ordered - poItem.quantity_received

            if (item.quantity_received > remaining) {
                setError(
                    `Received quantity cannot exceed the remaining ${remaining} units for ${poItem.product_variants?.products?.name ?? 'the selected product'}.`,
                )
                return
            }
        }

        setSaving(true)

        try {
            const supabase = getSupabaseClient()

            const deliveryItems = items.map((item) => ({
                purchase_order_item_id: item.purchase_order_item_id,
                quantity_received: item.quantity_received,
                ...(item.unit_cost !== ''
                    ? { unit_cost: Number(item.unit_cost) }
                    : {}),
                ...(item.batch_number.trim()
                    ? { batch_number: item.batch_number.trim() }
                    : {}),
                ...(item.expiry_date
                    ? { expiry_date: item.expiry_date }
                    : {}),
            }))

            const { data, error: rpcError } = await supabase.rpc(
                'receive_supplier_delivery',
                {
                    p_purchase_order_id: selectedOrder,
                    p_items: deliveryItems,
                    p_supplier_invoice_number: invoiceNumber.trim() || null,
                    p_notes: notes.trim() || null,
                },
            )

            if (rpcError) throw rpcError

            const result = data as {
                delivery_number?: string
                po_status?: string
            }

            setSuccess(
                `Delivery ${result?.delivery_number ?? ''} recorded successfully. Purchase order status: ${result?.po_status ?? 'updated'}.`,
            )

            resetForm()
            await loadData()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to receive delivery.',
            )
        } finally {
            setSaving(false)
        }
    }

    const inputClass =
        'mt-2 w-full rounded-xl border border-[#eadbd7] bg-[#fffdfb] px-4 py-3 text-sm text-[#493a38] outline-none transition placeholder:text-[#b6a5a0] focus:border-[#c58c91] focus:ring-2 focus:ring-[#f3e2e2]'

    return (
        <div className="beauty-page space-y-7">
            {/* Page Header */}
            <div className="relative overflow-hidden rounded-[2rem] border border-[#eadbd7] bg-gradient-to-br from-[#fffaf7] via-[#f9eeee] to-[#f2e2dc] p-7 shadow-beauty sm:p-9">
                <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                    <div>
                        <p className="beauty-eyebrow">
                            GLOWELLE · INVENTORY MANAGEMENT
                        </p>

                        <h1 className="beauty-heading mt-3 text-4xl text-[#493a38] sm:text-5xl">
                            Supplier Deliveries
                        </h1>

                        <p className="mt-3 max-w-xl text-sm leading-6 text-[#806d68]">
                            Record incoming supplier deliveries, track received
                            products, and keep inventory updated.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => void loadData()}
                            disabled={loading || saving}
                            className="beauty-button-outline disabled:opacity-50"
                        >
                            {loading ? 'Refreshing...' : 'Refresh'}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setShowForm(!showForm)
                                setError('')
                                setSuccess('')
                            }}
                            className="beauty-button"
                        >
                            {showForm ? 'Close Form' : '+ Receive Delivery'}
                        </button>
                    </div>
                </div>

                <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/60" />
                <div className="pointer-events-none absolute -bottom-24 right-32 h-52 w-52 rounded-full bg-white/30 blur-2xl" />
            </div>

            {/* Notifications */}
            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    {error}
                </div>
            )}

            {success && (
                <div className="rounded-2xl border border-[#d9e8d9] bg-[#f1f8f0] p-4 text-sm text-[#52744e]">
                    {success}
                </div>
            )}

            {/* Statistics */}
            <div className="grid gap-5 sm:grid-cols-3">
                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Open Purchase Orders
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {orders.length}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Orders awaiting completion
                    </p>
                </div>

                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Recorded Deliveries
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {deliveries.length}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Total delivery records
                    </p>
                </div>

                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Fully Received Orders
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {deliveries.length > 0
                            ? orders.filter((order) => order.status === 'received').length
                            : 0}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Completed purchase orders
                    </p>
                </div>
            </div>

            {/* Receive Delivery Form */}
            {showForm && (
                <form
                    onSubmit={receiveDelivery}
                    className="beauty-card space-y-6 p-6 sm:p-8"
                >
                    <div className="border-b border-[#f0e5e1] pb-5">
                        <p className="beauty-eyebrow">INCOMING STOCK</p>
                        <h2 className="beauty-heading mt-2 text-3xl text-[#493a38]">
                            Record Supplier Delivery
                        </h2>
                        <p className="mt-2 text-sm text-[#927e78]">
                            Select an open purchase order and enter the products received.
                        </p>
                    </div>

                    {orders.length === 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
                            No submitted or partially received purchase orders are available.
                            Create and submit a purchase order before recording a delivery.
                        </div>
                    )}

                    <label className="block text-sm font-semibold text-[#66514c]">
                        Purchase Order *
                        <select
                            required
                            value={selectedOrder}
                            onChange={(event) => {
                                setSelectedOrder(event.target.value)
                                setItems([{ ...emptyDeliveryItem }])
                                setError('')
                            }}
                            className={inputClass}
                        >
                            <option value="">Select purchase order</option>
                            {orders.map((order) => (
                                <option key={order.id} value={order.id}>
                                    {order.po_number} — {order.suppliers?.name ?? 'Supplier'} ({order.status})
                                </option>
                            ))}
                        </select>
                    </label>

                    {selectedOrder && (
                        <div className="space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="beauty-eyebrow">DELIVERY CONTENTS</p>
                                    <h3 className="beauty-heading mt-1 text-2xl text-[#493a38]">
                                        Items to Receive
                                    </h3>
                                </div>

                                <button
                                    type="button"
                                    disabled={poItems.length === 0}
                                    onClick={() =>
                                        setItems((current) => [
                                            ...current,
                                            { ...emptyDeliveryItem },
                                        ])
                                    }
                                    className="beauty-button-outline disabled:opacity-40"
                                >
                                    + Add Item
                                </button>
                            </div>

                            {poItems.length === 0 ? (
                                <div className="rounded-xl bg-[#fff8f5] p-5 text-sm text-[#927e78]">
                                    No outstanding items remain on this purchase order.
                                </div>
                            ) : (
                                items.map((item, index) => {
                                    const selectedPoItem = poItems.find(
                                        (candidate) =>
                                            candidate.id === item.purchase_order_item_id,
                                    )

                                    return (
                                        <div
                                            key={index}
                                            className="space-y-4 rounded-2xl border border-[#eadbd7] bg-[#fffdfb] p-5"
                                        >
                                            <div className="flex items-center justify-between">
                                                <p className="text-sm font-semibold tracking-wider text-[#a47778]">
                                                    DELIVERY ITEM {index + 1}
                                                </p>

                                                <button
                                                    type="button"
                                                    disabled={items.length === 1}
                                                    onClick={() =>
                                                        setItems((current) =>
                                                            current.filter(
                                                                (_, itemIndex) =>
                                                                    itemIndex !== index,
                                                            ),
                                                        )
                                                    }
                                                    className="text-sm font-semibold text-red-500 disabled:opacity-30"
                                                >
                                                    Remove
                                                </button>
                                            </div>

                                            <div className="grid gap-4 sm:grid-cols-2">
                                                <label className="text-sm font-semibold text-[#66514c]">
                                                    Purchase Order Item *
                                                    <select
                                                        required
                                                        value={item.purchase_order_item_id}
                                                        onChange={(event) => {
                                                            const poItem = poItems.find(
                                                                (candidate) =>
                                                                    candidate.id === event.target.value,
                                                            )

                                                            updateItem(index, {
                                                                purchase_order_item_id: event.target.value,
                                                                unit_cost: poItem
                                                                    ? String(poItem.unit_cost)
                                                                    : '',
                                                            })
                                                        }}
                                                        className={inputClass}
                                                    >
                                                        <option value="">
                                                            Select product
                                                        </option>

                                                        {poItems.map((poItem) => (
                                                            <option
                                                                key={poItem.id}
                                                                value={poItem.id}
                                                            >
                                                                {poItem.product_variants?.products?.name ?? 'Product'} — {poItem.product_variants?.variant_name ?? 'Variant'} ({poItem.product_variants?.sku ?? 'No SKU'})
                                                            </option>
                                                        ))}
                                                    </select>
                                                </label>

                                                <label className="text-sm font-semibold text-[#66514c]">
                                                    Quantity Received *
                                                    <input
                                                        required
                                                        type="number"
                                                        min="1"
                                                        max={
                                                            selectedPoItem
                                                                ? selectedPoItem.quantity_ordered -
                                                                selectedPoItem.quantity_received
                                                                : undefined
                                                        }
                                                        step="1"
                                                        value={item.quantity_received}
                                                        onChange={(event) =>
                                                            updateItem(index, {
                                                                quantity_received: Number(
                                                                    event.target.value,
                                                                ),
                                                            })
                                                        }
                                                        className={inputClass}
                                                    />
                                                </label>

                                                <label className="text-sm font-semibold text-[#66514c]">
                                                    Unit Cost
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={item.unit_cost}
                                                        onChange={(event) =>
                                                            updateItem(index, {
                                                                unit_cost: event.target.value,
                                                            })
                                                        }
                                                        className={inputClass}
                                                    />
                                                </label>

                                                <label className="text-sm font-semibold text-[#66514c]">
                                                    Batch Number
                                                    <input
                                                        value={item.batch_number}
                                                        onChange={(event) =>
                                                            updateItem(index, {
                                                                batch_number: event.target.value,
                                                            })
                                                        }
                                                        placeholder="Enter batch number"
                                                        className={inputClass}
                                                    />
                                                </label>

                                                <label className="text-sm font-semibold text-[#66514c] sm:col-span-2">
                                                    Expiry Date
                                                    <input
                                                        type="date"
                                                        value={item.expiry_date}
                                                        onChange={(event) =>
                                                            updateItem(index, {
                                                                expiry_date: event.target.value,
                                                            })
                                                        }
                                                        className={inputClass}
                                                    />
                                                </label>
                                            </div>

                                            {selectedPoItem && (
                                                <div className="rounded-xl bg-[#f9eeee] px-4 py-3 text-sm text-[#806d68]">
                                                    <span className="font-semibold text-[#a47778]">
                                                        Remaining quantity:
                                                    </span>{' '}
                                                    {selectedPoItem.quantity_ordered -
                                                        selectedPoItem.quantity_received}{' '}
                                                    units
                                                </div>
                                            )}
                                        </div>
                                    )
                                })
                            )}
                        </div>
                    )}

                    <div className="grid gap-5 sm:grid-cols-2">
                        <label className="text-sm font-semibold text-[#66514c]">
                            Supplier Invoice Number
                            <input
                                value={invoiceNumber}
                                onChange={(event) =>
                                    setInvoiceNumber(event.target.value)
                                }
                                placeholder="Enter invoice number"
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Delivery Notes
                            <textarea
                                rows={3}
                                value={notes}
                                onChange={(event) => setNotes(event.target.value)}
                                placeholder="Enter delivery notes..."
                                className={inputClass}
                            />
                        </label>
                    </div>

                    <div className="flex flex-wrap gap-3 border-t border-[#f0e5e1] pt-5">
                        <button
                            type="submit"
                            disabled={
                                saving ||
                                !selectedOrder ||
                                poItems.length === 0
                            }
                            className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {saving ? 'Recording Delivery...' : 'Confirm Received Delivery'}
                        </button>

                        <button
                            type="button"
                            onClick={resetForm}
                            disabled={saving}
                            className="beauty-button-outline disabled:opacity-50"
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            )}

            {/* Delivery History */}
            <section className="beauty-card overflow-hidden">
                <div className="border-b border-[#f0e5e1] p-6">
                    <p className="beauty-eyebrow">DELIVERY RECORDS</p>
                    <h2 className="beauty-heading mt-2 text-3xl text-[#493a38]">
                        Delivery History
                    </h2>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Review supplier deliveries previously recorded in the system.
                    </p>
                </div>

                {loading ? (
                    <div className="p-10 text-center text-sm text-[#927e78]">
                        Loading delivery history...
                    </div>
                ) : deliveries.length === 0 ? (
                    <div className="px-6 py-16 text-center">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f8eae8] text-3xl text-[#bd898c]">
                            ♡
                        </div>

                        <h3 className="mt-4 text-lg font-semibold text-[#493a38]">
                            No Deliveries Recorded
                        </h3>

                        <p className="mt-2 text-sm text-[#927e78]">
                            Supplier delivery records will appear here after you receive an order.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="border-b border-[#f0e5e1] px-6 py-3">
                            <p className="text-xs font-medium text-[#927e78]">
                                Showing {deliveries.length} delivery records
                            </p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[850px] text-left text-sm">
                                <thead className="bg-[#fbf3f0] text-[11px] uppercase tracking-[0.13em] text-[#92736e]">
                                    <tr>
                                        <th className="px-5 py-4 font-semibold">
                                            Delivery Number
                                        </th>
                                        <th className="px-5 py-4 font-semibold">
                                            Purchase Order
                                        </th>
                                        <th className="px-5 py-4 font-semibold">
                                            Supplier
                                        </th>
                                        <th className="px-5 py-4 font-semibold">
                                            Invoice Number
                                        </th>
                                        <th className="px-5 py-4 font-semibold">
                                            Received At
                                        </th>
                                        <th className="px-5 py-4 font-semibold">
                                            Status
                                        </th>
                                    </tr>
                                </thead>

                                <tbody className="divide-y divide-[#f3eae6]">
                                    {deliveries.map((delivery) => (
                                        <tr
                                            key={delivery.id}
                                            className="transition hover:bg-[#fffaf8]"
                                        >
                                            <td className="px-5 py-4 font-semibold text-[#a47778]">
                                                {delivery.delivery_number}
                                            </td>

                                            <td className="px-5 py-4 font-medium text-[#493a38]">
                                                {delivery.purchase_orders?.po_number ?? '—'}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {delivery.suppliers?.name ?? '—'}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {delivery.supplier_invoice_number || '—'}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {formatDate(delivery.received_at)}
                                            </td>

                                            <td className="px-5 py-4">
                                                <span className="inline-flex rounded-full bg-[#eaf3e9] px-3 py-1 text-xs font-semibold text-[#52744e]">
                                                    {delivery.status.replace(/_/g, ' ')}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </section>
        </div>
    )
}
