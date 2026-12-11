
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type Supplier = {
    id: string
    code: string
    name: string
    contact_name: string | null
    email: string | null
    phone: string | null
    address: string | null
    payment_terms: string | null
    is_active: boolean
}

const emptyForm = {
    code: '',
    name: '',
    contact_name: '',
    email: '',
    phone: '',
    address: '',
    payment_terms: '',
}

export function SuppliersPage() {
    const [suppliers, setSuppliers] = useState<Supplier[]>([])
    const [form, setForm] = useState(emptyForm)
    const [search, setSearch] = useState('')
    const [showForm, setShowForm] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const loadSuppliers = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('suppliers')
                .select('*')
                .order('name', { ascending: true })

            if (queryError) throw queryError

            setSuppliers((data ?? []) as Supplier[])
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load suppliers.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadSuppliers()
    }, [loadSuppliers])

    const filteredSuppliers = suppliers.filter((supplier) => {
        const term = search.trim().toLowerCase()

        return (
            supplier.name.toLowerCase().includes(term) ||
            supplier.code.toLowerCase().includes(term) ||
            (supplier.contact_name ?? '').toLowerCase().includes(term) ||
            (supplier.email ?? '').toLowerCase().includes(term) ||
            (supplier.phone ?? '').toLowerCase().includes(term)
        )
    })

    function openAddForm() {
        setEditingId(null)
        setForm(emptyForm)
        setShowForm(true)
        setError('')
        setSuccess('')
    }

    function openEditForm(supplier: Supplier) {
        setEditingId(supplier.id)
        setForm({
            code: supplier.code,
            name: supplier.name,
            contact_name: supplier.contact_name ?? '',
            email: supplier.email ?? '',
            phone: supplier.phone ?? '',
            address: supplier.address ?? '',
            payment_terms: supplier.payment_terms ?? '',
        })
        setShowForm(true)
        setError('')
        setSuccess('')
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    async function saveSupplier(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setSuccess('')

        if (!form.code.trim() || !form.name.trim()) {
            setError('Supplier code and supplier name are required.')
            return
        }

        setSaving(true)

        const supplierData = {
            code: form.code.trim(),
            name: form.name.trim(),
            contact_name: form.contact_name.trim() || null,
            email: form.email.trim() || null,
            phone: form.phone.trim() || null,
            address: form.address.trim() || null,
            payment_terms: form.payment_terms.trim() || null,
        }

        try {
            const supabase = getSupabaseClient()

            if (editingId) {
                const { error: updateError } = await supabase
                    .from('suppliers')
                    .update(supplierData)
                    .eq('id', editingId)

                if (updateError) throw updateError

                setSuccess('Supplier updated successfully.')
            } else {
                const { error: insertError } = await supabase
                    .from('suppliers')
                    .insert(supplierData)

                if (insertError) throw insertError

                setSuccess('Supplier added successfully.')
            }

            setForm(emptyForm)
            setEditingId(null)
            setShowForm(false)
            await loadSuppliers()
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to save supplier.',
            )
        } finally {
            setSaving(false)
        }
    }

    async function toggleSupplierStatus(supplier: Supplier) {
        const action = supplier.is_active ? 'deactivate' : 'reactivate'

        if (!window.confirm(`Are you sure you want to ${action} ${supplier.name}?`)) {
            return
        }

        setError('')
        setSuccess('')

        try {
            const supabase = getSupabaseClient()

            const { error: updateError } = await supabase
                .from('suppliers')
                .update({ is_active: !supplier.is_active })
                .eq('id', supplier.id)

            if (updateError) throw updateError

            setSuccess(
                supplier.is_active
                    ? 'Supplier deactivated successfully.'
                    : 'Supplier reactivated successfully.',
            )

            await loadSuppliers()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update supplier status.',
            )
        }
    }

    const inputClass =
        'mt-2 w-full rounded-xl border border-[#eadbd7] bg-[#fffdfb] px-4 py-3 text-sm text-[#493a38] outline-none transition placeholder:text-[#b6a5a0] focus:border-[#c58c91] focus:ring-2 focus:ring-[#f3e2e2]'

    const activeCount = suppliers.filter((supplier) => supplier.is_active).length
    const inactiveCount = suppliers.length - activeCount

    return (
        <div className="beauty-page space-y-8">
            <header className="relative overflow-hidden rounded-[28px] border border-[#eadbd7] bg-gradient-to-br from-[#fffaf7] via-[#f9eeee] to-[#f2e2dc] p-6 shadow-beauty sm:p-9">
                <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                    <div>
                        <p className="beauty-eyebrow">
                            GLOWELLE · ADMINISTRATION
                        </p>

                        <h1 className="beauty-heading mt-3 text-3xl text-[#493a38] sm:text-5xl">
                            Supplier Directory
                        </h1>

                        <p className="mt-3 max-w-xl text-sm leading-6 text-[#806d68]">
                            Manage supplier profiles, business contacts, and purchasing partnerships.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => void loadSuppliers()}
                            disabled={loading}
                            className="beauty-button-outline disabled:opacity-50"
                        >
                            {loading ? 'Refreshing...' : '↻ Refresh'}
                        </button>

                        <button
                            type="button"
                            onClick={openAddForm}
                            className="beauty-button"
                        >
                            + Add Supplier
                        </button>
                    </div>
                </div>

                <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/60" />
                <div className="pointer-events-none absolute -bottom-24 right-32 h-52 w-52 rounded-full bg-white/30 blur-2xl" />
            </header>

            <section className="grid gap-4 sm:grid-cols-3">
                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Total Suppliers
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {suppliers.length}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        All supplier records
                    </p>
                </div>

                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Active Suppliers
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {activeCount}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Currently active partners
                    </p>
                </div>

                <div className="beauty-card p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#a1847e]">
                        Inactive Suppliers
                    </p>
                    <p className="mt-3 text-4xl font-semibold text-[#493a38]">
                        {inactiveCount}
                    </p>
                    <p className="mt-2 text-sm text-[#927e78]">
                        Deactivated records
                    </p>
                </div>
            </section>

            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <p className="font-semibold">Something went wrong</p>
                    <p className="mt-1">{error}</p>
                </div>
            )}

            {success && (
                <div className="rounded-2xl border border-[#d9e8d9] bg-[#f1f8f0] p-4 text-sm text-[#52744e]">
                    {success}
                </div>
            )}

            {showForm && (
                <form
                    onSubmit={saveSupplier}
                    className="beauty-card space-y-6 p-6 sm:p-8"
                >
                    <div className="border-b border-[#f0e5e1] pb-5">
                        <p className="beauty-eyebrow">
                            SUPPLIER INFORMATION
                        </p>

                        <h2 className="beauty-heading mt-2 text-3xl text-[#493a38]">
                            {editingId ? 'Edit Supplier' : 'Add New Supplier'}
                        </h2>

                        <p className="mt-2 text-sm text-[#927e78]">
                            Enter the supplier's business and contact details.
                        </p>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                        <label className="text-sm font-semibold text-[#66514c]">
                            Supplier Code *
                            <input
                                required
                                value={form.code}
                                onChange={(event) =>
                                    setForm({ ...form, code: event.target.value })
                                }
                                placeholder="Example: SUP-001"
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Supplier Name *
                            <input
                                required
                                value={form.name}
                                onChange={(event) =>
                                    setForm({ ...form, name: event.target.value })
                                }
                                placeholder="Business or supplier name"
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Contact Person
                            <input
                                value={form.contact_name}
                                onChange={(event) =>
                                    setForm({ ...form, contact_name: event.target.value })
                                }
                                placeholder="Contact person's name"
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Email Address
                            <input
                                type="email"
                                value={form.email}
                                onChange={(event) =>
                                    setForm({ ...form, email: event.target.value })
                                }
                                placeholder="supplier@example.com"
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Phone Number
                            <input
                                value={form.phone}
                                onChange={(event) =>
                                    setForm({ ...form, phone: event.target.value })
                                }
                                placeholder="Contact number"
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c]">
                            Payment Terms
                            <input
                                value={form.payment_terms}
                                onChange={(event) =>
                                    setForm({ ...form, payment_terms: event.target.value })
                                }
                                placeholder="Example: 30 days"
                                className={inputClass}
                            />
                        </label>

                        <label className="text-sm font-semibold text-[#66514c] sm:col-span-2">
                            Business Address
                            <textarea
                                rows={3}
                                value={form.address}
                                onChange={(event) =>
                                    setForm({ ...form, address: event.target.value })
                                }
                                placeholder="Enter complete supplier address"
                                className={inputClass}
                            />
                        </label>
                    </div>

                    <div className="flex flex-wrap gap-3 border-t border-[#f0e5e1] pt-5">
                        <button
                            type="submit"
                            disabled={saving}
                            className="beauty-button disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {saving
                                ? 'Saving Supplier...'
                                : editingId
                                    ? 'Update Supplier'
                                    : 'Save Supplier'}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setShowForm(false)
                                setEditingId(null)
                                setForm(emptyForm)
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
                <div className="flex flex-col justify-between gap-4 border-b border-[#f0e5e1] p-6 sm:flex-row sm:items-center">
                    <div>
                        <p className="beauty-eyebrow">
                            BUSINESS PARTNERS
                        </p>

                        <h2 className="beauty-heading mt-2 text-2xl text-[#493a38] sm:text-3xl">
                            Supplier Directory
                        </h2>

                        <p className="mt-1 text-sm text-[#927e78]">
                            Search, update, and manage supplier records.
                        </p>
                    </div>

                    <div className="w-full sm:max-w-xs">
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search suppliers..."
                            aria-label="Search suppliers"
                            className="w-full rounded-xl border border-[#eadbd7] bg-[#fffdfb] px-4 py-3 text-sm text-[#493a38] outline-none transition placeholder:text-[#b6a5a0] focus:border-[#c58c91] focus:ring-2 focus:ring-[#f3e2e2]"
                        />
                    </div>
                </div>

                {loading ? (
                    <div className="p-10 text-center">
                        <p className="text-sm text-[#927e78]">
                            Loading supplier records...
                        </p>
                    </div>
                ) : filteredSuppliers.length === 0 ? (
                    <div className="px-6 py-16 text-center">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f8eae8] text-3xl text-[#bd898c]">
                            ♡
                        </div>

                        <h3 className="mt-4 text-lg font-semibold text-[#493a38]">
                            No Suppliers Found
                        </h3>

                        <p className="mt-2 text-sm text-[#927e78]">
                            {search
                                ? 'Try another search term.'
                                : 'Add a supplier to start building your directory.'}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="border-b border-[#f0e5e1] px-6 py-3">
                            <p className="text-xs font-medium text-[#927e78]">
                                Showing {filteredSuppliers.length} of {suppliers.length} suppliers
                            </p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1100px] text-left text-sm">
                                <thead className="bg-[#fbf3f0] text-[11px] uppercase tracking-[0.13em] text-[#92736e]">
                                    <tr>
                                        <th className="px-5 py-4 font-semibold">Supplier Code</th>
                                        <th className="px-5 py-4 font-semibold">Supplier Name</th>
                                        <th className="px-5 py-4 font-semibold">Contact Person</th>
                                        <th className="px-5 py-4 font-semibold">Email</th>
                                        <th className="px-5 py-4 font-semibold">Phone</th>
                                        <th className="px-5 py-4 font-semibold">Payment Terms</th>
                                        <th className="px-5 py-4 font-semibold">Status</th>
                                        <th className="px-5 py-4 font-semibold">Actions</th>
                                    </tr>
                                </thead>

                                <tbody className="divide-y divide-[#f3eae6]">
                                    {filteredSuppliers.map((supplier) => (
                                        <tr
                                            key={supplier.id}
                                            className="transition hover:bg-[#fffaf8]"
                                        >
                                            <td className="px-5 py-4 font-medium text-[#a47778]">
                                                {supplier.code}
                                            </td>

                                            <td className="px-5 py-4 font-semibold text-[#493a38]">
                                                {supplier.name}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {supplier.contact_name || '—'}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {supplier.email || '—'}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {supplier.phone || '—'}
                                            </td>

                                            <td className="px-5 py-4 text-[#806d68]">
                                                {supplier.payment_terms || '—'}
                                            </td>

                                            <td className="px-5 py-4">
                                                <span
                                                    className={`rounded-full px-3 py-1 text-xs font-semibold ${supplier.is_active
                                                            ? 'bg-[#edf6ed] text-[#52744e]'
                                                            : 'bg-[#f5eaea] text-[#a16f70]'
                                                        }`}
                                                >
                                                    {supplier.is_active ? 'Active' : 'Inactive'}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditForm(supplier)}
                                                        className="rounded-lg border border-[#eadbd7] px-3 py-2 text-xs font-semibold text-[#9c7174] transition hover:bg-[#fbefed]"
                                                    >
                                                        Edit
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => void toggleSupplierStatus(supplier)}
                                                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${supplier.is_active
                                                                ? 'border border-red-200 text-red-600 hover:bg-red-50'
                                                                : 'border border-[#d9e8d9] text-[#52744e] hover:bg-[#f1f8f0]'
                                                            }`}
                                                    >
                                                        {supplier.is_active
                                                            ? 'Deactivate'
                                                            : 'Reactivate'}
                                                    </button>
                                                </div>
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
