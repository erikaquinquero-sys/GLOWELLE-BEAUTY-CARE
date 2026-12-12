
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type InventoryItem = {
    variant_id: string
    quantity_on_hand: number
    quantity_reserved: number
}

type Variant = {
    id: string
    sku: string
    variant_name: string
    price: number
    products: {
        name: string
    } | null
    inventory_items: {
        quantity_on_hand: number
        quantity_reserved: number
    }[]
}

type VariantBase = Omit<Variant, 'inventory_items'>

type Customer = {
    id: string
    full_name: string
    email: string | null
    phone: string | null
}

type CartItem = {
    variant: Variant
    quantity: number
}

type SaleResult = {
    order_id?: string
    order_number?: string
    receipt_id?: string
    receipt_number?: string
    total_amount?: number
    change_due?: number
}

export function StaffPOSPage() {
    const navigate = useNavigate()
    const { handleSessionError } = useAuth()

    const [variants, setVariants] = useState<Variant[]>([])
    const [customers, setCustomers] = useState<Customer[]>([])
    const [selectedCustomer, setSelectedCustomer] =
        useState<Customer | null>(null)

    const [cart, setCart] = useState<CartItem[]>([])
    const [loading, setLoading] = useState(true)
    const [customerLoading, setCustomerLoading] = useState(true)
    const [saving, setSaving] = useState(false)

    const [error, setError] = useState('')
    const [receipt, setReceipt] = useState<SaleResult | null>(null)

    const [search, setSearch] = useState('')
    const [customerSearch, setCustomerSearch] = useState('')

    const [paymentMethod, setPaymentMethod] = useState('cash')
    const [cashTendered, setCashTendered] = useState('')
    const [registerId, setRegisterId] = useState('MAIN')
    const [providerReference, setProviderReference] = useState('')

    const loadVariants = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data: variantData, error: variantError } =
                await supabase
                    .from('product_variants')
                    .select(`
                        id,
                        sku,
                        variant_name,
                        price,
                        products (
                            name
                        )
                    `)
                    .eq('is_active', true)
                    .order('sku')

            if (variantError) throw variantError

            const variantRows =
                (variantData ?? []) as unknown as VariantBase[]

            if (variantRows.length === 0) {
                setVariants([])
                return
            }

            const variantIds = variantRows.map((variant) => variant.id)

            const { data: inventoryData, error: inventoryError } =
                await supabase
                    .from('inventory_items')
                    .select(`
                        variant_id,
                        quantity_on_hand,
                        quantity_reserved
                    `)
                    .in('variant_id', variantIds)

            if (inventoryError) throw inventoryError

            const inventoryRows =
                (inventoryData ?? []) as InventoryItem[]

            const inventoryByVariant = new Map<
                string,
                InventoryItem[]
            >()

            for (const inventory of inventoryRows) {
                const existing =
                    inventoryByVariant.get(inventory.variant_id) ?? []

                existing.push(inventory)
                inventoryByVariant.set(
                    inventory.variant_id,
                    existing,
                )
            }

            const variantsWithInventory: Variant[] =
                variantRows.map((variant) => ({
                    ...variant,
                    inventory_items:
                        inventoryByVariant.get(variant.id)?.map(
                            (inventory) => ({
                                quantity_on_hand:
                                    Number(inventory.quantity_on_hand) || 0,
                                quantity_reserved:
                                    Number(inventory.quantity_reserved) || 0,
                            }),
                        ) ?? [],
                }))

            setVariants(variantsWithInventory)

            if (inventoryRows.length === 0) {
                setError(
                    'Products loaded, but no inventory records were returned. Please check the Staff inventory_items SELECT permission in Supabase.',
                )
            }
        } catch (err) {
            if (await handleSessionError(err)) return

            console.error('Staff POS product loading error:', err)

            const errorObject = err as {
                message?: string
                details?: string
                hint?: string
                code?: string
            }

            setError([
                errorObject.message,
                errorObject.details,
                errorObject.hint,
                errorObject.code ? `Error code: ${errorObject.code}` : '',
            ].filter(Boolean).join(' | ') || 'Unable to load products.')
        } finally {
            setLoading(false)
        }
    }, [handleSessionError])

    const loadCustomers = useCallback(async () => {
        setCustomerLoading(true)

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('customers')
                .select('id, full_name, email, phone')
                .order('full_name', { ascending: true })

            if (queryError) throw queryError

            setCustomers((data ?? []) as Customer[])
        } catch (err) {
            if (await handleSessionError(err)) return

            console.error('Staff POS customer loading error:', err)

            const errorObject = err as {
                message?: string
                details?: string
                hint?: string
                code?: string
            }

            setError(
                [
                    'Unable to load customers:',
                    errorObject.message,
                    errorObject.details,
                    errorObject.hint,
                    errorObject.code,
                ].filter(Boolean).join(' | '),
            )
        } finally {
            setCustomerLoading(false)
        }
    }, [handleSessionError])

    useEffect(() => {
        void loadVariants()
    }, [loadVariants])

    useEffect(() => {
        void loadCustomers()
    }, [loadCustomers])

    function availableStock(variant: Variant) {
        const inventory = variant.inventory_items?.[0]

        if (!inventory) return 0

        return Math.max(
            0,
            Number(inventory.quantity_on_hand) -
            Number(inventory.quantity_reserved),
        )
    }

    function addToCart(variant: Variant) {
        setError('')

        if (availableStock(variant) <= 0) {
            setError('This product has no available stock.')
            return
        }

        setCart((current) => {
            const existing = current.find(
                (item) => item.variant.id === variant.id,
            )

            if (existing) {
                if (existing.quantity >= availableStock(variant)) {
                    setError('The available stock limit has been reached.')
                    return current
                }

                return current.map((item) =>
                    item.variant.id === variant.id
                        ? { ...item, quantity: item.quantity + 1 }
                        : item,
                )
            }

            return [...current, { variant, quantity: 1 }]
        })
    }

    function changeQuantity(variantId: string, quantity: number) {
        const variant = variants.find(
            (item) => item.id === variantId,
        )

        if (!variant) return

        if (quantity <= 0) {
            setCart((current) =>
                current.filter(
                    (item) => item.variant.id !== variantId,
                ),
            )
            return
        }

        if (quantity > availableStock(variant)) {
            setError('Quantity exceeds available stock.')
            return
        }

        setError('')

        setCart((current) =>
            current.map((item) =>
                item.variant.id === variantId
                    ? { ...item, quantity }
                    : item,
            ),
        )
    }

    const subtotal = cart.reduce(
        (total, item) =>
            total +
            Number(item.variant.price) * item.quantity,
        0,
    )

    const filteredVariants = variants.filter((variant) => {
        const text = [
            variant.products?.name ?? '',
            variant.variant_name,
            variant.sku,
        ].join(' ')

        return text.toLowerCase().includes(search.toLowerCase())
    })

    const filteredCustomers = customers.filter((customer) => {
        const text = [
            customer.full_name,
            customer.email ?? '',
            customer.phone ?? '',
        ].join(' ')

        return text
            .toLowerCase()
            .includes(customerSearch.trim().toLowerCase())
    })

    async function handleSale(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')

        if (saving) return

        if (cart.length === 0) {
            setError('Add at least one product to the sale.')
            return
        }

        const cashAmount =
            paymentMethod === 'cash'
                ? Number(cashTendered)
                : 0

        if (
            paymentMethod === 'cash' &&
            (!Number.isFinite(cashAmount) || cashAmount < subtotal)
        ) {
            setError('Cash tendered must cover the total amount.')
            return
        }

        if (
            paymentMethod !== 'cash' &&
            !providerReference.trim()
        ) {
            setError('Enter the payment reference number.')
            return
        }

        setSaving(true)

        try {
            const supabase = getSupabaseClient()

            const payment = {
                payment_method: paymentMethod,
                amount: subtotal,
                ...(paymentMethod !== 'cash'
                    ? {
                        provider_reference:
                            providerReference.trim(),
                    }
                    : {}),
            }

            const { data, error: rpcError } = await supabase.rpc(
                'create_pos_sale',
                {
                    p_items: cart.map((item) => ({
                        variant_id: item.variant.id,
                        quantity: item.quantity,
                    })),
                    p_payments: [payment],
                    p_customer_id: selectedCustomer?.id ?? null,
                    p_register_id: registerId.trim() || 'MAIN',
                    p_discount_amount: 0,
                    p_cash_tendered: cashAmount,
                    p_notes: 'Staff POS sale',
                },
            )

            if (rpcError) throw rpcError

            const result = data as SaleResult

            setReceipt(result)
            setCart([])
            setCashTendered('')
            setProviderReference('')
            setSelectedCustomer(null)
            setCustomerSearch('')

            await loadVariants()
        } catch (err) {
            if (await handleSessionError(err)) return

            console.error('Staff POS checkout error:', err)

            const errorObject = err as {
                message?: string
                details?: string
                hint?: string
                code?: string
            }

            setError(
                [
                    errorObject.message,
                    errorObject.details,
                    errorObject.hint,
                    errorObject.code
                        ? `Error code: ${errorObject.code}`
                        : '',
                ]
                    .filter(Boolean)
                    .join(' | ') ||
                'Unable to complete sale. Check the browser console.',
            )
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="min-h-screen bg-[#fffaf8] p-10 text-center text-stone-500">
                Loading POS...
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

                <h1 className="text-3xl font-semibold text-stone-800">
                    Point of Sale
                </h1>

                <p className="mt-2 text-sm text-stone-500">
                    Process in-store purchases.
                </p>

                {error && (
                    <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                        {error}
                    </p>
                )}

                {receipt && (
                    <section className="mt-6 rounded-2xl border border-green-200 bg-green-50 p-6">
                        <h2 className="text-lg font-semibold text-green-800">
                            Sale Completed
                        </h2>

                        <p className="mt-2 text-sm text-green-700">
                            Order: {receipt.order_number ?? receipt.order_id ?? 'Created'}
                        </p>

                        {receipt.receipt_number && (
                            <p className="mt-1 text-sm text-green-700">
                                Receipt: {receipt.receipt_number}
                            </p>
                        )}

                        {typeof receipt.total_amount === 'number' && (
                            <p className="mt-2 font-semibold text-green-800">
                                Total: ₱{receipt.total_amount.toFixed(2)}
                            </p>
                        )}

                        {typeof receipt.change_due === 'number' && (
                            <p className="mt-1 text-sm text-green-700">
                                Change: ₱{receipt.change_due.toFixed(2)}
                            </p>
                        )}

                        <button
                            type="button"
                            onClick={() => setReceipt(null)}
                            className="mt-4 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white"
                        >
                            New Sale
                        </button>
                    </section>
                )}

                <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_400px]">
                    <section className="rounded-2xl border border-rose-100 bg-white p-6">
                        <h2 className="text-lg font-semibold text-stone-800">
                            Products
                        </h2>

                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search product or SKU..."
                            className="mt-4 w-full rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-rose-400"
                        />

                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                            {filteredVariants.map((variant) => (
                                <article
                                    key={variant.id}
                                    className="rounded-xl border border-stone-100 p-4"
                                >
                                    <h3 className="font-semibold text-stone-800">
                                        {variant.products?.name ?? 'Product'}
                                    </h3>

                                    <p className="mt-1 text-sm text-stone-500">
                                        {variant.variant_name}
                                    </p>

                                    <p className="text-xs text-stone-400">
                                        SKU: {variant.sku}
                                    </p>

                                    <div className="mt-3 flex items-center justify-between gap-2">
                                        <div>
                                            <p className="font-semibold text-rose-700">
                                                ₱{Number(variant.price).toFixed(2)}
                                            </p>

                                            <p className="text-xs text-stone-500">
                                                Available: {availableStock(variant)}
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            disabled={availableStock(variant) <= 0}
                                            onClick={() => addToCart(variant)}
                                            className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:bg-stone-300"
                                        >
                                            Add
                                        </button>
                                    </div>
                                </article>
                            ))}

                            {filteredVariants.length === 0 && (
                                <p className="py-8 text-sm text-stone-500 sm:col-span-2">
                                    No products found.
                                </p>
                            )}
                        </div>
                    </section>

                    <section className="h-fit rounded-2xl border border-rose-100 bg-white p-6">
                        <h2 className="text-lg font-semibold text-stone-800">
                            Current Sale
                        </h2>

                        <div className="mt-5 rounded-xl border border-rose-100 bg-rose-50/40 p-4">
                            <label className="mb-2 block text-sm font-semibold text-stone-700">
                                Customer
                            </label>

                            {selectedCustomer ? (
                                <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="font-semibold text-stone-800">
                                                {selectedCustomer.full_name}
                                            </p>

                                            <p className="mt-1 text-xs text-stone-500">
                                                {selectedCustomer.email || 'No email provided'}
                                            </p>

                                            <p className="text-xs text-stone-500">
                                                {selectedCustomer.phone || 'No phone provided'}
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedCustomer(null)
                                                setCustomerSearch('')
                                            }}
                                            className="text-xs font-semibold text-red-600"
                                        >
                                            Remove
                                        </button>
                                    </div>

                                    <p className="mt-2 text-xs font-medium text-green-700">
                                        Registered customer selected
                                    </p>
                                </div>
                            ) : (
                                <>
                                    <input
                                        type="text"
                                        value={customerSearch}
                                        onChange={(event) =>
                                            setCustomerSearch(event.target.value)
                                        }
                                        placeholder="Search customer name, email, or phone..."
                                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-3 text-sm outline-none focus:border-rose-400"
                                    />

                                    <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">
                                        {customerLoading ? (
                                            <p className="text-sm text-stone-500">
                                                Loading customers...
                                            </p>
                                        ) : customerSearch.trim() ? (
                                            filteredCustomers.length > 0 ? (
                                                filteredCustomers
                                                    .slice(0, 20)
                                                    .map((customer) => (
                                                        <button
                                                            key={customer.id}
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedCustomer(customer)
                                                                setCustomerSearch('')
                                                                setError('')
                                                            }}
                                                            className="w-full rounded-lg border border-stone-100 bg-white p-3 text-left transition hover:border-rose-300 hover:bg-rose-50"
                                                        >
                                                            <p className="text-sm font-semibold text-stone-800">
                                                                {customer.full_name}
                                                            </p>

                                                            <p className="mt-1 text-xs text-stone-500">
                                                                {customer.email || 'No email'}
                                                            </p>

                                                            <p className="text-xs text-stone-500">
                                                                {customer.phone || 'No phone'}
                                                            </p>
                                                        </button>
                                                    ))
                                            ) : (
                                                <p className="py-3 text-center text-xs text-stone-500">
                                                    No matching customers found.
                                                </p>
                                            )
                                        ) : (
                                            <p className="py-3 text-center text-xs text-stone-500">
                                                Enter a name, email, or phone to search.
                                            </p>
                                        )}
                                    </div>
                                </>
                            )}

                            {!selectedCustomer && (
                                <p className="mt-3 text-xs text-stone-500">
                                    No customer selected. This sale will be recorded as a walk-in sale.
                                </p>
                            )}
                        </div>

                        <div className="mt-5 space-y-4">
                            {cart.map((item) => (
                                <div
                                    key={item.variant.id}
                                    className="border-b border-stone-100 pb-4"
                                >
                                    <div className="flex justify-between gap-3">
                                        <div>
                                            <p className="font-medium text-stone-800">
                                                {item.variant.products?.name ?? 'Product'}
                                            </p>

                                            <p className="text-xs text-stone-500">
                                                {item.variant.variant_name}
                                            </p>
                                        </div>

                                        <p className="font-semibold text-stone-800">
                                            ₱{(
                                                Number(item.variant.price) *
                                                item.quantity
                                            ).toFixed(2)}
                                        </p>
                                    </div>

                                    <div className="mt-3 flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                changeQuantity(
                                                    item.variant.id,
                                                    item.quantity - 1,
                                                )
                                            }
                                            className="rounded-md border px-3 py-1"
                                        >
                                            −
                                        </button>

                                        <span className="text-sm">
                                            {item.quantity}
                                        </span>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                changeQuantity(
                                                    item.variant.id,
                                                    item.quantity + 1,
                                                )
                                            }
                                            className="rounded-md border px-3 py-1"
                                        >
                                            +
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                changeQuantity(item.variant.id, 0)
                                            }
                                            className="ml-auto text-xs font-semibold text-red-600"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </div>
                            ))}

                            {cart.length === 0 && (
                                <p className="py-5 text-sm text-stone-500">
                                    No products added yet.
                                </p>
                            )}
                        </div>

                        <div className="mt-5 border-t border-stone-100 pt-5">
                            <div className="flex justify-between font-semibold text-stone-800">
                                <span>Subtotal</span>
                                <span>₱{subtotal.toFixed(2)}</span>
                            </div>

                            <p className="mt-1 text-xs text-stone-500">
                                Tax and final totals are calculated by the database.
                            </p>
                        </div>

                        <form
                            onSubmit={handleSale}
                            className="mt-6 space-y-4"
                        >
                            <div>
                                <label className="mb-2 block text-sm font-medium text-stone-700">
                                    Register ID
                                </label>

                                <input
                                    value={registerId}
                                    onChange={(event) =>
                                        setRegisterId(event.target.value)
                                    }
                                    required
                                    className="w-full rounded-xl border border-stone-200 px-3 py-3"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-medium text-stone-700">
                                    Payment Method
                                </label>

                                <select
                                    value={paymentMethod}
                                    onChange={(event) =>
                                        setPaymentMethod(event.target.value)
                                    }
                                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-3"
                                >
                                    <option value="cash">Cash</option>
                                    <option value="gcash">GCash</option>
                                    <option value="maya">Maya</option>
                                    <option value="card">Card</option>
                                </select>
                            </div>

                            {paymentMethod === 'cash' ? (
                                <div>
                                    <label className="mb-2 block text-sm font-medium text-stone-700">
                                        Cash Tendered
                                    </label>

                                    <input
                                        type="number"
                                        min={subtotal}
                                        step="0.01"
                                        value={cashTendered}
                                        onChange={(event) =>
                                            setCashTendered(event.target.value)
                                        }
                                        required
                                        className="w-full rounded-xl border border-stone-200 px-3 py-3"
                                    />

                                    <p className="mt-2 text-sm text-stone-500">
                                        Change: ₱
                                        {Math.max(
                                            0,
                                            Number(cashTendered || 0) - subtotal,
                                        ).toFixed(2)}
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    <label className="mb-2 block text-sm font-medium text-stone-700">
                                        Payment Reference
                                    </label>

                                    <input
                                        value={providerReference}
                                        onChange={(event) =>
                                            setProviderReference(event.target.value)
                                        }
                                        required
                                        className="w-full rounded-xl border border-stone-200 px-3 py-3"
                                        placeholder="Enter verified payment reference"
                                    />
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={saving || cart.length === 0}
                                className="w-full rounded-xl bg-rose-600 px-5 py-3 font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {saving
                                    ? 'Processing Sale...'
                                    : 'Complete Sale'}
                            </button>
                        </form>
                    </section>
                </div>
            </div>
        </div>
    )
}
