
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type InventoryItem = {
    id: string
    variant_id: string
    quantity_on_hand: number
    quantity_reserved: number
    reorder_level: number
    average_cost: number
    product_variants: {
        sku: string
        variant_name: string
        products: {
            name: string
        } | null
    } | null
}

type MovementType =
    | 'manual_adjustment'
    | 'damage_loss'
    | 'return_restock'

export function StaffInventoryPage() {
    const navigate = useNavigate()
    const { handleSessionError } = useAuth()

    const [inventory, setInventory] = useState<InventoryItem[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [search, setSearch] = useState('')
    const [variantId, setVariantId] = useState('')
    const [movementType, setMovementType] =
        useState<MovementType>('manual_adjustment')
    const [adjustmentDirection, setAdjustmentDirection] =
        useState<'increase' | 'decrease'>('increase')
    const [quantity, setQuantity] = useState('1')
    const [reason, setReason] = useState('')

    const loadInventory = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('inventory_items')
                .select(`
                    id,
                    variant_id,
                    quantity_on_hand,
                    quantity_reserved,
                    reorder_level,
                    average_cost,
                    product_variants (
                        sku,
                        variant_name,
                        products (
                            name
                        )
                    )
                `)
                .order('updated_at', { ascending: false })

            if (queryError) throw queryError

            setInventory((data ?? []) as unknown as InventoryItem[])
        } catch (err) {
            if (await handleSessionError(err)) return
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load inventory.',
            )
        } finally {
            setLoading(false)
        }
    }, [handleSessionError])

    useEffect(() => {
        void loadInventory()
    }, [loadInventory])

    async function handleAdjustment(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSaving(true)
        setError('')
        setMessage('')

        try {
            const amount = Number(quantity)

            if (!variantId) {
                throw new Error('Please select a product variant.')
            }

            if (!Number.isInteger(amount) || amount <= 0) {
                throw new Error('Enter a whole number greater than zero.')
            }

            if (!reason.trim()) {
                throw new Error('Please enter a reason.')
            }

            const selectedItem = inventory.find(
                (item) => item.variant_id === variantId,
            )

            if (!selectedItem) {
                throw new Error('The selected inventory item could not be found.')
            }

            let delta: number

            if (movementType === 'damage_loss') {
                delta = -amount
            } else if (movementType === 'return_restock') {
                delta = amount
            } else {
                delta = adjustmentDirection === 'increase' ? amount : -amount
            }

            const newOnHand = selectedItem.quantity_on_hand + delta

            if (newOnHand < 0) {
                throw new Error('Stock cannot become negative.')
            }

            if (newOnHand < selectedItem.quantity_reserved) {
                throw new Error('Stock cannot be lower than reserved quantity.')
            }

            const supabase = getSupabaseClient()

            const { error: rpcError } = await supabase.rpc(
                'adjust_inventory_stock',
                {
                    p_variant_id: variantId,
                    p_movement_type: movementType,
                    p_quantity_delta: delta,
                    p_reason: reason.trim(),
                    p_is_physical_count: false,
                },
            )

            if (rpcError) throw rpcError

            setMessage('Inventory adjustment recorded successfully.')
            setVariantId('')
            setMovementType('manual_adjustment')
            setAdjustmentDirection('increase')
            setQuantity('1')
            setReason('')

            await loadInventory()
        } catch (err) {
            if (await handleSessionError(err)) return
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to record inventory adjustment.',
            )
        } finally {
            setSaving(false)
        }
    }

    const filteredInventory = inventory.filter((item) => {
        const productName = item.product_variants?.products?.name ?? ''
        const variantName = item.product_variants?.variant_name ?? ''
        const sku = item.product_variants?.sku ?? ''

        const searchText = `${productName} ${variantName} ${sku}`.toLowerCase()
        return searchText.includes(search.toLowerCase())
    })

    const lowStockCount = inventory.filter(
        (item) =>
            item.quantity_on_hand - item.quantity_reserved <= item.reorder_level,
    ).length

    if (loading) {
        return (
            <div className="min-h-screen bg-[#fffaf8] p-10 text-center text-stone-500">
                Loading inventory...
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
                            Inventory
                        </h1>
                        <p className="mt-2 text-sm text-stone-500">
                            View product stock and record inventory movements.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void loadInventory()}
                        className="rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                    >
                        Refresh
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
                        <p className="text-sm text-stone-500">Product Variants</p>
                        <p className="mt-2 text-2xl font-semibold text-stone-800">
                            {inventory.length}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-rose-100 bg-white p-5">
                        <p className="text-sm text-stone-500">Low Stock Variants</p>
                        <p className="mt-2 text-2xl font-semibold text-amber-600">
                            {lowStockCount}
                        </p>
                    </div>
                </div>

                <section className="mt-7 rounded-2xl border border-rose-100 bg-white p-6">
                    <h2 className="text-lg font-semibold text-stone-800">
                        Record Stock Adjustment
                    </h2>
                    <p className="mt-1 text-sm text-stone-500">
                        Your account must have inventory adjustment permission.
                    </p>

                    <form
                        onSubmit={handleAdjustment}
                        className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
                    >
                        <div className="lg:col-span-2">
                            <label htmlFor="staff-inventory-variant" className="mb-2 block text-sm font-medium text-stone-700">
                                Product Variant
                            </label>
                            <select
                                id="staff-inventory-variant"
                                name="variantId"
                                value={variantId}
                                onChange={(event) => setVariantId(event.target.value)}
                                required
                                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-3"
                            >
                                <option value="">Select a variant</option>
                                {inventory.map((item) => (
                                    <option key={item.variant_id} value={item.variant_id}>
                                        {item.product_variants?.products?.name ?? 'Product'} —{' '}
                                        {item.product_variants?.variant_name ?? 'Variant'} (
                                        {item.product_variants?.sku ?? 'No SKU'})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label htmlFor="staff-inventory-movement" className="mb-2 block text-sm font-medium text-stone-700">
                                Movement
                            </label>
                            <select
                                id="staff-inventory-movement"
                                name="movementType"
                                value={movementType}
                                onChange={(event) => setMovementType(event.target.value as MovementType)}
                                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-3"
                            >
                                <option value="manual_adjustment">Manual Adjustment</option>
                                <option value="return_restock">Customer Return / Restock</option>
                                <option value="damage_loss">Damaged or Lost Stock</option>
                            </select>
                        </div>

                        {movementType === 'manual_adjustment' && (
                            <div>
                                <label htmlFor="staff-inventory-direction" className="mb-2 block text-sm font-medium text-stone-700">
                                    Direction
                                </label>
                                <select
                                    id="staff-inventory-direction"
                                    name="adjustmentDirection"
                                    value={adjustmentDirection}
                                    onChange={(event) => setAdjustmentDirection(event.target.value as 'increase' | 'decrease')}
                                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-3"
                                >
                                    <option value="increase">Increase</option>
                                    <option value="decrease">Decrease</option>
                                </select>
                            </div>
                        )}

                        <div>
                            <label htmlFor="staff-inventory-quantity" className="mb-2 block text-sm font-medium text-stone-700">
                                Quantity
                            </label>
                            <input
                                id="staff-inventory-quantity"
                                name="quantity"
                                type="number"
                                min="1"
                                step="1"
                                value={quantity}
                                onChange={(event) => setQuantity(event.target.value)}
                                required
                                className="w-full rounded-xl border border-stone-200 px-3 py-3"
                            />
                        </div>

                        <div className="sm:col-span-2 lg:col-span-5">
                            <label htmlFor="staff-inventory-reason" className="mb-2 block text-sm font-medium text-stone-700">
                                Reason
                            </label>
                            <input
                                id="staff-inventory-reason"
                                name="reason"
                                value={reason}
                                onChange={(event) => setReason(event.target.value)}
                                required
                                placeholder="Enter the reason for this adjustment"
                                className="w-full rounded-xl border border-stone-200 px-4 py-3"
                            />
                        </div>

                        <div className="sm:col-span-2 lg:col-span-5">
                            <button
                                type="submit"
                                disabled={saving}
                                className="rounded-xl bg-rose-600 px-6 py-3 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                                {saving ? 'Recording...' : 'Record Adjustment'}
                            </button>
                        </div>
                    </form>
                </section>

                <section className="mt-7 overflow-hidden rounded-2xl border border-rose-100 bg-white">
                    <div className="border-b border-stone-100 p-5">
                        <h2 className="font-semibold text-stone-800">
                            Inventory Stock List
                        </h2>
                        <input
                            id="staff-inventory-search"
                            name="inventorySearch"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search product, variant, or SKU..."
                            className="mt-4 w-full rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-rose-400"
                        />
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[750px] text-left text-sm">
                            <thead className="bg-[#fff5f3] text-stone-600">
                                <tr>
                                    <th className="px-5 py-4">Product</th>
                                    <th className="px-5 py-4">Variant</th>
                                    <th className="px-5 py-4">SKU</th>
                                    <th className="px-5 py-4">On Hand</th>
                                    <th className="px-5 py-4">Reserved</th>
                                    <th className="px-5 py-4">Available</th>
                                    <th className="px-5 py-4">Reorder Level</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-stone-100">
                                {filteredInventory.map((item) => {
                                    const available =
                                        item.quantity_on_hand - item.quantity_reserved
                                    const lowStock = available <= item.reorder_level

                                    return (
                                        <tr key={item.id}>
                                            <td className="px-5 py-4 font-medium text-stone-800">
                                                {item.product_variants?.products?.name ?? '—'}
                                            </td>
                                            <td className="px-5 py-4 text-stone-600">
                                                {item.product_variants?.variant_name ?? '—'}
                                            </td>
                                            <td className="px-5 py-4 text-stone-500">
                                                {item.product_variants?.sku ?? '—'}
                                            </td>
                                            <td className="px-5 py-4">{item.quantity_on_hand}</td>
                                            <td className="px-5 py-4">{item.quantity_reserved}</td>
                                            <td className="px-5 py-4 font-semibold">
                                                <span className={lowStock ? 'text-amber-700' : 'text-green-700'}>
                                                    {available}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4">{item.reorder_level}</td>
                                        </tr>
                                    )
                                })}

                                {filteredInventory.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-5 py-12 text-center text-stone-500">
                                            No inventory items found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </div>
    )
}
