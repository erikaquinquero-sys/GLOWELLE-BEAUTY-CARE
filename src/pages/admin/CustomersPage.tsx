
import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase'

type Customer = {
    id: string
    profile_id: string | null
    customer_code: string
    full_name: string
    email: string | null
    phone: string | null
    marketing_opt_in: boolean
    created_at: string
    updated_at: string
}

function formatDate(value: string) {
    return new Date(value).toLocaleDateString('en-PH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    })
}

export function CustomersPage() {
    const [customers, setCustomers] = useState<Customer[]>([])
    const [search, setSearch] = useState('')
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const loadCustomers = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const supabase = getSupabaseClient()

            const { data, error: queryError } = await supabase
                .from('customers')
                .select('*')
                .order('created_at', { ascending: false })

            if (queryError) throw queryError

            const records = (data ?? []) as Customer[]
            setCustomers(records)

            setSelectedCustomer((current) =>
                current
                    ? records.find((customer) => customer.id === current.id) ?? null
                    : null,
            )
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to load customers.',
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadCustomers()
    }, [loadCustomers])

    const filteredCustomers = customers.filter((customer) => {
        const term = search.toLowerCase().trim()

        return (
            customer.full_name.toLowerCase().includes(term) ||
            customer.customer_code.toLowerCase().includes(term) ||
            (customer.email ?? '').toLowerCase().includes(term) ||
            (customer.phone ?? '').toLowerCase().includes(term)
        )
    })

    const emailCount = customers.filter((customer) => customer.email).length
    const marketingCount = customers.filter(
        (customer) => customer.marketing_opt_in,
    ).length

    return (
        <main className="beauty-page space-y-8">
            {/* Page heading */}
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div>
                    <p className="beauty-eyebrow">Administration / Customers</p>
                    <h1 className="beauty-heading mt-2 text-3xl sm:text-4xl">
                        Customer Management
                    </h1>
                    <p className="mt-2 text-sm text-stone-500">
                        View registered customers and their account information.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadCustomers()}
                    disabled={loading}
                    className="beauty-button-outline inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <span>{loading ? 'Refreshing...' : '↻ Refresh Customers'}</span>
                </button>
            </div>

            {/* Statistics */}
            <section className="grid gap-4 sm:grid-cols-3">
                <div className="beauty-card relative overflow-hidden p-6">
                    <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-rose-50" />
                    <div className="relative">
                        <p className="beauty-eyebrow">Customer Community</p>
                        <p className="mt-4 text-4xl font-semibold text-stone-800">
                            {customers.length}
                        </p>
                        <p className="mt-2 text-sm text-stone-500">
                            Total Registered Customers
                        </p>
                    </div>
                </div>

                <div className="beauty-card relative overflow-hidden p-6">
                    <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-orange-50" />
                    <div className="relative">
                        <p className="beauty-eyebrow">Contact Information</p>
                        <p className="mt-4 text-4xl font-semibold text-stone-800">
                            {emailCount}
                        </p>
                        <p className="mt-2 text-sm text-stone-500">
                            Customers With Email Addresses
                        </p>
                    </div>
                </div>

                <div className="beauty-card relative overflow-hidden p-6">
                    <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-pink-50" />
                    <div className="relative">
                        <p className="beauty-eyebrow">Customer Preferences</p>
                        <p className="mt-4 text-4xl font-semibold text-stone-800">
                            {marketingCount}
                        </p>
                        <p className="mt-2 text-sm text-stone-500">
                            Marketing Opt-In
                        </p>
                    </div>
                </div>
            </section>

            {/* Error message */}
            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                    <p className="font-semibold">Unable to load customers</p>
                    <p className="mt-2 break-words">{error}</p>
                    <button
                        type="button"
                        onClick={() => void loadCustomers()}
                        className="mt-3 font-semibold underline"
                    >
                        Try Again
                    </button>
                </div>
            )}

            {/* Customer list and details */}
            <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
                <div className="beauty-card overflow-hidden">
                    <div className="border-b border-rose-100/80 p-6">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                            <div>
                                <p className="beauty-eyebrow">Customer Directory</p>
                                <h2 className="mt-1 font-display text-2xl font-semibold text-stone-800">
                                    Registered Customers
                                </h2>
                            </div>

                            <span className="w-fit rounded-full bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">
                                {filteredCustomers.length} Customers
                            </span>
                        </div>

                        <div className="mt-5">
                            <label
                                htmlFor="customer-search"
                                className="mb-2 block text-xs font-semibold uppercase tracking-wider text-stone-500"
                            >
                                Search Customers
                            </label>

                            <input
                                id="customer-search"
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search by name, email, phone, or customer code..."
                                className="w-full rounded-xl border border-rose-100 bg-[#fffdfc] px-4 py-3 text-sm text-stone-700 outline-none transition placeholder:text-stone-400 focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
                            />
                        </div>
                    </div>

                    {loading ? (
                        <div className="p-10 text-center">
                            <p className="text-sm text-stone-500">
                                Loading customer records...
                            </p>
                        </div>
                    ) : filteredCustomers.length === 0 ? (
                        <div className="p-10 text-center">
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-2xl">
                                ♡
                            </div>
                            <h3 className="mt-4 font-display text-xl font-semibold text-stone-800">
                                No Customers Found
                            </h3>
                            <p className="mt-2 text-sm text-stone-500">
                                {search
                                    ? 'Try another search term.'
                                    : 'Registered customer records will appear here.'}
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-rose-100/70">
                            {filteredCustomers.map((customer) => {
                                const isSelected =
                                    selectedCustomer?.id === customer.id

                                return (
                                    <button
                                        type="button"
                                        key={customer.id}
                                        onClick={() => setSelectedCustomer(customer)}
                                        aria-pressed={isSelected}
                                        className={`w-full p-5 text-left transition ${isSelected
                                                ? 'bg-rose-50/80'
                                                : 'hover:bg-[#fffaf8]'
                                            }`}
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-rose-100 bg-gradient-to-br from-rose-50 to-orange-50 font-display text-lg font-semibold text-rose-700">
                                                {customer.full_name
                                                    .trim()
                                                    .charAt(0)
                                                    .toUpperCase() || '?'}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="truncate font-semibold text-stone-800">
                                                        {customer.full_name}
                                                    </p>

                                                    {customer.marketing_opt_in && (
                                                        <span className="rounded-full bg-green-50 px-2.5 py-1 text-[10px] font-semibold text-green-700">
                                                            Marketing Opt-In
                                                        </span>
                                                    )}
                                                </div>

                                                <p className="mt-1 text-xs text-rose-700">
                                                    {customer.customer_code}
                                                </p>

                                                <p className="mt-1 truncate text-sm text-stone-500">
                                                    {customer.email || 'No email address'}
                                                </p>
                                            </div>

                                            <span
                                                className={`hidden shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold sm:inline-flex ${isSelected
                                                        ? 'bg-rose-200 text-rose-800'
                                                        : 'bg-stone-100 text-stone-600'
                                                    }`}
                                            >
                                                {isSelected ? 'Selected' : 'View Details'}
                                            </span>
                                        </div>
                                    </button>
                                )
                            })}
                        </div>
                    )}
                </div>

                {/* Customer information panel */}
                <aside className="beauty-card h-fit overflow-hidden">
                    <div className="border-b border-rose-100/80 bg-gradient-to-r from-rose-50 to-orange-50 p-6">
                        <p className="beauty-eyebrow">Customer Profile</p>
                        <h2 className="mt-1 font-display text-2xl font-semibold text-stone-800">
                            Customer Information
                        </h2>
                        <p className="mt-2 text-sm text-stone-500">
                            Detailed account information and preferences.
                        </p>
                    </div>

                    {!selectedCustomer ? (
                        <div className="p-8 text-center">
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-rose-100 bg-rose-50 font-display text-3xl text-rose-500">
                                ♡
                            </div>

                            <h3 className="mt-4 font-display text-xl font-semibold text-stone-800">
                                Select a Customer
                            </h3>

                            <p className="mt-2 text-sm leading-6 text-stone-500">
                                Choose a customer from the directory to view their
                                registered information.
                            </p>
                        </div>
                    ) : (
                        <div className="p-6">
                            <div className="text-center">
                                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-rose-200 bg-gradient-to-br from-rose-50 to-orange-50 font-display text-3xl font-semibold text-rose-700">
                                    {selectedCustomer.full_name
                                        .trim()
                                        .charAt(0)
                                        .toUpperCase() || '?'}
                                </div>

                                <h3 className="mt-4 font-display text-2xl font-semibold text-stone-800">
                                    {selectedCustomer.full_name}
                                </h3>

                                <p className="mt-1 text-sm font-medium text-rose-700">
                                    {selectedCustomer.customer_code}
                                </p>

                                <span
                                    className={`mt-3 inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${selectedCustomer.marketing_opt_in
                                            ? 'bg-green-50 text-green-700'
                                            : 'bg-stone-100 text-stone-600'
                                        }`}
                                >
                                    {selectedCustomer.marketing_opt_in
                                        ? 'Marketing Opted In'
                                        : 'Marketing Not Opted In'}
                                </span>
                            </div>

                            <div className="my-6 border-t border-rose-100" />

                            <div className="space-y-5">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                                        Email Address
                                    </p>
                                    <p className="mt-1 break-words text-sm font-medium text-stone-800">
                                        {selectedCustomer.email || 'Not provided'}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                                        Phone Number
                                    </p>
                                    <p className="mt-1 text-sm font-medium text-stone-800">
                                        {selectedCustomer.phone || 'Not provided'}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                                        Registration Date
                                    </p>
                                    <p className="mt-1 text-sm font-medium text-stone-800">
                                        {formatDate(selectedCustomer.created_at)}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                                        Last Updated
                                    </p>
                                    <p className="mt-1 text-sm font-medium text-stone-800">
                                        {formatDate(selectedCustomer.updated_at)}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                                        Account Profile
                                    </p>
                                    <p className="mt-1 break-all text-xs text-stone-600">
                                        {selectedCustomer.profile_id || 'Not linked'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </aside>
            </section>
        </main>
    )
}
