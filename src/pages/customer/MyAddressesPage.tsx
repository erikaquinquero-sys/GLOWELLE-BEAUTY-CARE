
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    MapPin,
    MapPinned,
    Plus,
    Save,
    Sparkles,
    Trash2,
    UserRound,
    X,
} from 'lucide-react'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type Address = {
    id: string
    label: string
    recipient_name: string
    phone: string
    street_line_1: string
    street_line_2: string | null
    district: string | null
    city: string
    province_state: string
    postal_code: string
    country: string
    is_default_shipping: boolean
    is_default_billing: boolean
}

const emptyForm = {
    label: 'Home',
    recipient_name: '',
    phone: '',
    street_line_1: '',
    street_line_2: '',
    district: '',
    city: '',
    province_state: '',
    postal_code: '',
    country: 'Philippines',
    is_default_shipping: false,
    is_default_billing: false,
}

const addressFields = [
    { field: 'label', label: 'Address Label', placeholder: 'Home, Work, etc.' },
    { field: 'recipient_name', label: 'Recipient Name', placeholder: 'Full name' },
    { field: 'phone', label: 'Phone Number', placeholder: 'Contact number' },
    { field: 'street_line_1', label: 'Street Address', placeholder: 'House number and street' },
    { field: 'street_line_2', label: 'Apartment / Unit', placeholder: 'Optional' },
    { field: 'district', label: 'District / Barangay', placeholder: 'Optional' },
    { field: 'city', label: 'City / Municipality', placeholder: 'City or municipality' },
    { field: 'province_state', label: 'Province', placeholder: 'Province' },
    { field: 'postal_code', label: 'Postal Code', placeholder: 'Postal code' },
    { field: 'country', label: 'Country', placeholder: 'Country' },
] as const

export function MyAddressesPage() {
    const navigate = useNavigate()
    const { user, handleSessionError } = useAuth()

    const [customerId, setCustomerId] = useState('')
    const [addresses, setAddresses] = useState<Address[]>([])
    const [form, setForm] = useState(emptyForm)
    const [showForm, setShowForm] = useState(false)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    const loadAddresses = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            if (!user) {
                navigate('/customer/login', { replace: true })
                return
            }

            const supabase = getSupabaseClient()

            const { data: customer, error: customerError } = await supabase
                .from('customers')
                .select('id')
                .eq('profile_id', user.id)
                .maybeSingle()

            if (customerError) throw customerError
            if (!customer) throw new Error('Customer profile not found.')

            setCustomerId(customer.id)

            const { data, error: addressError } = await supabase
                .from('customer_addresses')
                .select(`
          id,
          label,
          recipient_name,
          phone,
          street_line_1,
          street_line_2,
          district,
          city,
          province_state,
          postal_code,
          country,
          is_default_shipping,
          is_default_billing
        `)
                .eq('customer_id', customer.id)
                .order('created_at', { ascending: false })

            if (addressError) throw addressError

            setAddresses((data ?? []) as Address[])
        } catch (err) {
            if (await handleSessionError(err)) return
            setError(
                err instanceof Error ? err.message : 'Unable to load addresses.',
            )
        } finally {
            setLoading(false)
        }
    }, [handleSessionError, navigate, user])

    useEffect(() => {
        void loadAddresses()
    }, [loadAddresses])

    function updateForm<K extends keyof typeof emptyForm>(
        field: K,
        value: (typeof emptyForm)[K],
    ) {
        setForm((current) => ({ ...current, [field]: value }))
    }

    async function handleAddAddress(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSaving(true)
        setError('')
        setMessage('')

        try {
            if (!customerId) {
                throw new Error('Customer profile not found.')
            }

            const supabase = getSupabaseClient()

            if (form.is_default_shipping) {
                const { error } = await supabase
                    .from('customer_addresses')
                    .update({ is_default_shipping: false })
                    .eq('customer_id', customerId)

                if (error) throw error
            }

            if (form.is_default_billing) {
                const { error } = await supabase
                    .from('customer_addresses')
                    .update({ is_default_billing: false })
                    .eq('customer_id', customerId)

                if (error) throw error
            }

            const { error: insertError } = await supabase
                .from('customer_addresses')
                .insert({
                    customer_id: customerId,
                    label: form.label.trim(),
                    recipient_name: form.recipient_name.trim(),
                    phone: form.phone.trim(),
                    street_line_1: form.street_line_1.trim(),
                    street_line_2: form.street_line_2.trim() || null,
                    district: form.district.trim() || null,
                    city: form.city.trim(),
                    province_state: form.province_state.trim(),
                    postal_code: form.postal_code.trim(),
                    country: form.country.trim(),
                    is_default_shipping:
                        form.is_default_shipping || addresses.length === 0,
                    is_default_billing:
                        form.is_default_billing || addresses.length === 0,
                })

            if (insertError) throw insertError

            setForm(emptyForm)
            setShowForm(false)
            setMessage('Address added successfully.')
            await loadAddresses()
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to save address.',
            )
        } finally {
            setSaving(false)
        }
    }

    async function setDefault(
        addressId: string,
        field: 'is_default_shipping' | 'is_default_billing',
    ) {
        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { error: clearError } = await supabase
                .from('customer_addresses')
                .update({ [field]: false })
                .eq('customer_id', customerId)

            if (clearError) throw clearError

            const { error: updateError } = await supabase
                .from('customer_addresses')
                .update({ [field]: true })
                .eq('id', addressId)
                .eq('customer_id', customerId)

            if (updateError) throw updateError

            setMessage(
                field === 'is_default_shipping'
                    ? 'Default shipping address updated.'
                    : 'Default billing address updated.',
            )

            await loadAddresses()
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update default address.',
            )
            await loadAddresses()
        }
    }

    async function deleteAddress(addressId: string) {
        const confirmed = window.confirm(
            'Are you sure you want to delete this address?',
        )

        if (!confirmed) return

        setError('')
        setMessage('')

        try {
            const supabase = getSupabaseClient()

            const { error: deleteError } = await supabase
                .from('customer_addresses')
                .delete()
                .eq('id', addressId)
                .eq('customer_id', customerId)

            if (deleteError) throw deleteError

            setMessage('Address deleted.')
            await loadAddresses()
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Unable to delete address.',
            )
        }
    }

    if (loading) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <MapPinned className="h-9 w-9 animate-pulse text-rose-gold" />
                <p className="mt-4 font-display text-2xl text-dark-brown">
                    Loading your addresses...
                </p>
                <p className="mt-2 text-sm text-warm-brown">
                    Preparing your saved delivery details.
                </p>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-ivory">
            <section className="border-b border-rose-gold/15 bg-gradient-to-r from-blush-soft via-ivory to-cream">
                <Container className="py-10 sm:py-12">
                    <button
                        type="button"
                        onClick={() => navigate('/customer')}
                        className="mb-7 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep transition hover:text-dark-brown"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Dashboard
                    </button>

                    <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-rose-gold-deep">
                        <Sparkles className="h-3.5 w-3.5" />
                        {BRAND.name}
                    </p>

                    <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
                        <div>
                            <h1 className="font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                                My Addresses
                            </h1>
                            <p className="mt-3 max-w-xl text-sm leading-6 text-warm-brown">
                                Save and manage your delivery and billing addresses for a
                                smoother shopping experience.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setShowForm((current) => !current)
                                setError('')
                                setMessage('')
                            }}
                            className="inline-flex items-center justify-center gap-2 rounded-full bg-rose-gold px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.12em] text-white shadow-md transition hover:bg-rose-gold-deep"
                        >
                            {showForm ? (
                                <>
                                    <X className="h-4 w-4" />
                                    Close Form
                                </>
                            ) : (
                                <>
                                    <Plus className="h-4 w-4" />
                                    Add Address
                                </>
                            )}
                        </button>
                    </div>
                </Container>
            </section>

            <Container className="py-9 sm:py-12">
                <div className="mx-auto max-w-5xl">
                    {error && (
                        <div
                            role="alert"
                            className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                        >
                            {error}
                        </div>
                    )}

                    {message && (
                        <div
                            role="status"
                            className="mb-5 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
                        >
                            <CheckCircle2 className="h-5 w-5 shrink-0" />
                            {message}
                        </div>
                    )}

                    {showForm && (
                        <form
                            onSubmit={handleAddAddress}
                            className="mb-8 overflow-hidden rounded-[1.75rem] border border-rose-gold/15 bg-white shadow-sm"
                        >
                            <div className="border-b border-rose-gold/10 bg-gradient-to-r from-blush-soft to-ivory px-6 py-6 sm:px-8">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                    New Address
                                </p>
                                <h2 className="mt-2 font-display text-2xl font-semibold text-dark-brown">
                                    Add Your Address
                                </h2>
                                <p className="mt-2 text-sm text-warm-brown">
                                    Enter the details where you would like to receive your orders.
                                </p>
                            </div>

                            <div className="p-6 sm:p-8">
                                <div className="grid gap-5 sm:grid-cols-2">
                                    {addressFields.map(({ field, label, placeholder }) => (
                                        <div key={field}>
                                            <label
                                                htmlFor={field}
                                                className="mb-2 block text-xs font-semibold uppercase tracking-[0.1em] text-warm-brown"
                                            >
                                                {label}
                                            </label>

                                            <input
                                                id={field}
                                                value={form[field]}
                                                onChange={(event) =>
                                                    updateForm(field, event.target.value)
                                                }
                                                placeholder={placeholder}
                                                required={
                                                    field !== 'street_line_2' && field !== 'district'
                                                }
                                                className="w-full rounded-xl border border-rose-gold/20 bg-ivory/50 px-4 py-3.5 text-sm text-dark-brown outline-none transition placeholder:text-warm-brown/50 focus:border-rose-gold focus:bg-white focus:ring-2 focus:ring-rose-gold/10"
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="mt-7 grid gap-4 rounded-2xl border border-rose-gold/15 bg-blush-soft/30 p-5 sm:grid-cols-2">
                                    <label className="flex cursor-pointer items-start gap-3">
                                        <input
                                            type="checkbox"
                                            checked={form.is_default_shipping}
                                            onChange={(event) =>
                                                updateForm('is_default_shipping', event.target.checked)
                                            }
                                            className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
                                        />
                                        <span>
                                            <span className="block text-sm font-semibold text-dark-brown">
                                                Default Shipping Address
                                            </span>
                                            <span className="mt-1 block text-xs leading-5 text-warm-brown">
                                                Use this address for deliveries.
                                            </span>
                                        </span>
                                    </label>

                                    <label className="flex cursor-pointer items-start gap-3">
                                        <input
                                            type="checkbox"
                                            checked={form.is_default_billing}
                                            onChange={(event) =>
                                                updateForm('is_default_billing', event.target.checked)
                                            }
                                            className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
                                        />
                                        <span>
                                            <span className="block text-sm font-semibold text-dark-brown">
                                                Default Billing Address
                                            </span>
                                            <span className="mt-1 block text-xs leading-5 text-warm-brown">
                                                Use this address for billing details.
                                            </span>
                                        </span>
                                    </label>
                                </div>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-full bg-rose-gold px-7 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-rose-gold-deep disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                                >
                                    <Save className="h-4 w-4" />
                                    {saving ? 'Saving Address...' : 'Save Address'}
                                </button>
                            </div>
                        </form>
                    )}

                    <div className="mb-6 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                Your Saved Locations
                            </p>
                            <h2 className="mt-1 font-display text-2xl font-semibold text-dark-brown">
                                Address Book
                            </h2>
                        </div>

                        <span className="rounded-full border border-rose-gold/20 bg-white px-4 py-2 text-xs font-semibold text-rose-gold-deep">
                            {addresses.length} {addresses.length === 1 ? 'Address' : 'Addresses'}
                        </span>
                    </div>

                    <div className="grid gap-5 md:grid-cols-2">
                        {addresses.map((address) => (
                            <article
                                key={address.id}
                                className="overflow-hidden rounded-[1.5rem] border border-rose-gold/15 bg-white shadow-sm transition hover:shadow-beauty"
                            >
                                <div className="border-b border-rose-gold/10 bg-gradient-to-r from-blush-soft/70 to-ivory px-5 py-5 sm:px-6">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-rose-gold/20 bg-white">
                                                <MapPin className="h-5 w-5 text-rose-gold-deep" />
                                            </div>

                                            <div className="min-w-0">
                                                <h3 className="font-display text-xl font-semibold text-dark-brown">
                                                    {address.label}
                                                </h3>
                                                <p className="mt-0.5 text-[10px] uppercase tracking-[0.13em] text-warm-brown">
                                                    Saved Address
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                                            {address.is_default_shipping && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-gold/10 px-2.5 py-1 text-[9px] font-semibold text-rose-gold-deep">
                                                    <Check className="h-3 w-3" />
                                                    Shipping Default
                                                </span>
                                            )}

                                            {address.is_default_billing && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1 text-[9px] font-semibold text-warm-brown">
                                                    <Check className="h-3 w-3" />
                                                    Billing Default
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="p-5 sm:p-6">
                                    <div className="flex items-start gap-3">
                                        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-rose-gold" />
                                        <div>
                                            <p className="text-sm font-semibold text-dark-brown">
                                                {address.recipient_name}
                                            </p>
                                            <p className="mt-1 text-sm text-warm-brown">
                                                {address.phone}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-5 flex items-start gap-3">
                                        <MapPinned className="mt-0.5 h-4 w-4 shrink-0 text-rose-gold" />
                                        <div className="space-y-1 text-sm leading-6 text-warm-brown">
                                            <p>{address.street_line_1}</p>
                                            {address.street_line_2 && <p>{address.street_line_2}</p>}
                                            {address.district && <p>{address.district}</p>}
                                            <p>
                                                {address.city}, {address.province_state}{' '}
                                                {address.postal_code}
                                            </p>
                                            <p>{address.country}</p>
                                        </div>
                                    </div>

                                    <div className="mt-6 flex flex-wrap gap-2 border-t border-rose-gold/10 pt-5">
                                        {!address.is_default_shipping && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void setDefault(address.id, 'is_default_shipping')
                                                }
                                                className="rounded-full border border-rose-gold/30 px-3.5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-rose-gold-deep transition hover:bg-blush-soft"
                                            >
                                                Set Shipping Default
                                            </button>
                                        )}

                                        {!address.is_default_billing && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void setDefault(address.id, 'is_default_billing')
                                                }
                                                className="rounded-full border border-rose-gold/30 px-3.5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-warm-brown transition hover:bg-cream"
                                            >
                                                Set Billing Default
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => void deleteAddress(address.id)}
                                            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-red-200 px-3.5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-red-600 transition hover:bg-red-50"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            </article>
                        ))}

                        {addresses.length === 0 && (
                            <div className="rounded-[1.75rem] border border-dashed border-rose-gold/30 bg-white px-6 py-14 text-center md:col-span-2">
                                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blush-soft">
                                    <MapPin className="h-7 w-7 text-rose-gold-deep" />
                                </div>

                                <h3 className="mt-5 font-display text-2xl font-semibold text-dark-brown">
                                    No Saved Addresses Yet
                                </h3>

                                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-warm-brown">
                                    Add your first delivery address to make your GLOWELLE checkout
                                    experience easier.
                                </p>

                                <button
                                    type="button"
                                    onClick={() => setShowForm(true)}
                                    className="mt-6 inline-flex items-center gap-2 rounded-full bg-rose-gold px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-rose-gold-deep"
                                >
                                    <Plus className="h-4 w-4" />
                                    Add Your First Address
                                </button>
                            </div>
                        )}
                    </div>

                    <p className="mt-10 text-center text-xs text-warm-brown/70">
                        {BRAND.tagline}
                    </p>
                </div>
            </Container>
        </div>
    )
}
