
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type Supplier = {
    id: string
    code: string
    name: string
}

type Variant = {
    id: string
    sku: string
    variant_name: string
    currency: string
    products: { name: string } | null
}

type PurchaseOrder = {
    id: string
    po_number: string
    supplier_id: string
    status: string
    ordered_at: string | null
    expected_delivery_date: string | null
    currency: string
    subtotal_amount: number
    tax_amount: number
    shipping_amount: number
    total_amount: number
    notes: string | null
    suppliers: { name: string } | null
}

type DraftItem = {
    variant_id: string
    quantity_ordered: number
    unit_cost: number
}

const emptyItem: DraftItem = {
    variant_id: '',
    quantity_ordered: 1,
    unit_cost: 0,
}

export function PurchaseOrdersPage() {
    const [orders, setOrders] = useState<PurchaseOrder[]>([])
    const [suppliers, setSuppliers] = useState<Supplier[]>([])
    const [variants, setVariants] = useState<Variant[]>([])
    const [supplierId, setSupplierId] = useState('')
    const [expectedDate, setExpectedDate] = useState('')
    const [notes, setNotes] = useState('')
    const [items, setItems] = useState<DraftItem[]>([{ ...emptyItem }])
    const [tax, setTax] = useState('0')
    const [shipping, setShipping] = useState('0')
    const [showForm, setShowForm] = useState(false)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [submittingId, setSubmittingId] = useState('')
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const loadData = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [orderResult, supplierResult, variantResult] = await Promise.all([
                supabase
                    .from('purchase_orders')
                    .select(`
                        id,
                        po_number,
                        supplier_id,
                        status,
                        ordered_at,
                        expected_delivery_date,
                        currency,
                        subtotal_amount,
                        tax_amount,
                        shipping_amount,
                        total_amount,
                        notes,
                        suppliers ( name )
                    `)
                    .order('created_at', { ascending: false }),

                supabase
                    .from('suppliers')
                    .select('id, code, name')
                    .eq('is_active', true)
                    .order('name'),

                supabase
                    .from('product_variants')
                    .select('id, sku, variant_name, currency, products(name)')
                    .eq('is_active', true)
                    .order('sku'),
            ])

            if (orderResult.error) throw orderResult.error
            if (supplierResult.error) throw supplierResult.error
            if (variantResult.error) throw variantResult.error

            setOrders((orderResult.data ?? []) as unknown as PurchaseOrder[])
            setSuppliers((supplierResult.data ?? []) as Supplier[])
            setVariants((variantResult.data ?? []) as unknown as Variant[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load purchase order data.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadData()
    }, [loadData])

    const subtotal = items.reduce(
        (total, item) => total + item.quantity_ordered * item.unit_cost,
        0,
    )

    const total = subtotal + Number(tax || 0) + Number(shipping || 0)

    const orderCurrency =
        variants.find((variant) => variant.id === items[0]?.variant_id)?.currency ?? 'PHP'

    function updateItem(index: number, changes: Partial<DraftItem>) {
        setItems((current) =>
            current.map((item, itemIndex) =>
                itemIndex === index ? { ...item, ...changes } : item,
            ),
        )
    }

    async function submitPurchaseOrder(order: PurchaseOrder) {
        if (order.status !== 'draft') return

        const confirmed = window.confirm(
            `Submit purchase order ${order.po_number}? Once submitted, it will become available for recording supplier deliveries.`,
        )

        if (!confirmed) return

        setError('')
        setSuccess('')
        setSubmittingId(order.id)

        try {
            const supabase = getSupabaseClient()

            const { data, error: updateError } = await supabase
                .from('purchase_orders')
                .update({ status: 'submitted' })
                .eq('id', order.id)
                .eq('status', 'draft')
                .select('id, status')
                .single()

            if (updateError) throw updateError

            if (!data || data.status !== 'submitted') {
                throw new Error('The purchase order was not submitted.')
            }

            setSuccess(
                `Purchase order ${order.po_number} was submitted successfully. It is now available in Supplier Deliveries.`,
            )

            await loadData()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to submit purchase order.',
            )
        } finally {
            setSubmittingId('')
        }
    }

    async function createPurchaseOrder(
        event: React.FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()
        setError('')
        setSuccess('')

        if (!supplierId) {
            setError('Please select a supplier.')
            return
        }

        if (
            items.length === 0 ||
            items.some(
                (item) =>
                    !item.variant_id ||
                    !Number.isInteger(item.quantity_ordered) ||
                    item.quantity_ordered <= 0 ||
                    !Number.isFinite(item.unit_cost) ||
                    item.unit_cost < 0,
            )
        ) {
            setError(
                'Choose a product variant and enter valid quantities and costs.',
            )
            return
        }

        if (new Set(items.map((item) => item.variant_id)).size !== items.length) {
            setError('Each product variant should appear only once in this order.')
            return
        }

        const selectedCurrencies = new Set(
            items.map(
                (item) =>
                    variants.find((variant) => variant.id === item.variant_id)?.currency,
            ),
        )

        if (selectedCurrencies.size !== 1 || selectedCurrencies.has(undefined)) {
            setError('All products in one purchase order must use the same currency.')
            return
        }

        if (
            !Number.isFinite(Number(tax)) ||
            Number(tax) < 0 ||
            !Number.isFinite(Number(shipping)) ||
            Number(shipping) < 0
        ) {
            setError('Tax and shipping amounts must be valid non-negative amounts.')
            return
        }

        setSaving(true)

        try {
            const supabase = getSupabaseClient()
            const { data: userResult, error: userError } =
                await supabase.auth.getUser()

            if (userError) throw userError

            if (!userResult.user) {
                throw new Error('Your session has expired. Please log in again.')
            }

            const currency = [...selectedCurrencies][0]!

            const { data: order, error: orderError } = await supabase
                .from('purchase_orders')
                .insert({
                    supplier_id: supplierId,
                    status: 'draft',
                    expected_delivery_date: expectedDate || null,
                    currency,
                    subtotal_amount: subtotal,
                    tax_amount: Number(tax),
                    shipping_amount: Number(shipping),
                    total_amount: total,
                    notes: notes.trim() || null,
                    created_by: userResult.user.id,
                })
                .select('id')
                .single()

            if (orderError) throw orderError

            const orderItems = items.map((item) => ({
                purchase_order_id: order.id,
                variant_id: item.variant_id,
                quantity_ordered: item.quantity_ordered,
                quantity_received: 0,
                unit_cost: item.unit_cost,
                line_total: item.quantity_ordered * item.unit_cost,
            }))

            const { error: itemError } = await supabase
                .from('purchase_order_items')
                .insert(orderItems)

            if (itemError) {
                await supabase
                    .from('purchase_orders')
                    .delete()
                    .eq('id', order.id)

                throw itemError
            }

            setSuccess('Purchase order created successfully as a draft.')
            setSupplierId('')
            setExpectedDate('')
            setNotes('')
            setItems([{ ...emptyItem }])
            setTax('0')
            setShipping('0')
            setShowForm(false)

            await loadData()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to create purchase order.',
            )
        } finally {
            setSaving(false)
        }
    }

    function formatMoney(value: number, currency: string) {
        try {
            return new Intl.NumberFormat('en-PH', {
                style: 'currency',
                currency,
            }).format(Number(value))
        } catch {
            return `${currency} ${Number(value).toFixed(2)}`
        }
    }

    const inputClass =
        'mt-2 w-full rounded-xl border border-[#eadbd7] bg-[#fffdfb] px-4 py-3 text-sm text-[#493a38] outline-none transition placeholder:text-[#b6a5a0] focus:border-[#c58c91] focus:ring-2 focus:ring-[#f3e2e2]'

    return (
        <div className="beauty-page space-y-7">
            <div className="relative overflow-hidden rounded-[2rem] border border-[#eadbd7] bg-gradient-to-br from-[#fffaf7] via-[#f9eeee] to-[#f2e2dc] p-7 shadow-beauty sm:p-9">
                <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                    <div>
                        <p className="beauty-eyebrow">GLOWELLE · ADMINISTRATION</p>
                        <h1 className="beauty-heading mt-3 text-4xl text-[#493a38] sm:text-5xl">
                            Purchase Orders
                        </h1>
                        <p className="mt-3 max-w-xl text-sm leading-6 text-[#806d68]">
                            Manage supplier purchases, organize product orders,
                            and monitor expected deliveries in one place.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => void loadData()}
                            disabled={loading || saving || Boolean(submittingId)}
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
                            {showForm ? 'Close Form' : '+ Create Purchase Order'}
                        </button>
                    </div>
                </div>

                <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/60" />
                <div className="pointer-events-none absolute -bottom-24 right-32 h-52 w-52 rounded-full bg-white/30 blur-2xl" />
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Total Purchase Orders
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {orders.length}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Registered purchase records
                    </p>
                </div>

                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Draft Orders
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {orders.filter((order) => order.status === 'draft').length}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Orders awaiting submission
                    </p>
                </div>

                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Submitted Orders
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {orders.filter((order) => order.status === 'submitted').length}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Orders sent to suppliers
                    </p>
                </div>
            </div>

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

            {showForm && (
                <form
                    onSubmit={createPurchaseOrder}
                    className="beauty-card space-y-6 p-6 sm:p-8"
                >
                    <div className="beauty-divider pb-5">
                        <p className="beauty-eyebrow">PURCHASING MANAGEMENT</p>
                        <h2 className="beauty-heading mt-2 text-3xl text-[#493a38]">
                            New Purchase Order
                        </h2>
                        <p className="mt-2 text-sm text-[#927e78]">
                            Select a supplier and add the products you want to order.
                        </p>
                    </div>

                    {suppliers.length === 0 && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
                            Add or activate a supplier before creating a purchase order.
                        </p>
                    )}

                    {variants.length === 0 && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
                            No active product variants are available. Add active product variants before creating an order.
                        </p>
                    )}

                    <div className="grid gap-5 sm:grid-cols-2">
                        <label className="text-sm font-semibold text-[#66514c]">
                            Supplier *
                            <select
                                required
                                value={supplierId}
                                onChange={(event) => setSupplierId(event.target.value)}
                                className={inputClass}
                            >
                                <option value="">Select supplier</option>
                                {suppliers.map((supplier) => (
                                    <option key={supplier.id} value={supplier.id}>
                                        {supplier.code} — {supplier.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Expected Delivery Date
                            <input
                                type="date"
                                value={expectedDate}
                                onChange={(event) => setExpectedDate(event.target.value)}
                                className={inputClass}
                            />
                        </label>
                    </div>

                    <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="beauty-eyebrow">ORDER DETAILS</p>
                                <h3 className="beauty-heading mt-1 text-2xl text-[#493a38]">
                                    Order Items
                                </h3>
                            </div>

                            <button
                                type="button"
                                onClick={() =>
                                    setItems((current) => [
                                        ...current,
                                        { ...emptyItem },
                                    ])
                                }
                                className="beauty-button-outline"
                            >
                                + Add Item
                            </button>
                        </div>

                        {items.map((item, index) => (
                            <div
                                key={index}
                                className="rounded-2xl border border-[#eadbd7] bg-[#fffdfb] p-5"
                            >
                                <div className="mb-4 flex items-center justify-between">
                                    <p className="text-sm font-semibold text-[#a47778]">
                                        ITEM {index + 1}
                                    </p>

                                    <button
                                        type="button"
                                        disabled={items.length === 1}
                                        onClick={() =>
                                            setItems((current) =>
                                                current.filter(
                                                    (_, itemIndex) => itemIndex !== index,
                                                ),
                                            )
                                        }
                                        className="text-sm font-semibold text-red-500 disabled:opacity-30"
                                    >
                                        Remove
                                    </button>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                                    <label className="text-sm font-semibold text-[#66514c]">
                                        Product Variant
                                        <select
                                            required
                                            value={item.variant_id}
                                            onChange={(event) =>
                                                updateItem(index, {
                                                    variant_id: event.target.value,
                                                })
                                            }
                                            className={inputClass}
                                        >
                                            <option value="">Select variant</option>
                                            {variants.map((variant) => (
                                                <option
                                                    key={variant.id}
                                                    value={variant.id}
                                                >
                                                    {variant.products?.name ?? 'Product'} —{' '}
                                                    {variant.variant_name} ({variant.sku})
                                                </option>
                                            ))}
                                        </select>
                                    </label>

                                    <label className="text-sm font-semibold text-[#66514c]">
                                        Quantity
                                        <input
                                            required
                                            type="number"
                                            min="1"
                                            step="1"
                                            value={item.quantity_ordered}
                                            onChange={(event) =>
                                                updateItem(index, {
                                                    quantity_ordered: Number(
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
                                            required
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={item.unit_cost}
                                            onChange={(event) =>
                                                updateItem(index, {
                                                    unit_cost: Number(event.target.value),
                                                })
                                            }
                                            className={inputClass}
                                        />
                                    </label>
                                </div>

                                <div className="mt-4 flex justify-between border-t border-[#f0e5e1] pt-3 text-sm">
                                    <span className="text-[#927e78]">Item Subtotal</span>
                                    <strong className="text-[#493a38]">
                                        {formatMoney(
                                            item.quantity_ordered * item.unit_cost,
                                            variants.find((variant) => variant.id === item.variant_id)?.currency ?? 'PHP',
                                        )}
                                    </strong>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                        <label className="text-sm font-semibold text-[#66514c]">
                            Tax Amount
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={tax}
                                onChange={(event) => setTax(event.target.value)}
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Shipping Amount
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={shipping}
                                onChange={(event) => setShipping(event.target.value)}
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c] sm:col-span-2">
                            Additional Notes
                            <textarea
                                rows={3}
                                value={notes}
                                onChange={(event) => setNotes(event.target.value)}
                                placeholder="Enter any additional order instructions..."
                                className={inputClass}
                            />
                        </label>
                    </div>

                    <div className="rounded-2xl border border-[#eadbd7] bg-gradient-to-br from-[#fffaf7] to-[#f9eeee] p-6 text-sm">
                        <p className="beauty-eyebrow mb-4">ORDER SUMMARY</p>

                        <div className="flex justify-between text-[#806d68]">
                            <span>Subtotal</span>
                            <strong className="text-[#493a38]">
                                {formatMoney(subtotal, orderCurrency)}
                            </strong>
                        </div>

                        <div className="mt-3 flex justify-between text-[#806d68]">
                            <span>Tax</span>
                            <strong className="text-[#493a38]">
                                {formatMoney(Number(tax || 0), orderCurrency)}
                            </strong>
                        </div>

                        <div className="mt-3 flex justify-between text-[#806d68]">
                            <span>Shipping</span>
                            <strong className="text-[#493a38]">
                                {formatMoney(Number(shipping || 0), orderCurrency)}
                            </strong>
                        </div>

                        <div className="mt-4 flex justify-between border-t border-[#e7d3ce] pt-4 text-lg">
                            <strong className="text-[#493a38]">Grand Total</strong>
                            <strong className="text-[#a47778]">
                                {formatMoney(total, orderCurrency)}
                            </strong>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-3 border-t border-[#f0e5e1] pt-5">
                        <button
                            type="submit"
                            disabled={
                                saving ||
                                suppliers.length === 0 ||
                                variants.length === 0
                            }
                            className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {saving ? 'Creating Purchase Order...' : 'Save Draft Purchase Order'}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setShowForm(false)
                                setError('')
                            }}
                            className="beauty-button-outline"
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            )}

            <section className="beauty-card overflow-hidden">
                <div className="border-b border-[#f0e5e1] p-6">
                    <p className="beauty-eyebrow">SUPPLIER PROCUREMENT</p>
                    <h2 className="beauty-heading mt-2 text-3xl text-[#493a38]">
                        Purchase Order Records
                    </h2>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Review purchase orders, supplier details, and delivery schedules.
                    </p>
                </div>

                {loading ? (
                    <div className="p-10 text-center">
                        <p className="text-sm text-[#927e78]">
                            Loading purchase orders...
                        </p>
                    </div>
                ) : orders.length === 0 ? (
                    <div className="px-6 py-16 text-center">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f8eae8] text-3xl text-[#bd898c]">
                            ♡
                        </div>
                        <h3 className="mt-4 text-lg font-semibold text-[#493a38]">
                            No Purchase Orders Found
                        </h3>
                        <p className="mt-2 text-sm text-[#927e78]">
                            Create your first purchase order to start managing supplier purchases.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="border-b border-[#f0e5e1] px-6 py-3">
                            <p className="text-xs font-medium text-[#927e78]">
                                Showing {orders.length} purchase orders
                            </p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[900px] text-left text-sm">
                                <thead className="bg-[#fbf3f0] text-[11px] uppercase tracking-[0.13em] text-[#92736e]">
                                    <tr>
                                        <th className="px-5 py-4 font-semibold">PO Number</th>
                                        <th className="px-5 py-4 font-semibold">Supplier</th>
                                        <th className="px-5 py-4 font-semibold">Expected Delivery</th>
                                        <th className="px-5 py-4 font-semibold">Total Amount</th>
                                        <th className="px-5 py-4 font-semibold">Status</th>
                                        <th className="px-5 py-4 font-semibold">Action</th>
                                    </tr>
                                </thead>

                                <tbody className="divide-y divide-[#f3eae6]">
                                    {orders.map((order) => (
                                        <tr
                                            key={order.id}
                                            className="transition hover:bg-[#fffaf8]"
                                        >
                                            <td className="px-5 py-4 font-semibold text-[#a47778]">
                                                {order.po_number}
                                            </td>

                                            <td className="px-5 py-4 font-medium text-[#493a38]">
                                                {order.suppliers?.name ?? 'Unknown supplier'}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {order.expected_delivery_date || 'Not specified'}
                                            </td>

                                            <td className="px-5 py-4 font-semibold text-[#493a38]">
                                                {formatMoney(
                                                    Number(order.total_amount),
                                                    order.currency,
                                                )}
                                            </td>

                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${order.status === 'draft'
                                                            ? 'bg-[#f7eee3] text-[#9a7448]'
                                                            : order.status === 'submitted'
                                                                ? 'bg-[#eaf3e9] text-[#52744e]'
                                                                : 'bg-[#f1e9ef] text-[#85627d]'
                                                        }`}
                                                >
                                                    {order.status.replace(/_/g, ' ')}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4">
                                                {order.status === 'draft' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void submitPurchaseOrder(order)
                                                        }
                                                        disabled={
                                                            Boolean(submittingId) ||
                                                            saving
                                                        }
                                                        className="beauty-button text-xs disabled:opacity-50"
                                                    >
                                                        {submittingId === order.id
                                                            ? 'Submitting...'
                                                            : 'Submit Order'}
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-[#a89994]">
                                                        No action
                                                    </span>
                                                )}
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
