
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type InventoryItem = {
    id: string
    variant_id: string
    quantity_on_hand: number
    quantity_reserved: number
    reorder_level: number
    currency: string
    average_cost: number
    updated_at: string
    product_variants: {
        sku: string
        variant_name: string
        product_id: string
        products: {
            name: string
        } | null
    } | null
}

type MovementType =
    | 'manual_adjustment'
    | 'damage_loss'
    | 'return_restock'

type AdjustmentResult = {
    success?: boolean
    message?: string
    movement_id?: string
    previous_on_hand?: number
    new_on_hand?: number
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

function StockStatus({ low }: { low: boolean }) {
    return (
        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${low
                ? 'bg-amber-50 text-amber-700'
                : 'bg-emerald-50 text-emerald-700'
            }`}>
            <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${low ? 'bg-amber-500' : 'bg-emerald-500'
                }`} />
            {low ? 'Low Stock' : 'In Stock'}
        </span>
    )
}

export function InventoryPage() {
    const [items, setItems] = useState<InventoryItem[]>([])
    const [search, setSearch] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const [selected, setSelected] = useState<InventoryItem | null>(null)
    const [movementType, setMovementType] =
        useState<MovementType>('manual_adjustment')
    const [adjustmentDirection, setAdjustmentDirection] =
        useState<'increase' | 'decrease'>('increase')
    const [quantity, setQuantity] = useState('')
    const [reason, setReason] = useState('')
    const [physicalCount, setPhysicalCount] = useState(false)
    const [saving, setSaving] = useState(false)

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
                    currency,
                    average_cost,
                    updated_at,
                    product_variants (
                        sku,
                        variant_name,
                        product_id,
                        products (
                            name
                        )
                    )
                `)
                .order('updated_at', { ascending: false })

            if (queryError) throw queryError

            setItems((data ?? []) as unknown as InventoryItem[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load inventory.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadInventory()
    }, [loadInventory])

    const filteredItems = items.filter((item) => {
        const term = search.toLowerCase()
        const productName = item.product_variants?.products?.name ?? ''
        const variantName = item.product_variants?.variant_name ?? ''
        const sku = item.product_variants?.sku ?? ''

        return (
            productName.toLowerCase().includes(term) ||
            variantName.toLowerCase().includes(term) ||
            sku.toLowerCase().includes(term)
        )
    })

    const lowStockCount = items.filter(
        (item) =>
            item.quantity_on_hand - item.quantity_reserved <= item.reorder_level,
    ).length

    const availableUnits = items.reduce(
        (total, item) =>
            total + item.quantity_on_hand - item.quantity_reserved,
        0,
    )

    const totalOnHand = items.reduce(
        (total, item) => total + item.quantity_on_hand,
        0,
    )

    function resetAdjustment() {
        setSelected(null)
        setQuantity('')
        setReason('')
        setPhysicalCount(false)
        setMovementType('manual_adjustment')
        setAdjustmentDirection('increase')
    }

    async function saveAdjustment() {
        if (!selected) return

        const amount = Number(quantity)

        if (
            !Number.isInteger(amount) ||
            amount < 0 ||
            quantity.trim() === ''
        ) {
            setError('Enter a valid whole-number quantity.')
            return
        }

        if (!reason.trim()) {
            setError('Please provide a reason for this stock movement.')
            return
        }

        let quantityDelta: number

        if (physicalCount) {
            quantityDelta = amount - selected.quantity_on_hand

            if (amount < selected.quantity_reserved) {
                setError(
                    'The physical count cannot be less than the quantity reserved.',
                )
                return
            }

            if (quantityDelta === 0) {
                setError(
                    'The physical count matches the recorded stock. No adjustment is needed.',
                )
                return
            }
        } else {
            if (amount <= 0) {
                setError('Enter a quantity greater than zero.')
                return
            }

            if (movementType === 'manual_adjustment') {
                quantityDelta =
                    adjustmentDirection === 'increase' ? amount : -amount
            } else if (movementType === 'damage_loss') {
                quantityDelta = -amount
            } else {
                quantityDelta = amount
            }
        }

        const newOnHand = selected.quantity_on_hand + quantityDelta

        if (newOnHand < 0) {
            setError('Stock cannot become negative.')
            return
        }

        if (newOnHand < selected.quantity_reserved) {
            setError('Stock cannot be lower than the quantity reserved.')
            return
        }

        setSaving(true)
        setError('')
        setSuccess('')

        try {
            const supabase = getSupabaseClient()

            const effectiveMovementType: MovementType = physicalCount
                ? 'manual_adjustment'
                : movementType

            const { data, error: rpcError } = await supabase.rpc(
                'adjust_inventory_stock',
                {
                    p_variant_id: selected.variant_id,
                    p_movement_type: effectiveMovementType,
                    p_quantity_delta: quantityDelta,
                    p_reason: reason.trim(),
                    p_is_physical_count: physicalCount,
                },
            )

            if (rpcError) throw rpcError

            const result = data as AdjustmentResult | null

            if (result?.success === false) {
                throw new Error(
                    result.message || 'Stock adjustment was rejected.',
                )
            }

            setSuccess(
                `Stock movement recorded successfully. New on-hand quantity: ${result?.new_on_hand ?? newOnHand}.`,
            )

            resetAdjustment()
            await loadInventory()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to adjust inventory.',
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
            <section className="relative overflow-hidden rounded-[2rem] border border-[#eadbd7] bg-gradient-to-br from-[#fff8f6] via-[#fffaf7] to-[#f3e4dc] p-7 shadow-beauty sm:p-9">
                <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-rose-200/25 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-16 right-1/4 h-48 w-48 rounded-full bg-amber-100/40 blur-3xl" />

                <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                    <div>
                        <p className="beauty-eyebrow">
                            GLOWELLE BEAUTY & CARE
                        </p>

                        <h1 className="beauty-heading mt-3 text-4xl text-[#563d39]">
                            Inventory Management
                        </h1>

                        <p className="mt-3 max-w-xl text-sm leading-6 text-[#806d68]">
                            Monitor beauty product stock, track available units,
                            and record inventory movements.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void loadInventory()}
                        disabled={loading || saving}
                        className="beauty-button-outline self-start disabled:cursor-not-allowed disabled:opacity-50 sm:self-center"
                    >
                        {loading ? 'Refreshing...' : 'Refresh Inventory'}
                    </button>
                </div>
            </section>

            {/* Summary Cards */}
            <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <SummaryCard
                    label="Product Variants"
                    value={items.length}
                    description="Tracked inventory records"
                    tone="rose"
                />

                <SummaryCard
                    label="Total On Hand"
                    value={totalOnHand}
                    description="Total physical stock units"
                    tone="gold"
                />

                <SummaryCard
                    label="Available Stock"
                    value={availableUnits}
                    description="After reserved quantities"
                    tone="cream"
                />

                <SummaryCard
                    label="Low Stock Alerts"
                    value={lowStockCount}
                    description="At or below reorder level"
                    tone="rose"
                />
            </section>

            {/* Feedback */}
            {error && (
                <div
                    role="alert"
                    className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                    <p className="font-semibold">Something needs attention</p>
                    <p className="mt-1 break-words">{error}</p>
                </div>
            )}

            {success && (
                <div
                    role="status"
                    className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
                >
                    <p className="font-semibold">Stock Movement Recorded</p>
                    <p className="mt-1">{success}</p>
                </div>
            )}

            {/* Inventory Table */}
            <section className="beauty-card overflow-hidden">
                <div className="border-b border-[#f0e5e1] p-6">
                    <p className="beauty-eyebrow">STOCK MONITORING</p>
                    <h2 className="beauty-heading mt-2 text-3xl text-[#493a38]">
                        Product Stock Overview
                    </h2>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Review on-hand, reserved, available, and reorder quantities.
                    </p>

                    <div className="mt-5">
                        <input
                            id="inventory-search"
                            name="inventorySearch"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search product, variant, or SKU..."
                            className={inputClass}
                        />
                    </div>
                </div>

                {loading ? (
                    <div className="p-10 text-center">
                        <p className="text-sm text-[#927e78]">
                            Loading inventory...
                        </p>
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="px-6 py-16 text-center">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f8eae8] text-3xl text-[#bd898c]">
                            ♡
                        </div>

                        <h3 className="mt-4 text-lg font-semibold text-[#493a38]">
                            No Inventory Records Found
                        </h3>

                        <p className="mt-2 text-sm text-[#927e78]">
                            Try another search or check your inventory records.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[900px] text-left text-sm">
                                <thead className="bg-[#fbf3f0] text-[11px] uppercase tracking-[0.13em] text-[#92736e]">
                                    <tr>
                                        <th className="px-5 py-4 font-semibold">Product</th>
                                        <th className="px-5 py-4 font-semibold">SKU</th>
                                        <th className="px-5 py-4 font-semibold">On Hand</th>
                                        <th className="px-5 py-4 font-semibold">Reserved</th>
                                        <th className="px-5 py-4 font-semibold">Available</th>
                                        <th className="px-5 py-4 font-semibold">Reorder Level</th>
                                        <th className="px-5 py-4 font-semibold">Status</th>
                                        <th className="px-5 py-4 font-semibold">Action</th>
                                    </tr>
                                </thead>

                                <tbody className="divide-y divide-[#f3eae6]">
                                    {filteredItems.map((item) => {
                                        const available =
                                            item.quantity_on_hand -
                                            item.quantity_reserved

                                        const low =
                                            available <= item.reorder_level

                                        return (
                                            <tr
                                                key={item.id}
                                                className="transition hover:bg-[#fffaf8]"
                                            >
                                                <td className="px-5 py-4">
                                                    <p className="font-semibold text-[#493a38]">
                                                        {item.product_variants?.products?.name ?? 'Unknown product'}
                                                    </p>

                                                    <p className="mt-1 text-xs text-[#927e78]">
                                                        {item.product_variants?.variant_name ?? 'Variant'}
                                                    </p>
                                                </td>

                                                <td className="px-5 py-4 text-xs text-[#806d68]">
                                                    {item.product_variants?.sku ?? '—'}
                                                </td>

                                                <td className="px-5 py-4 font-medium text-[#493a38]">
                                                    {item.quantity_on_hand}
                                                </td>

                                                <td className="px-5 py-4 text-[#806d68]">
                                                    {item.quantity_reserved}
                                                </td>

                                                <td className="px-5 py-4 font-bold text-[#493a38]">
                                                    {available}
                                                </td>

                                                <td className="px-5 py-4 text-[#806d68]">
                                                    {item.reorder_level}
                                                </td>

                                                <td className="px-5 py-4">
                                                    <StockStatus low={low} />
                                                </td>

                                                <td className="px-5 py-4">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelected(item)
                                                            setError('')
                                                            setSuccess('')
                                                        }}
                                                        className="beauty-button-outline text-xs"
                                                    >
                                                        Adjust Stock
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="border-t border-[#f0e5e1] px-6 py-3">
                            <p className="text-xs text-[#927e78]">
                                Showing {filteredItems.length} of {items.length} inventory records.
                            </p>
                        </div>
                    </>
                )}
            </section>

            {/* Stock Adjustment Form */}
            {selected && (
                <section className="beauty-card overflow-hidden">
                    <div className="border-b border-[#f0e5e1] bg-gradient-to-r from-[#fff5f4] to-[#fffdfb] p-6">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="beauty-eyebrow">INVENTORY CONTROL</p>

                                <h2 className="beauty-heading mt-2 text-3xl text-[#493a38]">
                                    Record Stock Movement
                                </h2>

                                <p className="mt-2 text-sm text-[#806d68]">
                                    {selected.product_variants?.products?.name ?? 'Product'} —{' '}
                                    {selected.product_variants?.variant_name ?? 'Variant'}
                                </p>

                                <p className="mt-1 text-xs text-[#927e78]">
                                    SKU: {selected.product_variants?.sku ?? '—'}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={resetAdjustment}
                                className="beauty-button-outline text-xs"
                            >
                                Close
                            </button>
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-3">
                            <div className="rounded-xl bg-white/80 p-4">
                                <p className="text-xs text-[#927e78]">On Hand</p>
                                <p className="mt-1 text-2xl font-semibold text-[#493a38]">
                                    {selected.quantity_on_hand}
                                </p>
                            </div>

                            <div className="rounded-xl bg-white/80 p-4">
                                <p className="text-xs text-[#927e78]">Reserved</p>
                                <p className="mt-1 text-2xl font-semibold text-[#493a38]">
                                    {selected.quantity_reserved}
                                </p>
                            </div>

                            <div className="rounded-xl bg-white/80 p-4">
                                <p className="text-xs text-[#927e78]">Available</p>
                                <p className="mt-1 text-2xl font-semibold text-[#493a38]">
                                    {selected.quantity_on_hand - selected.quantity_reserved}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-5 p-6">
                        <div className="grid gap-5 sm:grid-cols-2">
                            <label className="text-sm font-semibold text-[#66514c]">
                                Movement Type
                                <select
                                    id="inventory-movement-type"
                                    name="movementType"
                                    value={movementType}
                                    disabled={physicalCount}
                                    onChange={(event) =>
                                        setMovementType(event.target.value as MovementType)
                                    }
                                    className={inputClass}
                                >
                                    <option value="manual_adjustment">
                                        Manual Adjustment
                                    </option>
                                    <option value="damage_loss">
                                        Damaged or Lost Stock
                                    </option>
                                    <option value="return_restock">
                                        Return Restock
                                    </option>
                                </select>
                            </label>

                            {movementType === 'manual_adjustment' && !physicalCount && (
                                <label className="text-sm font-semibold text-[#66514c]">
                                    Adjustment Direction
                                    <select
                                        id="inventory-adjustment-direction"
                                        name="adjustmentDirection"
                                        value={adjustmentDirection}
                                        onChange={(event) =>
                                            setAdjustmentDirection(
                                                event.target.value as 'increase' | 'decrease',
                                            )
                                        }
                                        className={inputClass}
                                    >
                                        <option value="increase">Increase Stock</option>
                                        <option value="decrease">Decrease Stock</option>
                                    </select>
                                </label>
                            )}

                            <label className="text-sm font-semibold text-[#66514c]">
                                {physicalCount ? 'Actual Physical Count' : 'Quantity'}
                                <input
                                    id="inventory-quantity"
                                    name="quantity"
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={quantity}
                                    onChange={(event) =>
                                        setQuantity(event.target.value)
                                    }
                                    placeholder="Enter quantity"
                                    className={inputClass}
                                />
                            </label>

                            <label className="text-sm font-semibold text-[#66514c] sm:col-span-2">
                                Reason for Adjustment
                                <input
                                    id="inventory-reason"
                                    name="reason"
                                    value={reason}
                                    onChange={(event) =>
                                        setReason(event.target.value)
                                    }
                                    placeholder="Explain why the stock is changing"
                                    className={inputClass}
                                />
                            </label>
                        </div>

                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#eadbd7] bg-[#fffaf8] p-4 text-sm text-[#66514c]">
                            <input
                                id="inventory-physical-count"
                                name="physicalCount"
                                type="checkbox"
                                checked={physicalCount}
                                onChange={(event) => {
                                    const checked = event.target.checked
                                    setPhysicalCount(checked)

                                    if (checked) {
                                        setMovementType('manual_adjustment')
                                    }
                                }}
                                className="mt-1 h-4 w-4 accent-rose-600"
                            />

                            <span>
                                <span className="block font-semibold text-[#493a38]">
                                    Record an actual physical stock count
                                </span>

                                <span className="mt-1 block text-xs leading-5 text-[#927e78]">
                                    Enter the total quantity physically counted, not
                                    the difference. The system calculates the adjustment.
                                </span>
                            </span>
                        </label>

                        {physicalCount && (
                            <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800">
                                Physical count mode is active. The entered quantity
                                will be treated as the actual on-hand stock.
                            </div>
                        )}

                        <div className="flex flex-wrap gap-3 border-t border-[#f0e5e1] pt-5">
                            <button
                                type="button"
                                onClick={() => void saveAdjustment()}
                                disabled={saving}
                                className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {saving ? 'Saving Movement...' : 'Save Stock Movement'}
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    resetAdjustment()
                                    setError('')
                                }}
                                disabled={saving}
                                className="beauty-button-outline disabled:opacity-50"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </section>
            )}
        </div>
    )
}
