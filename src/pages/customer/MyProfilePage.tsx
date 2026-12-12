
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    ArrowLeft,
    CheckCircle2,
    Mail,
    Phone,
    Save,
    Sparkles,
    UserRound,
} from 'lucide-react'
import { Container } from '../../components/ui/Container'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { getSupabaseClient } from '../../lib/supabase'

type Profile = {
    id: string
    full_name: string
    phone: string | null
}

type Customer = {
    id: string
    full_name: string
    email: string | null
    phone: string | null
    marketing_opt_in: boolean
}

export function MyProfilePage() {
    const navigate = useNavigate()
    const { user, refreshProfile, handleSessionError } = useAuth()

    const [profile, setProfile] = useState<Profile | null>(null)
    const [customer, setCustomer] = useState<Customer | null>(null)
    const [fullName, setFullName] = useState('')
    const [phone, setPhone] = useState('')
    const [marketingOptIn, setMarketingOptIn] = useState(false)
    const [email, setEmail] = useState('')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState('')
    const [error, setError] = useState('')

    const loadProfile = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            if (!user) {
                navigate('/customer/login', { replace: true })
                return
            }

            const supabase = getSupabaseClient()
            setEmail(user.email ?? '')

            const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('id, full_name, phone')
                .eq('id', user.id)
                .single()

            if (profileError) throw profileError

            const { data: customerData, error: customerError } = await supabase
                .from('customers')
                .select('id, full_name, email, phone, marketing_opt_in')
                .eq('profile_id', user.id)
                .maybeSingle()

            if (customerError) throw customerError
            if (!customerData) throw new Error('Customer record not found.')

            setProfile(profileData as Profile)
            setCustomer(customerData as Customer)
            setFullName(customerData.full_name)
            setPhone(customerData.phone ?? '')
            setMarketingOptIn(customerData.marketing_opt_in)
        } catch (err) {
            if (await handleSessionError(err)) return

            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to load your profile.',
            )
        } finally {
            setLoading(false)
        }
    }, [handleSessionError, navigate, user])

    useEffect(() => {
        void loadProfile()
    }, [loadProfile])

    async function handleSave(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        setSaving(true)
        setMessage('')
        setError('')

        try {
            if (!profile || !customer) {
                throw new Error('Profile information is not available.')
            }

            const name = fullName.trim()
            const phoneNumber = phone.trim()

            if (!name) {
                throw new Error('Please enter your full name.')
            }

            const supabase = getSupabaseClient()

            // Save the main account profile.
            const { error: profileError } = await supabase
                .from('profiles')
                .update({
                    full_name: name,
                    phone: phoneNumber || null,
                })
                .eq('id', profile.id)

            if (profileError) throw profileError

            // Save the customer's personal information.
            const { error: customerError } = await supabase
                .from('customers')
                .update({
                    full_name: name,
                    phone: phoneNumber || null,
                    marketing_opt_in: marketingOptIn,
                })
                .eq('id', customer.id)

            if (customerError) throw customerError

            // Update the page immediately without reloading both records.
            setProfile({
                ...profile,
                full_name: name,
                phone: phoneNumber || null,
            })

            setCustomer({
                ...customer,
                full_name: name,
                phone: phoneNumber || null,
                marketing_opt_in: marketingOptIn,
            })

            setMessage('Your profile has been updated.')

            // Refresh the shared account profile separately.
            try {
                await refreshProfile()
            } catch (refreshError) {
                if (await handleSessionError(refreshError)) return

                setError(
                    'Your changes were saved, but your account information could not be refreshed. Please reload the page.',
                )
            }
        } catch (err) {
            if (await handleSessionError(err)) return

            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to save your profile.',
            )
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center bg-ivory px-5 text-center">
                <UserRound className="h-9 w-9 animate-pulse text-rose-gold" />

                <p className="mt-4 font-display text-2xl text-dark-brown">
                    Preparing your profile...
                </p>

                <p className="mt-2 text-sm text-warm-brown">
                    Loading your personal information.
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

                    <h1 className="mt-3 font-display text-4xl font-semibold text-dark-brown sm:text-5xl">
                        My Profile
                    </h1>

                    <p className="mt-3 max-w-xl text-sm leading-6 text-warm-brown">
                        Manage your personal information and beauty updates preferences.
                    </p>
                </Container>
            </section>

            <Container className="py-9 sm:py-12">
                <div className="mx-auto max-w-3xl">
                    <div className="overflow-hidden rounded-[1.75rem] border border-rose-gold/15 bg-white shadow-sm">
                        <div className="border-b border-rose-gold/10 bg-gradient-to-r from-blush-soft to-ivory px-6 py-7 sm:px-8">
                            <div className="flex items-center gap-4">
                                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-rose-gold/20 bg-white">
                                    <UserRound className="h-7 w-7 text-rose-gold-deep" />
                                </div>

                                <div>
                                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-rose-gold-deep">
                                        Account Information
                                    </p>

                                    <h2 className="mt-1 font-display text-2xl font-semibold text-dark-brown">
                                        Personal Details
                                    </h2>
                                </div>
                            </div>
                        </div>

                        <div className="p-6 sm:p-8">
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

                            <form onSubmit={handleSave} className="space-y-6">
                                <div>
                                    <label
                                        htmlFor="fullName"
                                        className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-warm-brown"
                                    >
                                        Full Name
                                    </label>

                                    <div className="relative">
                                        <UserRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-rose-gold" />

                                        <input
                                            id="fullName"
                                            type="text"
                                            value={fullName}
                                            onChange={(event) => setFullName(event.target.value)}
                                            required
                                            className="w-full rounded-xl border border-rose-gold/20 bg-ivory/50 py-3.5 pl-11 pr-4 text-sm text-dark-brown outline-none transition placeholder:text-warm-brown/50 focus:border-rose-gold focus:bg-white focus:ring-2 focus:ring-rose-gold/10"
                                            placeholder="Enter your full name"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label
                                        htmlFor="email"
                                        className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-warm-brown"
                                    >
                                        Email Address
                                    </label>

                                    <div className="relative">
                                        <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-rose-gold" />

                                        <input
                                            id="email"
                                            type="email"
                                            value={email}
                                            disabled
                                            className="w-full cursor-not-allowed rounded-xl border border-rose-gold/10 bg-stone-50 py-3.5 pl-11 pr-4 text-sm text-stone-500"
                                        />
                                    </div>

                                    <p className="mt-2 text-xs text-warm-brown/70">
                                        Your login email cannot be changed here.
                                    </p>
                                </div>

                                <div>
                                    <label
                                        htmlFor="phone"
                                        className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-warm-brown"
                                    >
                                        Phone Number
                                    </label>

                                    <div className="relative">
                                        <Phone className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-rose-gold" />

                                        <input
                                            id="phone"
                                            type="tel"
                                            value={phone}
                                            onChange={(event) => setPhone(event.target.value)}
                                            className="w-full rounded-xl border border-rose-gold/20 bg-ivory/50 py-3.5 pl-11 pr-4 text-sm text-dark-brown outline-none transition placeholder:text-warm-brown/50 focus:border-rose-gold focus:bg-white focus:ring-2 focus:ring-rose-gold/10"
                                            placeholder="Enter your phone number"
                                        />
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-rose-gold/15 bg-blush-soft/30 p-5">
                                    <p className="text-xs font-semibold uppercase tracking-[0.13em] text-rose-gold-deep">
                                        Beauty Updates
                                    </p>

                                    <label className="mt-4 flex cursor-pointer items-start gap-3">
                                        <input
                                            type="checkbox"
                                            checked={marketingOptIn}
                                            onChange={(event) =>
                                                setMarketingOptIn(event.target.checked)
                                            }
                                            className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
                                        />

                                        <span className="text-sm leading-6 text-warm-brown">
                                            I agree to receive beauty updates, promotions, and
                                            product news from GLOWELLE.
                                        </span>
                                    </label>
                                </div>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex w-full items-center justify-center gap-2 rounded-full bg-rose-gold px-6 py-4 text-xs font-semibold uppercase tracking-[0.15em] text-white shadow-md transition hover:bg-rose-gold-deep disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    <Save className="h-4 w-4" />
                                    {saving ? 'Saving Changes...' : 'Save Changes'}
                                </button>
                            </form>
                        </div>
                    </div>

                    <p className="mt-6 text-center text-xs text-warm-brown/70">
                        {BRAND.tagline}
                    </p>
                </div>
            </Container>
        </div>
    )
}
