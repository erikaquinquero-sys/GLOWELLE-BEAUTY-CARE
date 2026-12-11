
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { getSupabaseClient } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'

type Category = { id: string; name: string }
type Brand = { id: string; name: string }

type Product = {
    id: string
    name: string
    slug: string
    short_description: string | null
    description: string | null
    ingredients: string | null
    how_to_use: string | null
    category_id: string
    brand_id: string | null
    is_active: boolean
    is_featured: boolean
}

type Variant = {
    id: string
    product_id: string
    sku: string
    variant_name: string
    attributes: Record<string, unknown>
    price: number
    compare_at_price: number | null
    currency: string
    is_default: boolean
    is_active: boolean
}

type Inventory = {
    id: string
    variant_id: string
    quantity_on_hand: number
    quantity_reserved: number
    reorder_level: number
    currency: string
    average_cost: number
}

type ProductImage = {
    id: string
    product_id: string
    variant_id: string | null
    storage_bucket: string
    storage_path: string
    alt_text: string | null
    sort_order: number
    is_primary: boolean
}

type VariantForm = {
    id?: string
    variant_name: string
    sku: string
    price: string
    compare_at_price: string
    is_default: boolean
    is_active: boolean
    attributesText: string
}

const emptyVariant: VariantForm = {
    variant_name: 'Default',
    sku: '',
    price: '',
    compare_at_price: '',
    is_default: true,
    is_active: true,
    attributesText: '{}',
}

const emptyForm = {
    name: '',
    category_id: '',
    brand_id: '',
    short_description: '',
    description: '',
    ingredients: '',
    how_to_use: '',
    is_featured: false,
    is_active: true,
}

const BUCKET = 'product-media'

const inputClass =
    'w-full rounded-xl border border-[#eadbd5] bg-[#fffdfc] px-4 py-3 text-sm text-stone-700 outline-none transition placeholder:text-stone-400 focus:border-[#bd9292] focus:ring-2 focus:ring-rose-100'

const labelClass =
    'mb-2 block text-xs font-semibold uppercase tracking-wider text-stone-500'

const buttonClass =
    'inline-flex items-center justify-center rounded-full bg-[#a97878] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#916565] disabled:cursor-not-allowed disabled:opacity-50'

const outlineButtonClass =
    'inline-flex items-center justify-center rounded-full border border-[#c69b9b] bg-white px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#946868] transition hover:bg-[#fff3f0] disabled:opacity-50'

export function ProductsPage() {
    const { user } = useAuth()

    const [products, setProducts] = useState<Product[]>([])
    const [variants, setVariants] = useState<Variant[]>([])
    const [inventory, setInventory] = useState<Inventory[]>([])
    const [images, setImages] = useState<ProductImage[]>([])
    const [categories, setCategories] = useState<Category[]>([])
    const [brands, setBrands] = useState<Brand[]>([])

    const [form, setForm] = useState(emptyForm)
    const [variantForms, setVariantForms] = useState<VariantForm[]>([
        { ...emptyVariant },
    ])
    const [editingId, setEditingId] = useState<string | null>(null)

    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [showForm, setShowForm] = useState(false)
    const [search, setSearch] = useState('')
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [uploadingProductId, setUploadingProductId] = useState<string | null>(null)
    const [adjustingVariantId, setAdjustingVariantId] = useState<string | null>(null)

    const [adjustment, setAdjustment] = useState({
        movement_type: 'manual_adjustment',
        quantity: '',
        reason: '',
        physical_count: false,
    })

    const loadData = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const [
                productsResult,
                variantsResult,
                inventoryResult,
                imagesResult,
                categoriesResult,
                brandsResult,
            ] = await Promise.all([
                supabase.from('products').select('*').order('created_at', {
                    ascending: false,
                }),
                supabase.from('product_variants').select('*').order('created_at'),
                supabase.from('inventory_items').select('*'),
                supabase.from('product_images').select('*').order('sort_order'),
                supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
                supabase.from('brands').select('id, name').eq('is_active', true).order('name'),
            ])

            if (productsResult.error) throw productsResult.error
            if (variantsResult.error) throw variantsResult.error
            if (inventoryResult.error) throw inventoryResult.error
            if (imagesResult.error) throw imagesResult.error
            if (categoriesResult.error) throw categoriesResult.error
            if (brandsResult.error) throw brandsResult.error

            setProducts((productsResult.data ?? []) as Product[])
            setVariants((variantsResult.data ?? []) as Variant[])
            setInventory((inventoryResult.data ?? []) as Inventory[])
            setImages((imagesResult.data ?? []) as ProductImage[])
            setCategories(categoriesResult.data ?? [])
            setBrands(brandsResult.data ?? [])
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load product data.')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadData()
    }, [loadData])

    function makeSlug(value: string) {
        return value.toLowerCase().trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
    }

    function makeSku(productName: string, variantName: string) {
        const prefix = `${makeSlug(productName)}-${makeSlug(variantName)}`
            .toUpperCase()
            .replace(/-/g, '')
            .slice(0, 18)

        return `${prefix}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
    }

    function resetForm() {
        setForm(emptyForm)
        setVariantForms([{ ...emptyVariant }])
        setEditingId(null)
        setShowForm(false)
    }

    function openNewProductForm() {
        resetForm()
        setError('')
        setMessage('')
        setShowForm(true)
    }

    function editProduct(product: Product) {
        const productVariants = variants.filter(
            (variant) => variant.product_id === product.id,
        )

        setForm({
            name: product.name,
            category_id: product.category_id,
            brand_id: product.brand_id ?? '',
            short_description: product.short_description ?? '',
            description: product.description ?? '',
            ingredients: product.ingredients ?? '',
            how_to_use: product.how_to_use ?? '',
            is_featured: product.is_featured,
            is_active: product.is_active,
        })

        setVariantForms(
            productVariants.length
                ? productVariants.map((variant) => ({
                    id: variant.id,
                    variant_name: variant.variant_name,
                    sku: variant.sku,
                    price: String(variant.price),
                    compare_at_price: variant.compare_at_price == null
                        ? ''
                        : String(variant.compare_at_price),
                    is_default: variant.is_default,
                    is_active: variant.is_active,
                    attributesText: JSON.stringify(variant.attributes ?? {}, null, 2),
                }))
                : [{ ...emptyVariant }],
        )

        setEditingId(product.id)
        setShowForm(true)
        setError('')
        setMessage('')
    }

    function updateVariant(index: number, changes: Partial<VariantForm>) {
        setVariantForms((current) =>
            current.map((variant, i) =>
                i === index ? { ...variant, ...changes } : variant,
            ),
        )
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setMessage('')

        if (!form.name.trim() || !form.category_id) {
            setError('Product name and category are required.')
            return
        }

        if (!variantForms.length) {
            setError('Add at least one product variant.')
            return
        }

        let defaultCount = 0

        for (const variant of variantForms) {
            if (!variant.variant_name.trim()) {
                setError('Every variant needs a name.')
                return
            }

            const price = Number(variant.price)
            const comparePrice = variant.compare_at_price
                ? Number(variant.compare_at_price)
                : null

            if (!variant.price || !Number.isFinite(price) || price < 0) {
                setError(`Enter a valid price for "${variant.variant_name}".`)
                return
            }

            if (
                comparePrice !== null &&
                (!Number.isFinite(comparePrice) || comparePrice < price)
            ) {
                setError(`Compare-at price for "${variant.variant_name}" must be at least its selling price.`)
                return
            }

            try {
                const parsedAttributes = JSON.parse(variant.attributesText || '{}')
                if (
                    parsedAttributes === null ||
                    Array.isArray(parsedAttributes) ||
                    typeof parsedAttributes !== 'object'
                ) {
                    throw new Error()
                }
            } catch {
                setError(`Attributes for "${variant.variant_name}" must be a valid JSON object.`)
                return
            }

            if (variant.is_default && variant.is_active) defaultCount++
        }

        if (defaultCount !== 1) {
            setError('Choose exactly one active default variant.')
            return
        }

        setSaving(true)

        try {
            const supabase = getSupabaseClient()

            const productData = {
                name: form.name.trim(),
                slug: makeSlug(form.name),
                category_id: form.category_id,
                brand_id: form.brand_id || null,
                short_description: form.short_description.trim() || null,
                description: form.description.trim() || null,
                ingredients: form.ingredients.trim() || null,
                how_to_use: form.how_to_use.trim() || null,
                is_featured: form.is_featured,
                is_active: form.is_active,
            }

            let productId = editingId

            if (editingId) {
                const { error: updateError } = await supabase
                    .from('products')
                    .update(productData)
                    .eq('id', editingId)

                if (updateError) throw updateError
            } else {
                const { data, error: insertError } = await supabase
                    .from('products')
                    .insert({
                        ...productData,
                        created_by: user?.id ?? null,
                    })
                    .select('id')
                    .single()

                if (insertError) throw insertError
                productId = data.id
            }

            if (!productId) throw new Error('Product ID was not returned.')

            for (const variant of variantForms) {
                const attributes = JSON.parse(variant.attributesText || '{}')

                const variantData = {
                    product_id: productId,
                    sku: variant.sku.trim() || makeSku(form.name, variant.variant_name),
                    variant_name: variant.variant_name.trim(),
                    attributes,
                    currency: 'PHP',
                    price: Number(variant.price),
                    compare_at_price: variant.compare_at_price
                        ? Number(variant.compare_at_price)
                        : null,
                    is_default: variant.is_default,
                    is_active: variant.is_active,
                }

                if (variant.id) {
                    const { error: variantError } = await supabase
                        .from('product_variants')
                        .update(variantData)
                        .eq('id', variant.id)

                    if (variantError) throw variantError
                } else {
                    const { error: variantError } = await supabase
                        .from('product_variants')
                        .insert(variantData)

                    if (variantError) throw variantError
                }
            }

            setMessage(editingId
                ? 'Product and variants updated. Check any stock or permission errors below.'
                : 'Product and variants saved successfully.')

            resetForm()
            await loadData()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to save product.')
        } finally {
            setSaving(false)
        }
    }

    async function toggleProduct(product: Product) {
        setError('')
        setMessage('')

        try {
            const { error: updateError } = await getSupabaseClient()
                .from('products')
                .update({ is_active: !product.is_active })
                .eq('id', product.id)

            if (updateError) throw updateError

            setMessage('Product status updated.')
            await loadData()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to update product.')
        }
    }

    async function toggleVariant(variant: Variant) {
        setError('')
        setMessage('')

        try {
            const { error: updateError } = await getSupabaseClient()
                .from('product_variants')
                .update({ is_active: !variant.is_active })
                .eq('id', variant.id)

            if (updateError) throw updateError

            setMessage('Variant status updated.')
            await loadData()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to update variant.')
        }
    }

    async function uploadProductImage(productId: string, file?: File) {
        if (!file) return

        if (!file.type.startsWith('image/')) {
            setError('Please select an image file.')
            return
        }

        if (file.size > 5 * 1024 * 1024) {
            setError('Image must be 5 MB or smaller.')
            return
        }

        setError('')
        setMessage('')
        setUploadingProductId(productId)

        const supabase = getSupabaseClient()
        const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const storagePath = `products/${productId}/${crypto.randomUUID()}.${extension}`

        try {
            const { error: uploadError } = await supabase.storage
                .from(BUCKET)
                .upload(storagePath, file, {
                    cacheControl: '3600',
                    upsert: false,
                    contentType: file.type,
                })

            if (uploadError) throw uploadError

            const existingPrimary = images.filter(
                (image) => image.product_id === productId && image.is_primary,
            ).length === 0

            const { error: imageError } = await supabase
                .from('product_images')
                .insert({
                    product_id: productId,
                    storage_bucket: BUCKET,
                    storage_path: storagePath,
                    alt_text: file.name,
                    sort_order: images.filter((image) => image.product_id === productId).length,
                    is_primary: existingPrimary,
                })

            if (imageError) {
                await supabase.storage.from(BUCKET).remove([storagePath])
                throw imageError
            }

            setMessage('Product image uploaded successfully.')
            await loadData()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to upload image.')
        } finally {
            setUploadingProductId(null)
        }
    }

    async function setPrimaryImage(image: ProductImage) {
        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { error: clearError } = await supabase
                .from('product_images')
                .update({ is_primary: false })
                .eq('product_id', image.product_id)

            if (clearError) throw clearError

            const { error: setErrorResult } = await supabase
                .from('product_images')
                .update({ is_primary: true })
                .eq('id', image.id)

            if (setErrorResult) throw setErrorResult

            setMessage('Primary image updated.')
            await loadData()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to update primary image.')
        }
    }

    async function adjustStock(variantId: string) {
        setError('')
        setMessage('')

        const quantity = Number(adjustment.quantity)

        if (!Number.isInteger(quantity) || quantity === 0) {
            setError('Enter a non-zero whole-number stock adjustment.')
            return
        }

        if (!adjustment.reason.trim()) {
            setError('Please provide a reason for the stock adjustment.')
            return
        }

        if (adjustment.movement_type === 'damage_loss' && quantity > 0) {
            setError('Damage/loss must use a negative quantity.')
            return
        }

        if (adjustment.movement_type === 'return_restock' && quantity < 0) {
            setError('Return/restock must use a positive quantity.')
            return
        }

        setAdjustingVariantId(variantId)

        try {
            const { error: rpcError } = await getSupabaseClient().rpc(
                'adjust_inventory_stock',
                {
                    p_variant_id: variantId,
                    p_movement_type: adjustment.movement_type,
                    p_quantity_delta: quantity,
                    p_reason: adjustment.reason.trim(),
                    p_is_physical_count: adjustment.physical_count,
                },
            )

            if (rpcError) throw rpcError

            setMessage('Stock adjustment recorded successfully.')
            setAdjustment({
                movement_type: 'manual_adjustment',
                quantity: '',
                reason: '',
                physical_count: false,
            })
            await loadData()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to adjust stock.')
        } finally {
            setAdjustingVariantId(null)
        }
    }

    function formatPrice(value: number) {
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: 'PHP',
        }).format(value)
    }

    function imageUrl(image: ProductImage) {
        return getSupabaseClient()
            .storage
            .from(image.storage_bucket)
            .getPublicUrl(image.storage_path).data.publicUrl
    }

    const filteredProducts = products.filter((product) =>
        product.name.toLowerCase().includes(search.toLowerCase()),
    )

    return (
        <main className="beauty-page space-y-8">
            {/* Header */}
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div>
                    <p className="beauty-eyebrow">Administration / Catalog</p>
                    <h1 className="beauty-heading mt-2 text-3xl sm:text-4xl">
                        Product Management
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        Curate your beauty collection, product details, images, variants, and stock.
                    </p>
                </div>

                <button type="button" onClick={openNewProductForm} className={buttonClass}>
                    + Add New Product
                </button>
            </div>

            {/* Feedback */}
            {message && (
                <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
                    {message}
                </div>
            )}

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <p className="font-semibold">Something needs your attention</p>
                    <p className="mt-1 break-words">{error}</p>
                </div>
            )}

            {/* Catalog overview */}
            <section className="grid gap-4 sm:grid-cols-3">
                <div className="beauty-card relative overflow-hidden p-6">
                    <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-rose-50" />
                    <div className="relative">
                        <p className="beauty-eyebrow">Beauty Collection</p>
                        <p className="mt-3 text-4xl font-semibold text-stone-800">{products.length}</p>
                        <p className="mt-2 text-sm text-stone-500">Total Products</p>
                    </div>
                </div>
                <div className="beauty-card relative overflow-hidden p-6">
                    <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-orange-50" />
                    <div className="relative">
                        <p className="beauty-eyebrow">Available Catalog</p>
                        <p className="mt-3 text-4xl font-semibold text-stone-800">
                            {products.filter((product) => product.is_active).length}
                        </p>
                        <p className="mt-2 text-sm text-stone-500">Active Products</p>
                    </div>
                </div>
                <div className="beauty-card relative overflow-hidden p-6">
                    <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-pink-50" />
                    <div className="relative">
                        <p className="beauty-eyebrow">Product Options</p>
                        <p className="mt-3 text-4xl font-semibold text-stone-800">{variants.length}</p>
                        <p className="mt-2 text-sm text-stone-500">Total Variants</p>
                    </div>
                </div>
            </section>

            {/* Product form */}
            {showForm && (
                <form onSubmit={handleSubmit} className="beauty-card space-y-7 p-6 sm:p-8">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rose-100 pb-5">
                        <div>
                            <p className="beauty-eyebrow">{editingId ? 'Update Catalog' : 'New Collection Item'}</p>
                            <h2 className="mt-1 font-display text-2xl font-semibold text-stone-800">
                                {editingId ? 'Edit Product' : 'Add New Product'}
                            </h2>
                            <p className="mt-1 text-sm text-stone-500">
                                Enter the product information and its available variants.
                            </p>
                        </div>
                        <button type="button" onClick={resetForm} className={outlineButtonClass}>
                            Close Form
                        </button>
                    </div>

                    <section className="space-y-5">
                        <div>
                            <p className="beauty-eyebrow">01 / Product Information</p>
                            <h3 className="mt-1 font-display text-xl font-semibold text-stone-800">
                                General Details
                            </h3>
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Product Name *</label>
                                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} placeholder="Enter product name" />
                            </div>
                            <div>
                                <label className={labelClass}>Category *</label>
                                <select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className={inputClass}>
                                    <option value="">Select category</option>
                                    {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Brand</label>
                                <select value={form.brand_id} onChange={(e) => setForm({ ...form, brand_id: e.target.value })} className={inputClass}>
                                    <option value="">No brand selected</option>
                                    {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Short Description</label>
                                <input value={form.short_description} onChange={(e) => setForm({ ...form, short_description: e.target.value })} className={inputClass} placeholder="A short product introduction" />
                            </div>
                        </div>

                        <div>
                            <label className={labelClass}>Full Description</label>
                            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} placeholder="Describe the product..." />
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Ingredients</label>
                                <textarea rows={3} value={form.ingredients} onChange={(e) => setForm({ ...form, ingredients: e.target.value })} className={inputClass} placeholder="List product ingredients..." />
                            </div>
                            <div>
                                <label className={labelClass}>How to Use</label>
                                <textarea rows={3} value={form.how_to_use} onChange={(e) => setForm({ ...form, how_to_use: e.target.value })} className={inputClass} placeholder="Provide usage instructions..." />
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-6 rounded-xl bg-[#fffaf8] p-4">
                            <label className="flex items-center gap-2 text-sm text-stone-700">
                                <input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} className="accent-[#a97878]" />
                                Featured product
                            </label>
                            <label className="flex items-center gap-2 text-sm text-stone-700">
                                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="accent-[#a97878]" />
                                Active product
                            </label>
                        </div>
                    </section>

                    <section className="space-y-5 border-t border-rose-100 pt-7">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="beauty-eyebrow">02 / Product Options</p>
                                <h3 className="mt-1 font-display text-xl font-semibold text-stone-800">Variants & Pricing</h3>
                                <p className="mt-1 text-sm text-stone-500">
                                    Add shades, sizes, or other product options.
                                </p>
                            </div>
                            <button type="button" onClick={() => setVariantForms((current) => [
                                ...current,
                                { ...emptyVariant, variant_name: '', is_default: false },
                            ])} className={outlineButtonClass}>
                                + Add Variant
                            </button>
                        </div>

                        <div className="space-y-4">
                            {variantForms.map((variant, index) => (
                                <div key={variant.id ?? index} className="rounded-2xl border border-rose-100 bg-[#fffdfc] p-5">
                                    <div className="mb-4 flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">Variant {index + 1}</p>
                                            <h4 className="mt-1 font-semibold text-stone-800">{variant.variant_name || 'New Variant'}</h4>
                                        </div>
                                        {!variant.id && variantForms.length > 1 && (
                                            <button type="button" onClick={() => setVariantForms((current) => current.filter((_, i) => i !== index))} className="text-xs font-semibold text-red-600 hover:underline">
                                                Remove Unsaved Variant
                                            </button>
                                        )}
                                    </div>

                                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                        <div>
                                            <label className={labelClass}>Variant / Shade Name *</label>
                                            <input required value={variant.variant_name} onChange={(e) => updateVariant(index, { variant_name: e.target.value })} className={inputClass} placeholder="e.g. Rose Pink, 30ml" />
                                        </div>
                                        <div>
                                            <label className={labelClass}>SKU (Optional)</label>
                                            <input value={variant.sku} onChange={(e) => updateVariant(index, { sku: e.target.value })} className={inputClass} placeholder="Auto-generated if blank" />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Selling Price (₱) *</label>
                                            <input required type="number" min="0" step="0.01" value={variant.price} onChange={(e) => updateVariant(index, { price: e.target.value })} className={inputClass} />
                                        </div>
                                        <div>
                                            <label className={labelClass}>Compare-at Price (₱)</label>
                                            <input type="number" min="0" step="0.01" value={variant.compare_at_price} onChange={(e) => updateVariant(index, { compare_at_price: e.target.value })} className={inputClass} />
                                        </div>
                                    </div>

                                    <div className="mt-4 flex flex-wrap gap-5">
                                        <label className="flex items-center gap-2 text-sm text-stone-700">
                                            <input type="checkbox" checked={variant.is_default} onChange={(e) => setVariantForms((current) => current.map((item, i) => ({
                                                ...item,
                                                is_default: i === index ? e.target.checked : e.target.checked ? false : item.is_default,
                                            })))} className="accent-[#a97878]" />
                                            Default variant
                                        </label>
                                        <label className="flex items-center gap-2 text-sm text-stone-700">
                                            <input type="checkbox" checked={variant.is_active} onChange={(e) => updateVariant(index, { is_active: e.target.checked })} className="accent-[#a97878]" />
                                            Active variant
                                        </label>
                                    </div>

                                    <div className="mt-4">
                                        <label className={labelClass}>Variant Attributes (JSON)</label>
                                        <textarea rows={3} value={variant.attributesText} onChange={(e) => updateVariant(index, { attributesText: e.target.value })} className={`${inputClass} font-mono text-xs`} placeholder={'{"shade":"Rose Pink","size":"30ml"}'} />
                                    </div>

                                    {variant.id && (
                                        <p className="mt-3 text-xs text-stone-500">
                                            Existing variant. Its inventory record is managed separately below.
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>

                    <div className="flex flex-wrap gap-3 border-t border-rose-100 pt-6">
                        <button type="submit" disabled={saving} className={buttonClass}>
                            {saving ? 'Saving...' : editingId ? 'Save Product Changes' : 'Save Product'}
                        </button>
                        <button type="button" onClick={resetForm} className={outlineButtonClass}>
                            Cancel
                        </button>
                    </div>
                </form>
            )}

            {/* Catalog list */}
            <section className="space-y-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <p className="beauty-eyebrow">Your Collection</p>
                        <h2 className="mt-1 font-display text-2xl font-semibold text-stone-800">
                            Product Catalog
                        </h2>
                        <p className="mt-1 text-sm text-stone-500">
                            {products.length} registered products
                        </p>
                    </div>

                    <div className="w-full sm:max-w-sm">
                        <label className={labelClass}>Search Products</label>
                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product name..." className={inputClass} />
                    </div>
                </div>

                {loading ? (
                    <div className="beauty-card p-10 text-center text-sm text-stone-500">
                        Loading product catalog...
                    </div>
                ) : filteredProducts.length === 0 ? (
                    <div className="beauty-card p-10 text-center">
                        <p className="font-display text-2xl text-stone-800">No Products Found</p>
                        <p className="mt-2 text-sm text-stone-500">
                            {search ? 'Try a different search term.' : 'Add a product to begin building your catalog.'}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {filteredProducts.map((product) => {
                            const productVariants = variants.filter((variant) => variant.product_id === product.id)
                            const productImages = images.filter((image) => image.product_id === product.id)
                            const primaryImage = productImages.find((image) => image.is_primary)
                            const category = categories.find((item) => item.id === product.category_id)
                            const brand = brands.find((item) => item.id === product.brand_id)

                            return (
                                <article key={product.id} className="beauty-card overflow-hidden">
                                    <div className="p-5 sm:p-6">
                                        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                                            <div className="flex min-w-0 gap-4">
                                                {primaryImage ? (
                                                    <img src={imageUrl(primaryImage)} alt={product.name} className="h-24 w-24 shrink-0 rounded-2xl border border-rose-100 object-cover" />
                                                ) : (
                                                    <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-center font-display text-sm italic text-rose-700">
                                                        GLOWELLE
                                                    </div>
                                                )}

                                                <div className="min-w-0">
                                                    <p className="beauty-eyebrow">{category?.name ?? 'Category unavailable'}</p>
                                                    <h3 className="mt-1 break-words font-display text-2xl font-semibold text-stone-800">{product.name}</h3>
                                                    <p className="mt-1 text-sm text-stone-500">{brand?.name ?? 'No brand assigned'}</p>
                                                    {product.short_description && (
                                                        <p className="mt-2 text-sm leading-6 text-stone-500">{product.short_description}</p>
                                                    )}
                                                    <div className="mt-3 flex flex-wrap gap-2">
                                                        <span className={`rounded-full px-3 py-1 text-[10px] font-semibold ${product.is_active ? 'bg-green-50 text-green-700' : 'bg-stone-100 text-stone-600'}`}>
                                                            {product.is_active ? 'Active' : 'Inactive'}
                                                        </span>
                                                        {product.is_featured && (
                                                            <span className="rounded-full bg-rose-50 px-3 py-1 text-[10px] font-semibold text-rose-700">Featured</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex shrink-0 flex-wrap gap-2">
                                                <button type="button" onClick={() => editProduct(product)} className={outlineButtonClass}>Edit Product</button>
                                                <button type="button" onClick={() => void toggleProduct(product)} className={outlineButtonClass}>
                                                    {product.is_active ? 'Deactivate' : 'Activate'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="border-t border-rose-100 bg-[#fffdfc] p-5 sm:p-6">
                                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                                            <div>
                                                <p className="beauty-eyebrow">Product Media</p>
                                                <h4 className="mt-1 font-display text-xl font-semibold text-stone-800">Images & Variants</h4>
                                            </div>

                                            <label className={`${outlineButtonClass} cursor-pointer`}>
                                                {uploadingProductId === product.id ? 'Uploading...' : '+ Upload Image'}
                                                <input type="file" accept="image/*" className="hidden" disabled={uploadingProductId === product.id} onChange={(e) => {
                                                    const file = e.target.files?.[0]
                                                    void uploadProductImage(product.id, file)
                                                    e.currentTarget.value = ''
                                                }} />
                                            </label>
                                        </div>

                                        {productImages.length > 0 && (
                                            <div className="mb-6 flex flex-wrap gap-4">
                                                {productImages.map((image) => (
                                                    <div key={image.id} className="w-24">
                                                        <img src={imageUrl(image)} alt={image.alt_text ?? product.name} className="h-20 w-24 rounded-xl border border-rose-100 object-cover" />
                                                        <button type="button" onClick={() => void setPrimaryImage(image)} disabled={image.is_primary} className={`mt-2 text-left text-[10px] font-semibold ${image.is_primary ? 'text-green-700' : 'text-rose-700 hover:underline'}`}>
                                                            {image.is_primary ? '✓ Primary image' : 'Set as primary'}
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {productVariants.length === 0 ? (
                                            <p className="rounded-xl bg-white p-5 text-sm text-stone-500">
                                                No variants have been created for this product.
                                            </p>
                                        ) : (
                                            <div className="space-y-4">
                                                {productVariants.map((variant) => {
                                                    const stock = inventory.find((item) => item.variant_id === variant.id)
                                                    const available = stock ? stock.quantity_on_hand - stock.quantity_reserved : null

                                                    return (
                                                        <div key={variant.id} className="rounded-2xl border border-rose-100 bg-white p-5">
                                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                                <div>
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <h5 className="font-semibold text-stone-800">{variant.variant_name}</h5>
                                                                        {variant.is_default && <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-semibold text-rose-700">Default</span>}
                                                                    </div>
                                                                    <p className="mt-1 text-xs text-stone-500">SKU: {variant.sku}</p>
                                                                    <p className="mt-2 font-semibold text-rose-800">{formatPrice(Number(variant.price))}</p>
                                                                    <p className="mt-1 text-xs text-stone-500">{variant.is_active ? 'Active variant' : 'Inactive variant'}</p>
                                                                </div>

                                                                <button type="button" onClick={() => void toggleVariant(variant)} className={outlineButtonClass}>
                                                                    {variant.is_active ? 'Deactivate Variant' : 'Activate Variant'}
                                                                </button>
                                                            </div>

                                                            <div className="mt-4 grid gap-3 sm:grid-cols-3">
                                                                <div className="rounded-xl bg-[#fff8f5] p-4">
                                                                    <p className="text-xs text-stone-500">On Hand</p>
                                                                    <p className="mt-1 text-2xl font-semibold text-stone-800">{stock?.quantity_on_hand ?? '—'}</p>
                                                                </div>
                                                                <div className="rounded-xl bg-[#fff8f5] p-4">
                                                                    <p className="text-xs text-stone-500">Reserved</p>
                                                                    <p className="mt-1 text-2xl font-semibold text-stone-800">{stock?.quantity_reserved ?? '—'}</p>
                                                                </div>
                                                                <div className="rounded-xl bg-[#fff8f5] p-4">
                                                                    <p className="text-xs text-stone-500">Available</p>
                                                                    <p className="mt-1 text-2xl font-semibold text-stone-800">{available ?? '—'}</p>
                                                                </div>
                                                            </div>

                                                            {stock && (
                                                                <p className="mt-3 text-xs text-stone-500">
                                                                    Reorder level: {stock.reorder_level} · Average cost: {formatPrice(Number(stock.average_cost))}
                                                                </p>
                                                            )}

                                                            {!stock ? (
                                                                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                                                                    Inventory record not found for this variant.
                                                                </p>
                                                            ) : (
                                                                <details className="mt-5 border-t border-rose-100 pt-4">
                                                                    <summary className="cursor-pointer text-sm font-semibold text-rose-800">
                                                                        Adjust Stock
                                                                    </summary>

                                                                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                                                        <div>
                                                                            <label className={labelClass}>Movement Type</label>
                                                                            <select value={adjustment.movement_type} onChange={(e) => setAdjustment({ ...adjustment, movement_type: e.target.value })} className={inputClass}>
                                                                                <option value="manual_adjustment">Manual Adjustment</option>
                                                                                <option value="damage_loss">Damage / Loss</option>
                                                                                <option value="return_restock">Return / Restock</option>
                                                                            </select>
                                                                        </div>

                                                                        <div>
                                                                            <label className={labelClass}>Quantity Change (+ / -)</label>
                                                                            <input type="number" step="1" value={adjustment.quantity} onChange={(e) => setAdjustment({ ...adjustment, quantity: e.target.value })} placeholder="Enter whole-number quantity" className={inputClass} />
                                                                        </div>

                                                                        <div className="sm:col-span-2">
                                                                            <label className={labelClass}>Reason for Adjustment</label>
                                                                            <input value={adjustment.reason} onChange={(e) => setAdjustment({ ...adjustment, reason: e.target.value })} placeholder="Explain the reason for this adjustment" className={inputClass} />
                                                                        </div>

                                                                        <label className="flex items-center gap-2 text-sm text-stone-700 sm:col-span-2">
                                                                            <input type="checkbox" checked={adjustment.physical_count} onChange={(e) => setAdjustment({ ...adjustment, physical_count: e.target.checked })} className="accent-[#a97878]" />
                                                                            This adjustment is based on a physical stock count.
                                                                        </label>

                                                                        <button type="button" disabled={adjustingVariantId === variant.id} onClick={() => void adjustStock(variant.id)} className={`${buttonClass} sm:col-span-2`}>
                                                                            {adjustingVariantId === variant.id ? 'Saving Adjustment...' : 'Save Stock Adjustment'}
                                                                        </button>
                                                                    </div>
                                                                </details>
                                                            )}
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </section>
        </main>
    )
}
