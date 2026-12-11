
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type Variant = {
    id: string
    sku: string
    variant_name: string
    price: number
    currency: string
    products: { name: string } | null
    inventory_items: {
        quantity_on_hand: number
        quantity_reserved: number
    } | null
}

type Customer = {
    id: string
    full_name: string
    customer_code: string
    email: string | null
    phone: string | null
}

type CartItem = {
    variant: Variant
    quantity: number
}

type PaymentMethod = 'cash' | 'gcash' | 'maya' | 'card'

function peso(value: number) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
    }).format(value)
}

export function POSPage() {
    const [variants, setVariants] = useState<Variant[]>([])
    const [customers, setCustomers] = useState<Customer[]>([])
    const [cart, setCart] = useState<CartItem[]>([])
    const [search, setSearch] = useState('')
    const [customerId, setCustomerId] = useState('')
    const [discount, setDiscount] = useState('0')
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
    const [paymentReference, setPaymentReference] = useState('')
    const [cashTendered, setCashTendered] = useState('')
    const [registerId, setRegisterId] = useState('MAIN-POS')
    const [notes, setNotes] = useState('')
    const [taxAmount, setTaxAmount] = useState(0)
    const [taxMode, setTaxMode] = useState('exclusive')
    const [taxEnabled, setTaxEnabled] = useState(false)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [lastReceipt, setLastReceipt] = useState<{
        order_number: string
        transaction_number: string
        receipt_number: string
        total_amount: number
        change_due: number
    } | null>(null)

    const subtotal = useMemo(
        () =>
            cart.reduce(
                (total, item) =>
                    total + Number(item.variant.price) * item.quantity,
                0,
            ),
        [cart],
    )

    const discountAmount = Number(discount) || 0
    const taxableAmount = Math.max(0, subtotal - discountAmount)

    const total =
        taxEnabled && taxMode === 'inclusive'
            ? taxableAmount
            : taxableAmount + taxAmount



    const loadData = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [variantResult, customerResult, taxResult] = await Promise.all([
                supabase
                    .from('product_variants')
                    .select(`
            id,
            sku,
            variant_name,
            price,
            currency,
            products ( name ),
            inventory_items (
              quantity_on_hand,
              quantity_reserved
            )
          `)
                    .eq('is_active', true)
                    .order('sku'),

                supabase
                    .from('customers')
                    .select('id, full_name, customer_code, email, phone')
                    .order('full_name'),

                supabase
                    .from('site_settings')
                    .select('value')
                    .eq('key', 'tax_config')
                    .maybeSingle(),
            ])

            if (variantResult.error) throw variantResult.error
            if (customerResult.error) throw customerResult.error

            setVariants((variantResult.data ?? []) as unknown as Variant[])
            setCustomers((customerResult.data ?? []) as Customer[])

            const taxConfig = taxResult.data?.value as
                | { enabled?: boolean; mode?: string }
                | null

            setTaxEnabled(taxConfig?.enabled === true)
            setTaxMode(taxConfig?.mode ?? 'exclusive')
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load POS data.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadData()
    }, [loadData])

    useEffect(() => {
        let cancelled = false

        async function calculateTax() {
            if (taxableAmount <= 0) {
                setTaxAmount(0)
                return
            }

            try {
                const supabase = getSupabaseClient()
                const { data, error: taxError } = await supabase.rpc(
                    'calculate_configured_tax',
                    { p_net_amount: taxableAmount },
                )

                if (taxError) throw taxError

                if (!cancelled) {
                    setTaxAmount(Number(data ?? 0))
                }
            } catch {
                if (!cancelled) {
                    setTaxAmount(0)
                }
            }
        }

        void calculateTax()

        return () => {
            cancelled = true
        }
    }, [taxableAmount])

    const filteredVariants = variants.filter((variant) => {
        const query = search.toLowerCase()
        const productName = variant.products?.name ?? ''

        return (
            productName.toLowerCase().includes(query) ||
            variant.variant_name.toLowerCase().includes(query) ||
            variant.sku.toLowerCase().includes(query)
        )
    })

    function addToCart(variant: Variant) {
        setError('')
        setSuccess('')
        setLastReceipt(null)

        const available =
            (variant.inventory_items?.quantity_on_hand ?? 0) -
            (variant.inventory_items?.quantity_reserved ?? 0)

        if (available <= 0) {
            setError('This product has no available stock.')
            return
        }

        setCart((current) => {
            const existing = current.find(
                (item) => item.variant.id === variant.id,
            )

            if (existing) {
                if (existing.quantity >= available) return current

                return current.map((item) =>
                    item.variant.id === variant.id
                        ? { ...item, quantity: item.quantity + 1 }
                        : item,
                )
            }

            return [...current, { variant, quantity: 1 }]
        })
    }

    function updateQuantity(variantId: string, quantity: number) {
        setCart((current) =>
            current.map((item) =>
                item.variant.id === variantId
                    ? { ...item, quantity }
                    : item,
            ),
        )
    }

    function removeFromCart(variantId: string) {
        setCart((current) =>
            current.filter((item) => item.variant.id !== variantId),
        )
    }

    async function completeSale(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setSuccess('')
        setLastReceipt(null)

        if (cart.length === 0) {
            setError('Add at least one product to the cart.')
            return
        }

        if (!Number.isFinite(discountAmount) || discountAmount < 0) {
            setError('Enter a valid discount amount.')
            return
        }

        if (discountAmount > subtotal) {
            setError('Discount cannot exceed the subtotal.')
            return
        }

        const cashAmount = Number(cashTendered || 0)

        if (paymentMethod === 'cash' && cashAmount < total) {
            setError('Cash tendered cannot be less than the total amount.')
            return
        }

        if (
            paymentMethod !== 'cash' &&
            !paymentReference.trim()
        ) {
            setError('Enter the payment or terminal reference number.')
            return
        }

        for (const item of cart) {
            const available =
                (item.variant.inventory_items?.quantity_on_hand ?? 0) -
                (item.variant.inventory_items?.quantity_reserved ?? 0)

            if (item.quantity <= 0 || item.quantity > available) {
                setError(
                    `Insufficient available stock for ${item.variant.products?.name ?? 'a selected product'}. Refresh the inventory before continuing.`,
                )
                return
            }
        }

        setSaving(true)

        try {
            const supabase = getSupabaseClient()

            const items = cart.map((item) => ({
                variant_id: item.variant.id,
                quantity: item.quantity,
            }))

            const payments = [
                {
                    payment_method: paymentMethod,
                    amount: Number(total.toFixed(2)),
                    ...(paymentReference.trim()
                        ? { provider_reference: paymentReference.trim() }
                        : {}),
                },
            ]

            const { data, error: saleError } = await supabase.rpc(
                'create_pos_sale',
                {
                    p_items: items,
                    p_payments: payments,
                    p_customer_id: customerId || null,
                    p_register_id: registerId.trim() || 'MAIN-POS',
                    p_discount_amount: Number(discountAmount.toFixed(2)),
                    p_cash_tendered:
                        paymentMethod === 'cash' ? cashAmount : 0,
                    p_notes: notes.trim() || null,
                },
            )

            if (saleError) throw saleError

            const result = data as {
                order_number: string
                transaction_number: string
                receipt_number: string
                total_amount: number
                change_due: number
            }

            setLastReceipt(result)
            setSuccess('Sale completed and receipt created successfully.')
            setCart([])
            setCustomerId('')
            setDiscount('0')
            setPaymentMethod('cash')
            setPaymentReference('')
            setCashTendered('')
            setNotes('')

            await loadData()
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to complete the sale.',
            )
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="space-y-6">
            <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-400">
                    Administration
                </p>
                <h1 className="mt-1 text-3xl font-semibold text-stone-800">
                    Point of Sale
                </h1>
                <p className="mt-1 text-sm text-stone-500">
                    Process in-store purchases and record customer payments.
                </p>
            </div>

            {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    {error}
                </div>
            )}

            {success && (
                <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
                    {success}
                </div>
            )}

            {lastReceipt && (
                <div className="rounded-2xl border border-green-200 bg-white p-5">
                    <h2 className="font-semibold text-stone-800">
                        Completed Sale
                    </h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <p className="text-sm text-stone-600">
                            Order: <strong>{lastReceipt.order_number}</strong>
                        </p>
                        <p className="text-sm text-stone-600">
                            POS Transaction:{' '}
                            <strong>{lastReceipt.transaction_number}</strong>
                        </p>
                        <p className="text-sm text-stone-600">
                            Receipt: <strong>{lastReceipt.receipt_number}</strong>
                        </p>
                        <p className="text-sm text-stone-600">
                            Total:{' '}
                            <strong>{peso(Number(lastReceipt.total_amount))}</strong>
                        </p>
                        <p className="text-sm text-stone-600">
                            Change: <strong>{peso(Number(lastReceipt.change_due))}</strong>
                        </p>
                    </div>
                </div>
            )}

            {loading ? (
                <p className="rounded-xl bg-white p-6 text-sm text-stone-500">
                    Loading products and customers...
                </p>
            ) : (
                <div className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
                    <section className="space-y-4">
                        <div className="rounded-2xl border border-rose-100 bg-white p-5">
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                <h2 className="font-semibold text-stone-800">
                                    Available Products
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => void loadData()}
                                    className="text-sm font-semibold text-rose-700"
                                >
                                    Refresh products
                                </button>
                            </div>

                            <input
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search product, variant, or SKU..."
                                className="mt-4 w-full rounded-xl border border-stone-200 px-4 py-3 text-sm"
                            />

                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                {filteredVariants.map((variant) => {
                                    const available =
                                        (variant.inventory_items?.quantity_on_hand ?? 0) -
                                        (variant.inventory_items?.quantity_reserved ?? 0)

                                    return (
                                        <div
                                            key={variant.id}
                                            className="rounded-xl border border-stone-100 p-4"
                                        >
                                            <h3 className="font-semibold text-stone-800">
                                                {variant.products?.name ?? 'Product'}
                                            </h3>
                                            <p className="mt-1 text-sm text-stone-500">
                                                {variant.variant_name} · {variant.sku}
                                            </p>
                                            <p className="mt-2 font-semibold text-rose-700">
                                                {peso(Number(variant.price))}
                                            </p>
                                            <p className="mt-1 text-xs text-stone-500">
                                                Available stock: {available}
                                            </p>
                                            <button
                                                type="button"
                                                disabled={available <= 0}
                                                onClick={() => addToCart(variant)}
                                                className="mt-3 w-full rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
                                            >
                                                Add to Cart
                                            </button>
                                        </div>
                                    )
                                })}

                                {filteredVariants.length === 0 && (
                                    <p className="col-span-full py-6 text-center text-sm text-stone-500">
                                        No matching products found.
                                    </p>
                                )}
                            </div>
                        </div>
                    </section>

                    <section>
                        <form
                            onSubmit={completeSale}
                            className="space-y-5 rounded-2xl border border-rose-100 bg-white p-5"
                        >
                            <h2 className="font-semibold text-stone-800">
                                Current Sale
                            </h2>

                            <label className="block text-sm text-stone-700">
                                Customer (optional)
                                <select
                                    value={customerId}
                                    onChange={(event) => setCustomerId(event.target.value)}
                                    className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-3"
                                >
                                    <option value="">Walk-in Customer</option>
                                    {customers.map((customer) => (
                                        <option key={customer.id} value={customer.id}>
                                            {customer.full_name} — {customer.customer_code}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="block text-sm text-stone-700">
                                Register ID
                                <input
                                    value={registerId}
                                    onChange={(event) => setRegisterId(event.target.value)}
                                    className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-3"
                                />
                            </label>

                            <div className="space-y-3">
                                {cart.length === 0 ? (
                                    <p className="rounded-xl bg-stone-50 p-5 text-center text-sm text-stone-500">
                                        Your cart is empty. Add products to begin a sale.
                                    </p>
                                ) : (
                                    cart.map((item) => (
                                        <div
                                            key={item.variant.id}
                                            className="rounded-xl border border-stone-100 p-3"
                                        >
                                            <div className="flex justify-between gap-3">
                                                <div>
                                                    <p className="text-sm font-semibold text-stone-800">
                                                        {item.variant.products?.name ?? 'Product'}
                                                    </p>
                                                    <p className="text-xs text-stone-500">
                                                        {item.variant.variant_name}
                                                    </p>
                                                    <p className="mt-1 text-sm text-rose-700">
                                                        {peso(Number(item.variant.price))} each
                                                    </p>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => removeFromCart(item.variant.id)}
                                                    className="text-xs text-red-600"
                                                >
                                                    Remove
                                                </button>
                                            </div>

                                            <div className="mt-3 flex items-center justify-between">
                                                <label className="text-xs text-stone-500">
                                                    Quantity
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        max={
                                                            (item.variant.inventory_items?.quantity_on_hand ??
                                                                0) -
                                                            (item.variant.inventory_items?.quantity_reserved ??
                                                                0)
                                                        }
                                                        value={item.quantity}
                                                        onChange={(event) =>
                                                            updateQuantity(
                                                                item.variant.id,
                                                                Number(event.target.value),
                                                            )
                                                        }
                                                        className="ml-2 w-20 rounded-lg border border-stone-200 px-2 py-1"
                                                    />
                                                </label>

                                                <strong className="text-sm text-stone-800">
                                                    {peso(Number(item.variant.price) * item.quantity)}
                                                </strong>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            <label className="block text-sm text-stone-700">
                                Discount Amount (PHP)
                                <input
                                    type="number"
                                    min="0"
                                    max={subtotal}
                                    step="0.01"
                                    value={discount}
                                    onChange={(event) => setDiscount(event.target.value)}
                                    className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-3"
                                />
                            </label>

                            <div className="space-y-2 rounded-xl bg-rose-50 p-4 text-sm">
                                <div className="flex justify-between">
                                    <span>Subtotal</span>
                                    <strong>{peso(subtotal)}</strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>Discount</span>
                                    <strong>{peso(discountAmount)}</strong>
                                </div>
                                <div className="flex justify-between">
                                    <span>Tax {taxEnabled ? `(${taxMode})` : '(disabled)'}</span>
                                    <strong>{peso(taxAmount)}</strong>
                                </div>
                                <div className="flex justify-between border-t border-rose-200 pt-3 text-base">
                                    <strong>Total</strong>
                                    <strong className="text-rose-700">
                                        {peso(total)}
                                    </strong>
                                </div>
                            </div>

                            <label className="block text-sm text-stone-700">
                                Payment Method
                                <select
                                    value={paymentMethod}
                                    onChange={(event) => {
                                        setPaymentMethod(event.target.value as PaymentMethod)
                                        setPaymentReference('')
                                        setCashTendered('')
                                    }}
                                    className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-3"
                                >
                                    <option value="cash">Cash</option>
                                    <option value="gcash">GCash</option>
                                    <option value="maya">Maya</option>
                                    <option value="card">Card</option>
                                </select>
                            </label>

                            {paymentMethod === 'cash' ? (
                                <>
                                    <label className="block text-sm text-stone-700">
                                        Cash Tendered (PHP)
                                        <input
                                            required
                                            type="number"
                                            min={total}
                                            step="0.01"
                                            value={cashTendered}
                                            onChange={(event) =>
                                                setCashTendered(event.target.value)
                                            }
                                            className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-3"
                                        />
                                    </label>
                                    <div className="flex justify-between rounded-xl bg-stone-50 p-3 text-sm">
                                        <span>Estimated Change</span>
                                        <strong>
                                            {peso(Math.max(0, Number(cashTendered || 0) - total))}
                                        </strong>
                                    </div>
                                </>
                            ) : (
                                <label className="block text-sm text-stone-700">
                                    Payment / Terminal Reference *
                                    <input
                                        required
                                        value={paymentReference}
                                        onChange={(event) =>
                                            setPaymentReference(event.target.value)
                                        }
                                        placeholder="Enter transaction reference"
                                        className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-3"
                                    />
                                </label>
                            )}

                            <label className="block text-sm text-stone-700">
                                Notes (optional)
                                <textarea
                                    rows={2}
                                    value={notes}
                                    onChange={(event) => setNotes(event.target.value)}
                                    className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-3"
                                />
                            </label>

                            <button
                                type="submit"
                                disabled={saving || cart.length === 0}
                                className="w-full rounded-xl bg-rose-600 px-5 py-4 font-semibold text-white disabled:opacity-50"
                            >
                                {saving ? 'Processing Sale...' : 'Complete Sale'}
                            </button>

                            <p className="text-xs text-stone-500">
                                Completing a sale records payment, deducts stock, and creates
                                a receipt. Only complete this action for an actual sale.
                            </p>
                        </form>
                    </section>
                </div>
            )}
        </div>
    )
}
